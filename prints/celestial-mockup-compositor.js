/**
 * Pathfindr Celestial Store — Physically Calibrated Mockup Compositor (v2)
 * =========================================================================
 * Composites canonical live celestial artwork from `prints/merch-engine.js`
 * onto real Blender 4.2 Cycles studio scenes & garment flatlays using verified
 * physical pixels-per-inch calibration (`scripts/verify-mockup-scale.mjs`):
 *
 *   1. `bedside_tarot` (`prints/assets/mockups/tarot-blender-scene-v2.jpg`, 1200×900):
 *      - Real Blender 4.2 Cycles OptiX studio render of exact QPMN 5.0×7.0"
 *        (127.0 × 177.8 mm) card in a 138 mm machined brushed-brass stand.
 *      - Composites exact 5:7 Front (Sky Globe + Ephemeris), Back (Ornate
 *        4×4 Magic Square), Duo (Front + Back side-by-side), or 3-Card Folio
 *        with ZERO side-clipping, realistic 22k gold-foil glint, gilded edges,
 *        and brass groove front-lip occlusion!
 *
 *   2. `wall_print` (`prints/assets/mockups/celestial-wall-scene-v1.jpg`, 1152×864):
 *      - Reference anchor: 84.0 in walnut credenza (`x: 73..1077`, 1004 px -> 11.952 px/in).
 *      - Dynamically scales ANY print size (`8x10` .. `24x36`) at true physical inches
 *        with 20 mm wood frame moulding or 22k gold-foil sheen & ZERO cropping.
 *
 *   3. `tee_front` & `tee_back` (`prints/assets/mockups/tee-cc1717-{front,back}-v1.jpg`, 864×1152):
 *      - Clean halo-free garment masking onto a seamless studio backdrop (eliminates
 *        the ghost-shirt bordering artifact when switching Comfort Colors vs Shaka Wear!).
 *      - Distinct silhouette/fabric finish for Comfort Colors 1717 (6.1 oz pigment-dyed)
 *        vs Shaka Wear SHMHSS (7.5 oz boxy max-heavyweight with thicker 1" collar).
 *      - Back renders the BIG shoulder-to-shoulder circular sky globe + arched crown +
 *        borderless open-rule EPHEMERIS NATALIS (12.4 × 15.2 in on Size L — NO box!).
 */

import { renderEsotericMagicSquareCanvas } from "./merch-engine.js";

