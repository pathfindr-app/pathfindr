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
    // 15% larger Magic Square chest print (5.35 × 6.21 in) squarely seated over left chest pocket
    printWidthIn: 5.35,
    printHeightIn: 6.21,
    printCenterOffsetXIn: 4.82,
    printCenterOffsetYFromCollarIn: 10.05,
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
    // Enlarged shoulder-to-shoulder sky globe + generously spaced borderless ephemeris underneath (13.9 × 18.5 in)
    printWidthIn: 13.9,
    printHeightIn: 18.5,
    printTopOffsetFromCollarIn: 0.85,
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
export function renderMagicSquareCanvas(natalSummary, { lightGarment = false, inkColor = null, width = 520, height = 604 } = {}) {
  return renderEsotericMagicSquareCanvas(natalSummary, {
    lightGround: lightGarment,
    inkColor,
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
// 2. TRUE-SCALE GALLERY WALL PRINT MOCKUP (HI-DPI CLOSE-UP PLATE + ON-WALL)
// =========================================================================

export async function renderWallPrintMockup(
  canvasEl,
  artDataUrl,
  {
    size = "16x20",
    deliveryFormat = "print",
    paperType = "fine-art",
    frameColor = "black",
    paperHex = "#181715",
    viewMode = "plate", // "plate" (razor-sharp 2200×2500 hero closeup!) | "wall" (2.5× Hi-DPI over credenza)
  } = {}
) {
  if (!canvasEl) return null;
  const framed = deliveryFormat === "framed";
  const rect = computeWallPrintRect(size, { framed });
  if (canvasEl.style?.backgroundImage) canvasEl.style.backgroundImage = "none";

  const [bg, art] = await Promise.all([
    viewMode === "wall" ? loadImage(MOCKUP_CALIBRATION.wall_print.src) : Promise.resolve(null),
    loadImage(artDataUrl),
  ]);
  if (!art) return rect;

  // MODE A: Razor-Sharp Gallery Print Close-Up (fills ~89% of viewport at 2200×2500 so 3× zoom stays razor sharp!)
  if (viewMode !== "wall") {
    const W = 2200;
    const H = 2500;
    canvasEl.width = W;
    canvasEl.height = H;
    const ctx = canvasEl.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Subtle warm gallery backdrop matching Pathfindr's archival atmosphere
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.44, 140, W * 0.5, H * 0.5, H * 0.72);
    bgGrad.addColorStop(0, "#2b2823");
    bgGrad.addColorStop(0.58, "#1f1d1a");
    bgGrad.addColorStop(1, "#161512");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const dims = PRINT_SIZE_INCHES[size] || PRINT_SIZE_INCHES["16x20"];
    const aspect = dims.w / dims.h;
    const maxW = W * 0.86;
    const maxH = H * 0.90;
    let totalW = maxW;
    let totalH = totalW / aspect;
    if (totalH > maxH) {
      totalH = maxH;
      totalW = totalH * aspect;
    }
    const framePx = framed ? Math.round(Math.max(28, Math.min(62, totalW * 0.036))) : 0;
    const matPx = framed ? Math.round(framePx * 0.14) : 0;
    const x = Math.round((W - totalW) / 2);
    const y = Math.round((H - totalH) / 2);
    const artX = x + framePx + matPx;
    const artY = y + framePx + matPx;
    const artW = Math.round(totalW - (framePx + matPx) * 2);
    const artH = Math.round(totalH - (framePx + matPx) * 2);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
    ctx.shadowBlur = framed ? 72 : 48;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = framed ? 32 : 20;

    if (framed) {
      const pal = FRAME_PALETTE[frameColor] || FRAME_PALETTE.black;
      ctx.fillStyle = pal.outer;
      ctx.fillRect(x, y, totalW, totalH);
      ctx.shadowColor = "transparent";

      ctx.strokeStyle = pal.bevel;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(x + 2, y + 2, totalW - 4, totalH - 4);
      ctx.strokeStyle = pal.inner;
      ctx.lineWidth = Math.max(4, framePx * 0.28);
      ctx.strokeRect(artX - 3, artY - 3, artW + 6, artH + 6);
      ctx.fillStyle = paperHex || "#181715";
      ctx.fillRect(artX, artY, artW, artH);
    } else {
      ctx.fillStyle = paperHex || "#181715";
      ctx.fillRect(artX, artY, artW, artH);
      ctx.shadowColor = "transparent";
    }

    drawExactArtwork(ctx, art, artX, artY, artW, artH);

    // Subtle tactile paper tooth / archival cotton or museum glass sheen
    if (paperType === "gold-foil") {
      const foilGrad = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
      foilGrad.addColorStop(0.0, "rgba(255, 240, 184, 0.00)");
      foilGrad.addColorStop(0.36, "rgba(255, 232, 160, 0.14)");
      foilGrad.addColorStop(0.54, "rgba(255, 246, 206, 0.04)");
      foilGrad.addColorStop(1.0, "rgba(255, 224, 130, 0.00)");
      ctx.fillStyle = foilGrad;
      ctx.fillRect(artX, artY, artW, artH);
    } else if (framed) {
      const glassGrad = ctx.createLinearGradient(artX, artY, artX + artW * 0.85, artY + artH);
      glassGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.06)");
      glassGrad.addColorStop(0.42, "rgba(255, 255, 255, 0.00)");
      glassGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.05)");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(artX, artY, artW, artH);
    } else {
      // Crisp 1px physical paper edge highlight
      ctx.strokeStyle = "rgba(255, 246, 224, 0.10)";
      ctx.lineWidth = 2;
      ctx.strokeRect(artX + 1, artY + 1, artW - 2, artH - 2);
    }
    ctx.restore();

    return { ...rect, viewMode: "plate" };
  }

  // MODE B: 2.5× Hi-DPI True-Scale Gallery Room View (2880×2160 cropped tightly so print is sharp even at 3× zoom!)
  const s = 2.5;
  const cropX = 110;
  const cropY = 48;
  const cropW = rect.sceneW - 220;
  const cropH = rect.sceneH - 86;
  canvasEl.width = Math.round(cropW * s);
  canvasEl.height = Math.round(cropH * s);
  const ctx = canvasEl.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (bg) {
    ctx.drawImage(bg, cropX, cropY, cropW, cropH, 0, 0, canvasEl.width, canvasEl.height);
  }

  const rx = (rect.x - cropX) * s;
  const ry = (rect.y - cropY) * s;
  const rtw = rect.totalW * s;
  const rth = rect.totalH * s;
  const rax = (rect.artX - cropX) * s;
  const ray = (rect.artY - cropY) * s;
  const raw = rect.artW * s;
  const rah = rect.artH * s;
  const rf = rect.framePx * s;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.56)";
  ctx.shadowBlur = (framed ? 26 : 16) * s;
  ctx.shadowOffsetX = (framed ? 9 : 4) * s;
  ctx.shadowOffsetY = (framed ? 14 : 8) * s;

  if (framed) {
    const pal = FRAME_PALETTE[frameColor] || FRAME_PALETTE.black;
    ctx.fillStyle = pal.outer;
    ctx.fillRect(rx, ry, rtw, rth);
    ctx.shadowColor = "transparent";

    ctx.strokeStyle = pal.bevel;
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(rx + s, ry + s, rtw - 2 * s, rth - 2 * s);
    ctx.strokeStyle = pal.inner;
    ctx.lineWidth = Math.max(2 * s, rf * 0.35);
    ctx.strokeRect(rax - s, ray - s, raw + 2 * s, rah + 2 * s);
    ctx.fillStyle = paperHex || "#181715";
    ctx.fillRect(rax, ray, raw, rah);
  } else {
    ctx.fillStyle = paperHex || "#181715";
    ctx.fillRect(rax, ray, raw, rah);
    ctx.shadowColor = "transparent";
  }

  drawExactArtwork(ctx, art, rax, ray, raw, rah);

  if (paperType === "gold-foil") {
    const foilGrad = ctx.createLinearGradient(rax, ray, rax + raw, ray + rah);
    foilGrad.addColorStop(0.0, "rgba(255, 240, 184, 0.00)");
    foilGrad.addColorStop(0.35, "rgba(255, 232, 160, 0.16)");
    foilGrad.addColorStop(0.55, "rgba(255, 246, 206, 0.04)");
    foilGrad.addColorStop(1.0, "rgba(255, 224, 130, 0.00)");
    ctx.fillStyle = foilGrad;
    ctx.fillRect(rax, ray, raw, rah);
  } else if (framed) {
    const glassGrad = ctx.createLinearGradient(rax, ray, rax + raw * 0.8, ray + rah);
    glassGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.08)");
    glassGrad.addColorStop(0.45, "rgba(255, 255, 255, 0.00)");
    glassGrad.addColorStop(1.0, "rgba(0, 0, 0, 0.06)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(rax, ray, raw, rah);
  }
  ctx.restore();

  return { ...rect, viewMode: "wall" };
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
    inkColor = null,
    merchModel = null,
    transparentBg = false,
    cropToGarment = false,
    renderScale = 1,
  } = {}
) {
  if (!canvasEl) return null;
  const rect = computeTeePrintRect(side);
  const cal = side === "front" ? MOCKUP_CALIBRATION.tee_front : MOCKUP_CALIBRATION.tee_back;
  const hiScale = Math.max(1, Math.min(2.5, Number(renderScale) || (cropToGarment ? 2 : 1)));

  // 1. Build masked garment base at native flatlay resolution (864×1152)
  const baseCanvas = document.createElement("canvas");
  baseCanvas.width = rect.sceneW;
  baseCanvas.height = rect.sceneH;
  if (canvasEl.style?.backgroundImage) canvasEl.style.backgroundImage = "none";
  const bctx = baseCanvas.getContext("2d");
  bctx.clearRect(0, 0, rect.sceneW, rect.sceneH);

  const [bg, maskImg, backImg] = await Promise.all([
    loadImage(cal.src),
    cal.maskSrc ? loadImage(cal.maskSrc) : Promise.resolve(null),
    side === "back" && typeof backArtSource === "string" ? loadImage(backArtSource) : Promise.resolve(null),
  ]);

  const isShaka = String(blankId || "").toUpperCase().includes("SHAKA");
  const colorSpec = TEE_COLOR_RGB[String(shirtColor || "pepper").toLowerCase()] || TEE_COLOR_RGB.pepper;
  const lightGarment = Boolean(colorSpec.light);

  if (!transparentBg) {
    const bgGrad = bctx.createRadialGradient(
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
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, rect.sceneW, rect.sceneH);
  }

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

      bctx.save();
      bctx.shadowColor = "rgba(0, 0, 0, 0.52)";
      bctx.shadowBlur = 28;
      bctx.shadowOffsetX = 0;
      bctx.shadowOffsetY = 14;
      if (isShaka) {
        const scaleX = 1.032;
        const drawW = rect.sceneW * scaleX;
        const dx = (rect.sceneW - drawW) / 2;
        bctx.drawImage(shirtLayer, dx, 0, drawW, rect.sceneH);
      } else {
        bctx.drawImage(shirtLayer, 0, 0, rect.sceneW, rect.sceneH);
      }
      bctx.restore();
    } catch {
      bctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
    }
  } else if (bg) {
    bctx.drawImage(bg, 0, 0, rect.sceneW, rect.sceneH);
  }

  // 2. Output at crisp 2× Hi-DPI Retina resolution BEFORE compositing vector artwork so prints are RAZOR SHARP!
  const cb = cropToGarment && cal.cropBox ? cal.cropBox : { x: 0, y: 0, w: rect.sceneW, h: rect.sceneH };
  const outW = Math.round(cb.w * hiScale);
  const outH = Math.round(cb.h * hiScale);
  canvasEl.width = outW;
  canvasEl.height = outH;
  const ctx = canvasEl.getContext("2d");
  ctx.clearRect(0, 0, outW, outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(baseCanvas, cb.x, cb.y, cb.w, cb.h, 0, 0, outW, outH);

  const px = (rect.x - cb.x) * hiScale;
  const py = (rect.y - cb.y) * hiScale;
  const pw = rect.w * hiScale;
  const ph = rect.h * hiScale;

  // 3. Composite full-resolution DTG artwork directly onto the 2× Hi-DPI garment canvas!
  const resolvedInk = ["gold", "white", "black"].includes(String(inkColor || "").toLowerCase())
    ? String(inkColor).toLowerCase()
    : (lightGarment ? "black" : "gold");
  const useMultiply = lightGarment && (resolvedInk === "black" || resolvedInk === "gold");

  if (side === "front") {
    const msqCanvas = renderMagicSquareCanvas(merchModel, {
      lightGarment,
      inkColor: resolvedInk,
      width: 1200,
      height: 1395,
    });
    ctx.save();
    ctx.globalAlpha = useMultiply ? 0.90 : 0.96;
    ctx.globalCompositeOperation = useMultiply ? "multiply" : "source-over";
    ctx.drawImage(msqCanvas, px, py, pw, ph);
    ctx.restore();
  } else {
    const artDrawable = (typeof HTMLCanvasElement !== "undefined" && backArtSource instanceof HTMLCanvasElement)
      ? backArtSource
      : backImg;
    if (artDrawable) {
      ctx.save();
      ctx.globalAlpha = useMultiply ? 0.90 : 0.96;
      ctx.globalCompositeOperation = useMultiply ? "multiply" : "source-over";
      ctx.drawImage(artDrawable, px, py, pw, ph);
      ctx.restore();
    }
  }

  return {
    ...rect,
    cropped: Boolean(cropToGarment && cal.cropBox),
    outW,
    outH,
    printBox: { x: px, y: py, w: pw, h: ph },
  };
}