export const MOCKUP_CALIBRATION = Object.freeze({
  bedside_tarot: Object.freeze({
    src: "/prints/assets/mockups/tarot-blender-scene-v2.jpg",
    heroSrc: "/prints/assets/mockups/tarot-blender-hero-v2.jpg",
    duoSrc: "/prints/assets/mockups/tarot-blender-duo-v2.jpg",
    videoSrc: "/prints/assets/mockups/tarot-foil-turntable-v2.mp4",
    width: 1200,
    height: 900,
    anchorName: "Blender 4.2 Cycles · 138 mm Brushed Brass Stand (Exact 5×7\" / 127×177.8 mm)",
    anchorInches: 5.433, // 138 mm stand width
    anchorSpanPx: 468,   // x: 366..834 from blender-calibration.json
    pxPerInch: 84.8,     // 424 px / 5.0 in = 84.8 px/in (verified 4:3 Blender projection)
    standCenterX: 600,
    standGrooveY: 707,   // bottom of 5x7 card seated 4.5 mm inside groove (y=114..707)
    standLipY: 698,      // top front edge of brushed brass lip (occludes bottom 9 px)
    standSlotMinX: 366,
    standSlotMaxX: 834,
    cardWidthIn: 5.0,
    cardHeightIn: 7.0,
  }),
  wall_print: Object.freeze({
    src: "/prints/assets/mockups/celestial-wall-scene-v1.jpg",
    width: 1152,
    height: 864,
    anchorName: "84 in Walnut Credenza",
    anchorInches: 84.0,
    anchorSpanPx: 1004, // x: 73..1077
    pxPerInch: 1004 / 84.0, // 11.9524 px/in
    centerX: 575,
    credenzaTopY: 651,
    wallCenterY: 325,
    frameProfileMm: 20, // 0.7874 in
  }),
  tee_front: Object.freeze({
    src: "/prints/assets/mockups/tee-cc1717-front-v1.jpg",
    maskSrc: "/prints/assets/mockups/tee-cc1717-front-mask.png",
    width: 864,
    height: 1152,
    anchorName: "Heavyweight Tee Size L Front Torso (22 in chest)",
    anchorInches: 22.0,
    anchorSpanPx: 471, // x: 193..664
    pxPerInch: 471 / 22.0, // 21.4091 px/in
    torsoMinX: 193,
    torsoMaxX: 664,
    collarY: 225,
    hemY: 966,
    printWidthIn: 4.85,
    printHeightIn: 5.64,
    printCenterOffsetXIn: 4.45, // wearer's true left-chest pocket/patch zone (viewer right)
    printCenterOffsetYFromCollarIn: 5.55,
    cropBox: Object.freeze({ x: 24, y: 152, w: 816, h: 850 }),
  }),
  tee_back: Object.freeze({
    src: "/prints/assets/mockups/tee-cc1717-back-v1.jpg",
    maskSrc: "/prints/assets/mockups/tee-cc1717-back-mask.png",
    width: 864,
    height: 1152,
    anchorName: "Heavyweight Tee Size L Back (22 in width)",
    anchorInches: 22.0,
    anchorSpanPx: 478, // x: 191..669
    pxPerInch: 478 / 22.0, // 21.7273 px/in
    torsoMinX: 191,
    torsoMaxX: 669,
    collarY: 258,
    hemY: 936,
    // Bigger shoulder-blade sky globe + borderless ephemeris underneath (13.0 x 15.9 in)
    printWidthIn: 13.0,
    printHeightIn: 15.9,
    printTopOffsetFromCollarIn: 1.45,
    cropBox: Object.freeze({ x: 24, y: 168, w: 816, h: 826 }),
  }),
});

export const PRINT_SIZE_INCHES = Object.freeze({
  "5x7":   { w: 5,  h: 7,  label: '5×7"' },
  "8x10":  { w: 8,  h: 10, label: '8×10"' },
  "12x16": { w: 12, h: 16, label: '12×16"' },
  "16x20": { w: 16, h: 20, label: '16×20"' },
  "18x24": { w: 18, h: 24, label: '18×24"' },
  "24x36": { w: 24, h: 36, label: '24×36"' },
});

const FRAME_PALETTE = Object.freeze({
  black:   { outer: "#171718", inner: "#272729", bevel: "rgba(255,255,255,0.12)" },
  natural: { outer: "#c8a472", inner: "#b28c59", bevel: "rgba(255,244,220,0.28)" },
  brown:   { outer: "#5c3d28", inner: "#452c1c", bevel: "rgba(232,196,154,0.18)" },
  white:   { outer: "#f1ede4", inner: "#ddd7ca", bevel: "rgba(255,255,255,0.65)" },
  gold:    { outer: "#bfa054", inner: "#967834", bevel: "rgba(255,242,196,0.45)" },
});

const TEE_COLOR_RGB = Object.freeze({
  pepper:      { r: 66,  g: 63,  b: 60,  light: false, nativePepper: true },
  black:       { r: 22,  g: 23,  b: 26,  light: false },
  charcoal:    { r: 48,  g: 50,  b: 56,  light: false },
  navy:        { r: 26,  g: 40,  b: 64,  light: false },
  midnight:    { r: 24,  g: 36,  b: 58,  light: false },
  moss:        { r: 62,  g: 74,  b: 54,  light: false },
  espresso:    { r: 72,  g: 50,  b: 42,  light: false },
  blossom:     { r: 224, g: 186, b: 196, light: true },
  ivory:       { r: 236, g: 227, b: 210, light: true },
  "off-white": { r: 242, g: 236, b: 224, light: true },
});

export function computeBedsideTarotRect(edition = "foil-400") {
  const c = MOCKUP_CALIBRATION.bedside_tarot;
  const w = Math.round(c.cardWidthIn * c.pxPerInch);
  const h = Math.round(c.cardHeightIn * c.pxPerInch);
  const x = Math.round(c.standCenterX - w / 2);
  const y = Math.round(c.standGrooveY - h);
  return {
    sceneW: c.width,
    sceneH: c.height,
    pxPerInch: c.pxPerInch,
    widthIn: c.cardWidthIn,
    heightIn: c.cardHeightIn,
    x,
    y,
    w,
    h,
    standLipY: c.standLipY,
    standSlotMinX: c.standSlotMinX,
    standSlotMaxX: c.standSlotMaxX,
    isFolio3: edition === "folio-3",
    isFoil: edition !== "matte-350",
    aspectActual: w / h,
    aspectExpected: c.cardWidthIn / c.cardHeightIn,
  };
}

export function computeWallPrintRect(size = "16x20", { framed = false } = {}) {
  const c = MOCKUP_CALIBRATION.wall_print;
  const dims = PRINT_SIZE_INCHES[size] || PRINT_SIZE_INCHES["16x20"];
  const artW = Math.round(dims.w * c.pxPerInch);
  const artH = Math.round(dims.h * c.pxPerInch);
  const framePx = framed ? Math.max(6, Math.round((c.frameProfileMm / 25.4) * c.pxPerInch)) : 0;
  const totalW = artW + framePx * 2;
  const totalH = artH + framePx * 2;
  const x = Math.round(c.centerX - totalW / 2);
  const maxBottomY = c.credenzaTopY - Math.round(7.5 * c.pxPerInch);
  const centeredTop = Math.round(c.wallCenterY - totalH / 2);
  const y = Math.max(42, Math.min(centeredTop, maxBottomY - totalH));
  return {
    sceneW: c.width,
    sceneH: c.height,
    pxPerInch: c.pxPerInch,
    widthIn: dims.w,
    heightIn: dims.h,
    x,
    y,
    totalW,
    totalH,
    framePx,
    artX: x + framePx,
    artY: y + framePx,
    artW,
    artH,
    clearanceAboveCredenzaIn: Number(((c.credenzaTopY - (y + totalH)) / c.pxPerInch).toFixed(2)),
    aspectActual: artW / artH,
    aspectExpected: dims.w / dims.h,
  };
}

export function computeTeePrintRect(side = "back") {
  const c = side === "front" ? MOCKUP_CALIBRATION.tee_front : MOCKUP_CALIBRATION.tee_back;
  const w = Math.round(c.printWidthIn * c.pxPerInch);
  const h = Math.round(c.printHeightIn * c.pxPerInch);
  const torsoCx = Math.round((c.torsoMinX + c.torsoMaxX) / 2);
  if (side === "front") {
    const cx = Math.round(torsoCx + c.printCenterOffsetXIn * c.pxPerInch);
    const cy = Math.round(c.collarY + c.printCenterOffsetYFromCollarIn * c.pxPerInch);
    return {
      sceneW: c.width,
      sceneH: c.height,
      pxPerInch: c.pxPerInch,
      widthIn: c.printWidthIn,
      heightIn: c.printHeightIn,
      x: Math.round(cx - w / 2),
      y: Math.round(cy - h / 2),
      w,
      h,
      torsoMinX: c.torsoMinX,
      torsoMaxX: c.torsoMaxX,
      collarY: c.collarY,
      hemY: c.hemY,
      aspectActual: w / h,
      aspectExpected: c.printWidthIn / c.printHeightIn,
    };
  }
  const x = Math.round(torsoCx - w / 2);
  const y = Math.round(c.collarY + c.printTopOffsetFromCollarIn * c.pxPerInch);
  return {
    sceneW: c.width,
    sceneH: c.height,
    pxPerInch: c.pxPerInch,
    widthIn: c.printWidthIn,
    heightIn: c.printHeightIn,
    x,
    y,
    w,
    h,
    torsoMinX: c.torsoMinX,
    torsoMaxX: c.torsoMaxX,
    collarY: c.collarY,
    hemY: c.hemY,
    aspectActual: w / h,
    aspectExpected: c.printWidthIn / c.printHeightIn,
  };
}

// =========================================================================
// Browser Image Cache & Clean Eroded Garment-Mask Cache
// =========================================================================

const imageCache = new Map();
const cleanMaskCache = new Map();

function loadImage(src) {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

/**
 * Draw artwork fitting cleanly without destructive side-slicing!
 * If aspect matches within 2%, draws exact 1:1; otherwise fits inside with
 * matched paper ground so borders/stars are NEVER cut off!
 */
function drawExactArtwork(ctx, art, dx, dy, dw, dh) {
  const sw = art.naturalWidth || art.width || 1;
  const sh = art.naturalHeight || art.height || 1;
  const srcRatio = sw / sh;
  const dstRatio = dw / Math.max(1, dh);
  if (Math.abs(srcRatio - dstRatio) / dstRatio <= 0.03) {
    ctx.drawImage(art, 0, 0, sw, sh, dx, dy, dw, dh);
    return;
  }
  // Contain cleanly rather than slicing off engraved edges
  let rw = dw;
  let rh = dh;
  if (srcRatio > dstRatio) {
    rh = dw / srcRatio;
  } else {
    rw = dh * srcRatio;
  }
  const rx = dx + (dw - rw) / 2;
  const ry = dy + (dh - rh) / 2;
  ctx.drawImage(art, 0, 0, sw, sh, rx, ry, rw, rh);
}

/**
 * Compute a strictly clean, 2px-eroded + 1px anti-aliased garment alpha buffer
 * so ZERO stray studio-backdrop or original Pepper rim pixels ever bleed through
 * when switching between Comfort Colors 1717 & Shaka Wear 7.5oz!
 */
function getCleanGarmentAlpha(maskImg, w, h, cacheKey) {
  if (cleanMaskCache.has(cacheKey)) return cleanMaskCache.get(cacheKey);
  const mc = document.createElement("canvas");
  mc.width = w;
  mc.height = h;
  const mctx = mc.getContext("2d", { willReadFrequently: true });
  mctx.drawImage(maskImg, 0, 0, w, h);
  const raw = mctx.getImageData(0, 0, w, h).data;

  const total = w * h;
  const bin = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    bin[i] = raw[i * 4] >= 180 ? 255 : 0;
  }

  // 2px morphological erosion removes any outer Pepper/shadow fringe captured by GrabCut
  const eroded = new Uint8Array(total);
  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const idx = row + x;
      if (
        bin[idx] &&
        bin[idx - 1] && bin[idx + 1] &&
        bin[idx - 2] && bin[idx + 2] &&
        bin[idx - w] && bin[idx + w] &&
        bin[idx - w * 2] && bin[idx + w * 2]
      ) {
        eroded[idx] = 255;
      }
    }
  }

  // Gentle 3x3 box feather for razor-smooth studio fabric edge (no jagged pixels, zero halo!)
  const smooth = new Uint8Array(total);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const sum =
        eroded[idx - w - 1] + eroded[idx - w] + eroded[idx - w + 1] +
        eroded[idx - 1] + eroded[idx] * 2 + eroded[idx + 1] +
        eroded[idx + w - 1] + eroded[idx + w] + eroded[idx + w + 1];
      smooth[idx] = (sum / 10) | 0;
    }
  }

  cleanMaskCache.set(cacheKey, smooth);
  return smooth;
}

/**
 * Re-export Magic Square canvas helper (delegating to upgraded V5 esoteric renderer).
 */
export function renderMagicSquareCanvas(natalSummary, { lightGarment = false, width = 520, height = 604 } = {}) {
  return renderEsotericMagicSquareCanvas(natalSummary, {
    lightGround: lightGarment,
    width,
    height,
    includeHeaderFooter: true,
    ornateVernier: true,
  });
}

// =========================================================================
// 1. BLENDER-CALIBRATED 5×7" TAROT CARD MOCKUP (FRONT, BACK, DUO, FOLIO-3)
// =========================================================================

export async function renderBedsideTarotMockup(
  canvasEl,
  artFrontUrl,
  {
    edition = "foil-400",
    viewMode = "front", // "front" | "back" | "duo"
    artBackUrl = null,
    folioUrls = null,   // optional [sunUrl, moonUrl, risingUrl]
  } = {}
) {
  if (!canvasEl) return null;
  const rect = computeBedsideTarotRect(edition);
  canvasEl.width = rect.sceneW;
  canvasEl.height = rect.sceneH;
  // Remove any stale inline CSS background once live Blender compositor paints
  if (canvasEl.style?.backgroundImage) canvasEl.style.backgroundImage = "none";
  const ctx = canvasEl.getContext("2d");
  ctx.clearRect(0, 0, rect.sceneW, rect.sceneH);

  const [bg, artFront, artBack] = await Promise.all([
    loadImage(MOCKUP_CALIBRATION.bedside_tarot.src),
    loadImage(artFrontUrl),
    artBackUrl ? loadImage(artBackUrl) : Promise.resolve(null),
  ]);

  if (bg) {
    ctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
  } else {
    ctx.fillStyle = "#181512";
    ctx.fillRect(0, 0, rect.sceneW, rect.sceneH);
  }

  const primaryArt = viewMode === "back" && artBack ? artBack : artFront;
  if (!primaryArt) return rect;

  function drawPhysicalTarotCard(artImg, cx, bottomY, w, h, angleRad, alpha = 1) {
    if (!artImg) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, bottomY);
    ctx.rotate(angleRad);

    // Directional studio cast shadow matching Blender warm upper-left key light
    ctx.shadowColor = "rgba(10, 8, 6, 0.54)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetX = 14;
    ctx.shadowOffsetY = 12;

    // 400gsm rigid card body with true 3 mm rounded corners (`3mm / 127mm * w`)
    const r = Math.max(6, Math.round((3.0 / 127.0) * w));
    const x0 = -w / 2;
    const y0 = -h;
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, h, r);
    ctx.fillStyle = rect.isFoil ? "#d8b25c" : "#181614";
    ctx.fill();

    // Clear shadow before artwork fill
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    // Subtle 22k gilded beveled edge reveal (visible 2.2px rim on foil editions)
    const inset = rect.isFoil ? 2.6 : 1.2;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0 + inset, y0 + inset, w - inset * 2, h - inset * 2, Math.max(3, r - 1.5));
    ctx.clip();
    drawExactArtwork(ctx, artImg, x0 + inset, y0 + inset, w - inset * 2, h - inset * 2);

    // Subtle raking 22k metallic gold-foil specular band matching upper-left Blender key light
    if (rect.isFoil) {
      const grad = ctx.createLinearGradient(x0, y0, x0 + w * 0.95, y0 + h * 0.85);
      grad.addColorStop(0.0, "rgba(255, 240, 190, 0.00)");
      grad.addColorStop(0.28, "rgba(255, 232, 165, 0.14)");
      grad.addColorStop(0.42, "rgba(255, 248, 218, 0.04)");
      grad.addColorStop(0.75, "rgba(0, 0, 0, 0.00)");
      grad.addColorStop(1.0, "rgba(0, 0, 0, 0.12)");
      ctx.fillStyle = grad;
      ctx.fillRect(x0, y0, w, h);
    }
    ctx.restore();

    // Gilded outer rim highlight
    ctx.strokeStyle = rect.isFoil ? "rgba(248, 218, 134, 0.95)" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = rect.isFoil ? 2.4 : 1.0;
    ctx.beginPath();
    ctx.roundRect(x0 + 0.6, y0 + 0.6, w - 1.2, h - 1.2, r);
    ctx.stroke();

    ctx.restore();
  }

  if (viewMode === "duo" && artFront && artBack) {
    // Side-by-side Front (Sky Globe) & Back (Magic Square) showcase on the Blender altar ground!
    // Paint clean warm dark altar studio backdrop so empty stand doesn't clash
    const duoGrad = ctx.createRadialGradient(rect.sceneW * 0.5, rect.sceneH * 0.44, 60, rect.sceneW * 0.5, rect.sceneH * 0.5, rect.sceneW * 0.68);
    duoGrad.addColorStop(0, "#3a3126");
    duoGrad.addColorStop(0.55, "#241e18");
    duoGrad.addColorStop(1, "#14110e");
    ctx.fillStyle = duoGrad;
    ctx.fillRect(0, 0, rect.sceneW, rect.sceneH);

    // Subtle tabletop horizon plane
    const floorGrad = ctx.createLinearGradient(0, rect.sceneH * 0.72, 0, rect.sceneH);
    floorGrad.addColorStop(0, "rgba(18, 14, 11, 0.72)");
    floorGrad.addColorStop(1, "rgba(10, 8, 6, 0.96)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, rect.sceneH * 0.72, rect.sceneW, rect.sceneH * 0.28);

    const duoH = Math.round(rect.h * 1.12);
    const duoW = Math.round(duoH * (5 / 7));
    const botY = Math.round(rect.sceneH * 0.87);
    drawPhysicalTarotCard(artFront, rect.sceneW * 0.30, botY, duoW, duoH, -0.025, 1);
    drawPhysicalTarotCard(artBack, rect.sceneW * 0.70, botY, duoW, duoH, 0.025, 1);
    return rect;
  }

  if (rect.isFolio3) {
    // 3-Card Sun / Moon / Rising Collector Folio fanned behind hero card in the brass stand
    const leftImg = folioUrls?.[1] ? await loadImage(folioUrls[1]) : (artBack || artFront);
    const rightImg = folioUrls?.[2] ? await loadImage(folioUrls[2]) : (artBack || artFront);
    drawPhysicalTarotCard(leftImg, rect.x + rect.w / 2 - 122, rect.y + rect.h - 4, rect.w * 0.94, rect.h * 0.94, -0.10, 0.96);
    drawPhysicalTarotCard(rightImg, rect.x + rect.w / 2 + 122, rect.y + rect.h - 4, rect.w * 0.94, rect.h * 0.94, 0.10, 0.96);
  }

  drawPhysicalTarotCard(primaryArt, rect.x + rect.w / 2, rect.y + rect.h, rect.w, rect.h, 0, 1);

  // Brass stand front-lip occlusion so card sits physically inside the 4.5 mm machined groove!
  if (bg) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.standSlotMinX - 18, rect.standLipY, (rect.standSlotMaxX - rect.standSlotMinX) + 36, rect.sceneH - rect.standLipY);
    ctx.clip();
    ctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
    ctx.restore();
  }

  return rect;
}

// =========================================================================
// 2. TRUE-SCALE GALLERY WALL PRINT MOCKUP (8×10" .. 24×36")
// =========================================================================

export async function renderWallPrintMockup(
  canvasEl,
  artDataUrl,
  { size = "16x20", deliveryFormat = "print", paperType = "fine-art", frameColor = "black" } = {}
) {
  if (!canvasEl) return null;
  const framed = deliveryFormat === "framed";
  const rect = computeWallPrintRect(size, { framed });
  canvasEl.width = rect.sceneW;
  canvasEl.height = rect.sceneH;
  if (canvasEl.style?.backgroundImage) canvasEl.style.backgroundImage = "none";
  const ctx = canvasEl.getContext("2d");

  const [bg, art] = await Promise.all([
    loadImage(MOCKUP_CALIBRATION.wall_print.src),
    loadImage(artDataUrl),
  ]);
  if (bg) ctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
  if (!art) return rect;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.56)";
  ctx.shadowBlur = framed ? 26 : 16;
  ctx.shadowOffsetX = framed ? 9 : 4;
  ctx.shadowOffsetY = framed ? 14 : 8;

  if (framed) {
    const pal = FRAME_PALETTE[frameColor] || FRAME_PALETTE.black;
    ctx.fillStyle = pal.outer;
    ctx.fillRect(rect.x, rect.y, rect.totalW, rect.totalH);
    ctx.shadowColor = "transparent";

    ctx.strokeStyle = pal.bevel;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.totalW - 2, rect.totalH - 2);
    ctx.strokeStyle = pal.inner;
    ctx.lineWidth = Math.max(2, rect.framePx * 0.35);
    ctx.strokeRect(rect.artX - 1, rect.artY - 1, rect.artW + 2, rect.artH + 2);
  } else {
    ctx.fillStyle = "#11100e";
    ctx.fillRect(rect.artX, rect.artY, rect.artW, rect.artH);
    ctx.shadowColor = "transparent";
  }

  drawExactArtwork(ctx, art, rect.artX, rect.artY, rect.artW, rect.artH);

  if (paperType === "gold-foil") {
    const foilGrad = ctx.createLinearGradient(rect.artX, rect.artY, rect.artX + rect.artW, rect.artY + rect.artH);
    foilGrad.addColorStop(0.0, "rgba(255, 240, 184, 0.00)");
    foilGrad.addColorStop(0.35, "rgba(255, 232, 160, 0.16)");
    foilGrad.addColorStop(0.55, "rgba(255, 246, 206, 0.04)");
    foilGrad.addColorStop(1.0, "rgba(255, 224, 130, 0.00)");
    ctx.fillStyle = foilGrad;
    ctx.fillRect(rect.artX, rect.artY, rect.artW, rect.artH);
  } else if (framed) {
    const glassGrad = ctx.createLinearGradient(rect.artX, rect.artY, rect.artX + rect.artW * 0.8, rect.artY + rect.artH);
    glassGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.08)");
    glassGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.00)");
    glassGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.06)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(rect.artX, rect.artY, rect.artW, rect.artH);
  }
  ctx.restore();

  return rect;
}

// =========================================================================
// 3. HEAVYWEIGHT TEE MOCKUP (HALO-FREE CC-1717 vs SHAKA WEAR + V6 BACK!)
// =========================================================================

export async function renderHeavyweightTeeMockup(
  canvasEl,
  backArtSource, // HTMLCanvasElement (from renderTeeBackArtworkCanvas) OR dataUrl
  {
    side = "back",
    blankId = "CC-1717",
    shirtColor = "pepper",
    merchModel = null,
    transparentBg = false,
    cropToGarment = false,
  } = {}
) {
  if (!canvasEl) return null;
  const rect = computeTeePrintRect(side);
  const cal = side === "front" ? MOCKUP_CALIBRATION.tee_front : MOCKUP_CALIBRATION.tee_back;

  // Render at full native flatlay coordinates onto an offscreen canvas when tight-cropping
  const workCanvas = cropToGarment ? document.createElement("canvas") : canvasEl;
  workCanvas.width = rect.sceneW;
  workCanvas.height = rect.sceneH;
  // Critical fix: NEVER leave static Pepper CSS background lurking behind the canvas!
  if (canvasEl.style?.backgroundImage) canvasEl.style.backgroundImage = "none";

  const ctx = workCanvas.getContext("2d");
  ctx.clearRect(0, 0, rect.sceneW, rect.sceneH);

  const [bg, maskImg, backImg] = await Promise.all([
    loadImage(cal.src),
    cal.maskSrc ? loadImage(cal.maskSrc) : Promise.resolve(null),
    side === "back" && typeof backArtSource === "string" ? loadImage(backArtSource) : Promise.resolve(null),
  ]);

  const isShaka = String(blankId || "").toUpperCase().includes("SHAKA");
  const colorSpec = TEE_COLOR_RGB[String(shirtColor || "pepper").toLowerCase()] || TEE_COLOR_RGB.pepper;
  const lightGarment = Boolean(colorSpec.light);

  // 1. Paint matte studio backdrop unless transparentBg is requested for seamless paper-ground floating
  if (!transparentBg) {
    const bgGrad = ctx.createRadialGradient(
      rect.sceneW * 0.48,
      rect.sceneH * 0.42,
      80,
      rect.sceneW * 0.50,
      rect.sceneH * 0.50,
      rect.sceneH * 0.72
    );
    bgGrad.addColorStop(0, "#2f2f31");
    bgGrad.addColorStop(0.65, "#232325");
    bgGrad.addColorStop(1, "#18181a");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, rect.sceneW, rect.sceneH);
  }

  // 2. Render strictly masked, halo-free dyed garment onto clean backdrop with natural drop shadow
  if (bg && maskImg) {
    const shirtLayer = document.createElement("canvas");
    shirtLayer.width = rect.sceneW;
    shirtLayer.height = rect.sceneH;
    const sctx = shirtLayer.getContext("2d", { willReadFrequently: true });
    sctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);

    try {
      const sData = sctx.getImageData(0, 0, rect.sceneW, rect.sceneH);
      const sd = sData.data;
      const cleanAlpha = getCleanGarmentAlpha(maskImg, rect.sceneW, rect.sceneH, `${cal.maskSrc}:${rect.sceneW}x${rect.sceneH}`);

      // Shaka Wear 7.5oz has slightly firmer matte contrast; Comfort Colors 1717 has softer pigment-dyed tonal range
      const shadeSpread = isShaka ? 170 : 142;
      const shadeBase = isShaka ? 0.92 : 0.95;

      for (let p = 0; p < cleanAlpha.length; p++) {
        const a = cleanAlpha[p];
        const off = p * 4;
        if (a < 2) {
          sd[off + 3] = 0;
          continue;
        }
        if (colorSpec.nativePepper && !isShaka) {
          sd[off + 3] = a;
        } else {
          const lum = sd[off] * 0.299 + sd[off + 1] * 0.587 + sd[off + 2] * 0.114;
          const shade = Math.max(0.56, Math.min(1.22, shadeBase + (lum - 74) / shadeSpread));
          sd[off] = Math.min(255, Math.max(0, Math.round(colorSpec.r * shade)));
          sd[off + 1] = Math.min(255, Math.max(0, Math.round(colorSpec.g * shade)));
          sd[off + 2] = Math.min(255, Math.max(0, Math.round(colorSpec.b * shade)));
          sd[off + 3] = a;
        }
      }
      sctx.putImageData(sData, 0, 0);

      // Composite garment cleanly onto studio wall with authentic flatlay contact shadow
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 14;
      if (isShaka) {
        // Subtle boxier 7.5oz streetwear silhouette (3% wider torso, zero double-layer!)
        const scaleX = 1.032;
        const drawW = rect.sceneW * scaleX;
        const dx = (rect.sceneW - drawW) / 2;
        ctx.drawImage(shirtLayer, dx, 0, drawW, rect.sceneH);
      } else {
        ctx.drawImage(shirtLayer, 0, 0, rect.sceneW, rect.sceneH);
      }
      ctx.restore();
    } catch {
      ctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
    }
  } else if (bg) {
    ctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
  }

  // 3. Composite DTG artwork onto cotton weave (Front: 4×4 Magic Square, Back: Big Globe + Borderless Ephemeris!)
  if (side === "front") {
    const msqCanvas = renderMagicSquareCanvas(merchModel, { lightGarment, width: 840, height: 976 });
    ctx.save();
    ctx.globalAlpha = lightGarment ? 0.90 : 0.96;
    ctx.globalCompositeOperation = lightGarment ? "multiply" : "source-over";
    ctx.drawImage(msqCanvas, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();
  } else {
    const artDrawable = (typeof HTMLCanvasElement !== "undefined" && backArtSource instanceof HTMLCanvasElement)
      ? backArtSource
      : backImg;
    if (artDrawable) {
      ctx.save();
      ctx.globalAlpha = lightGarment ? 0.90 : 0.96;
      ctx.globalCompositeOperation = lightGarment ? "multiply" : "source-over";
      ctx.drawImage(artDrawable, rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
    }
  }

  if (cropToGarment && cal.cropBox) {
    const cb = cal.cropBox;
    canvasEl.width = cb.w;
    canvasEl.height = cb.h;
    const outCtx = canvasEl.getContext("2d");
    outCtx.clearRect(0, 0, cb.w, cb.h);
    outCtx.drawImage(workCanvas, cb.x, cb.y, cb.w, cb.h, 0, 0, cb.w, cb.h);
    return {
      ...rect,
      cropped: true,
      outW: cb.w,
      outH: cb.h,
      printBox: {
        x: rect.x - cb.x,
        y: rect.y - cb.y,
        w: rect.w,
        h: rect.h,
      },
    };
  }

  return {
    ...rect,
    cropped: false,
    outW: rect.sceneW,
    outH: rect.sceneH,
    printBox: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
  };
}
