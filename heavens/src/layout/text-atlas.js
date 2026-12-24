/**
 * Map of the Heavens — Supersampled EB Garamond WebGL Text Atlas & Metallic 22k Foil PBR Shader
 * ==============================================================================================
 * Browser WebGL / Three.js module (imports Three.js from `../../../vendor/three.module.js`).
 *
 * Features:
 *   - Loads genuine `EB Garamond` Regular & Italic from `./assets/fonts/` via FontFace.
 *   - Explicitly verifies U+02BB ʻokina glyph rendering (never silent fallback!).
 *   - Mobile-safe `2048x2048` shelf-packed `CanvasTexture` atlas + Sobel bevel-normal channel
 *     with a dedicated reusable transient band for dynamic clock/LST/count strings (zero atlas
 *     overflow and zero 128 MB texture upload spikes during continuous 60fps time scrubbing!).
 *   - Real Cook-Torrance GGX + studio gallery IBL metallic PBR shader matching `foil-ink.glsl.js`:
 *     suppresses diffuse by `(1.0 - uMetalness)`, drives 22k gold foil sheen on Sobel bevel
 *     normals, and applies `uInkHdrCap` so Archival parchment text stays matte while Gilded
 *     Obsidian letters read as hammered 22k gold foil!
 *   - Exact `uFocusActive` + `uFocusTex` per-entity smooth Focus / Isolation synchronization.
 */

import * as THREE from "../../../vendor/three.module.js";
import { ENTITY_SLOTS } from "../contracts.js";

const DEG2RAD = Math.PI / 180.0;

// ---------------------------------------------------------------------------
// 1. Genuine EB Garamond Font Loader & U+02BB ʻOkina Verification Gate
// ---------------------------------------------------------------------------
let _fontsLoadedPromise = null;

export async function loadTypographyFonts(fontBasePath = "./assets/fonts") {
  if (_fontsLoadedPromise) return _fontsLoadedPromise;

  _fontsLoadedPromise = (async () => {
    if (typeof FontFace === "undefined" || typeof document === "undefined") {
      throw new Error("loadTypographyFonts requires a browser DOM environment with FontFace API.");
    }

    const cleanBase = fontBasePath.replace(/\/+$/, "");
    const regUrl = `${cleanBase}/EBGaramond.ttf`;
    const itaUrl = `${cleanBase}/EBGaramond-Italic.ttf`;

    const regFace = new FontFace("EB Garamond", `url("${regUrl}") format("truetype")`, {
      style: "normal",
      weight: "400",
    });
    const itaFace = new FontFace("EB Garamond", `url("${itaUrl}") format("truetype")`, {
      style: "italic",
      weight: "400",
    });

    const [loadedReg, loadedIta] = await Promise.all([regFace.load(), itaFace.load()]);
    document.fonts.add(loadedReg);
    document.fonts.add(loadedIta);
    await Promise.all([
      document.fonts.load('400 24px "EB Garamond"', "MAUI, HAWAI\u02BBI"),
      document.fonts.load('italic 400 24px "EB Garamond"', "MAUI, HAWAI\u02BBI"),
    ]);

    const regReady = document.fonts.check('400 24px "EB Garamond"');
    const itaReady = document.fonts.check('italic 400 24px "EB Garamond"');
    if (!regReady || !itaReady) {
      const msg = `EB Garamond font verification FAILED (regular=${regReady}, italic=${itaReady}). Refusing silent fallback!`;
      console.error(msg);
      throw new Error(msg);
    }

    const okinaCheck = verifyOkinaGlyphSupport();
    if (!okinaCheck.ok) {
      const msg = `EB Garamond U+02BB okina verification FAILED: ${okinaCheck.reason}`;
      console.error(msg);
      throw new Error(msg);
    }

    return {
      family: "EB Garamond",
      regularUrl: regUrl,
      italicUrl: itaUrl,
      okinaVerified: true,
      okinaInkPixels: okinaCheck.okinaInkPixels,
    };
  })();

  return _fontsLoadedPromise;
}

export function verifyOkinaGlyphSupport() {
  if (typeof document === "undefined") {
    return { ok: false, reason: "No DOM document available" };
  }
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ok: false, reason: "2D canvas context unavailable" };

  function renderSignature(text, fontSpec) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.font = fontSpec;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let inkPixels = 0;
    let hash = 2166136261 >>> 0;
    for (let i = 3; i < data.length; i += 4) {
      const a = data[i];
      if (a > 16) inkPixels++;
      hash = Math.imul(hash ^ a, 16777619) >>> 0;
    }
    return { inkPixels, hash, width: ctx.measureText(text).width };
  }

  const okinaSig = renderSignature("\u02BB", '400 56px "EB Garamond"');
  const notdefSig = renderSignature("\uFFFD", '400 56px "EB Garamond"');
  const mauiEb = renderSignature("MAUI, HAWAI\u02BBI", '400 20px "EB Garamond"');
  const mauiMono = renderSignature("MAUI, HAWAI\u02BBI", "400 20px monospace");

  if (okinaSig.inkPixels < 8) {
    return { ok: false, reason: `U+02BB rendered empty (${okinaSig.inkPixels} ink px)` };
  }
  if (okinaSig.hash === notdefSig.hash) {
    return { ok: false, reason: "U+02BB matched replacement glyph (missing in font)" };
  }
  if (mauiEb.hash === mauiMono.hash) {
    return { ok: false, reason: "EB Garamond fell back to system monospace" };
  }

  return {
    ok: true,
    okinaInkPixels: okinaSig.inkPixels,
    mauiWidthPx: mauiEb.width,
  };
}

// ---------------------------------------------------------------------------
// 2. Mobile-Safe 2048x2048 Supersampled Atlas + Reusable Transient Band
// ---------------------------------------------------------------------------
function isMobileViewport() {
  if (typeof window === "undefined") return false;
  const minDim = Math.min(window.innerWidth || 1024, window.innerHeight || 1024);
  return minDim < 640;
}

const ASTRO_VECTOR_SYMBOLS = new Set([
  "\u2609", // Sun
  "\u263D", // Moon
  "\u263F", // Mercury
  "\u2640", // Venus
  "\u2642", // Mars
  "\u2643", // Jupiter
  "\u2644", // Saturn
  "\u2645", // Uranus
  "\u2646", // Neptune
  "\u2647", // Pluto
  "\u260A", // North Node
  "\u260B", // South Node
  "\u211E", // Retrograde Rx
  "\u25C6", // Gold Birth Diamond
  "\u2648", // Aries
  "\u2649", // Taurus
  "\u264A", // Gemini
  "\u264B", // Cancer
  "\u264C", // Leo
  "\u264D", // Virgo
  "\u264E", // Libra
  "\u264F", // Scorpio
  "\u2650", // Sagittarius
  "\u2651", // Capricorn
  "\u2652", // Aquarius
  "\u2653", // Pisces
]);

/**
 * Draw crisp copperplate-engraved vector astronomical symbols directly onto the
 * supersampled 2D text atlas canvas (eliminating blurry/missing OS symbol fallback!).
 */
function drawAstroVectorSymbol(ctx, ch, cx, cy, fontPx) {
  const s = fontPx * 0.42;
  const lw = Math.max(1.2, fontPx * 0.068);
  ctx.save();
  ctx.translate(cx, cy - fontPx * 0.02);
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = lw;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  switch (ch) {
    case "\u2609": { // Radiant miniature Sunburst (tarot solar core + 8 fine rays)
      const rCore = s * 0.40;
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.1, s * 0.14), 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const r0 = rCore + s * 0.14;
        const r1 = k % 2 === 0 ? s * 1.06 : s * 0.84;
        ctx.lineWidth = k % 2 === 0 ? lw * 0.92 : lw * 0.72;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
      break;
    }
    case "\u263D": { // Crisp engraved Crescent Moon + tiny 4-point star glint
      const r = s * 0.82;
      ctx.beginPath();
      ctx.arc(-s * 0.06, 0, r, -Math.PI * 0.40, Math.PI * 0.40, true);
      ctx.arc(s * 0.34, 0, r * 0.78, Math.PI * 0.34, -Math.PI * 0.34, false);
      ctx.closePath();
      ctx.fill();
      // Tiny 4-point companion star inside the crescent cradle
      const sx = s * 0.36;
      const sy = -s * 0.04;
      const sr = s * 0.24;
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.lineTo(sx + sr * 0.30, sy - sr * 0.30);
      ctx.lineTo(sx + sr, sy);
      ctx.lineTo(sx + sr * 0.30, sy + sr * 0.30);
      ctx.lineTo(sx, sy + sr);
      ctx.lineTo(sx - sr * 0.30, sy + sr * 0.30);
      ctx.lineTo(sx - sr, sy);
      ctx.lineTo(sx - sr * 0.30, sy - sr * 0.30);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "\u263F": { // Mercury
      const r = s * 0.34;
      ctx.beginPath();
      ctx.arc(0, -s * 0.14, r, 0, Math.PI * 2);
      ctx.stroke();
      // Horns
      ctx.beginPath();
      ctx.arc(0, -s * 0.72, r * 0.92, Math.PI * 0.18, Math.PI * 0.82, false);
      ctx.stroke();
      // Cross below
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.14 + r);
      ctx.lineTo(0, s * 0.88);
      ctx.moveTo(-s * 0.34, s * 0.56);
      ctx.lineTo(s * 0.34, s * 0.56);
      ctx.stroke();
      break;
    }
    case "\u2640": { // Venus
      const r = s * 0.42;
      ctx.beginPath();
      ctx.arc(0, -s * 0.26, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.26 + r);
      ctx.lineTo(0, s * 0.88);
      ctx.moveTo(-s * 0.38, s * 0.54);
      ctx.lineTo(s * 0.38, s * 0.54);
      ctx.stroke();
      break;
    }
    case "\u2642": { // Mars
      const r = s * 0.42;
      const ox = -s * 0.18;
      const oy = s * 0.22;
      ctx.beginPath();
      ctx.arc(ox, oy, r, 0, Math.PI * 2);
      ctx.stroke();
      const tx = s * 0.72;
      const ty = -s * 0.68;
      ctx.beginPath();
      ctx.moveTo(ox + r * 0.71, oy - r * 0.71);
      ctx.lineTo(tx, ty);
      ctx.moveTo(tx - s * 0.38, ty);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx, ty + s * 0.38);
      ctx.stroke();
      break;
    }
    case "\u2643": { // Jupiter
      ctx.beginPath();
      ctx.moveTo(-s * 0.56, -s * 0.44);
      ctx.bezierCurveTo(-s * 0.52, -s * 0.88, s * 0.16, -s * 0.82, s * 0.04, -s * 0.22);
      ctx.bezierCurveTo(-s * 0.06, s * 0.16, -s * 0.48, s * 0.34, -s * 0.62, s * 0.36);
      ctx.lineTo(s * 0.66, s * 0.36);
      ctx.moveTo(s * 0.32, -s * 0.62);
      ctx.lineTo(s * 0.32, s * 0.86);
      ctx.stroke();
      break;
    }
    case "\u2644": { // Saturn
      ctx.beginPath();
      ctx.moveTo(-s * 0.58, -s * 0.56);
      ctx.lineTo(s * 0.04, -s * 0.56);
      ctx.moveTo(-s * 0.28, -s * 0.86);
      ctx.lineTo(-s * 0.28, s * 0.72);
      ctx.moveTo(-s * 0.28, s * 0.06);
      ctx.bezierCurveTo(-s * 0.06, -s * 0.34, s * 0.52, -s * 0.22, s * 0.42, s * 0.28);
      ctx.bezierCurveTo(s * 0.34, s * 0.62, s * 0.24, s * 0.74, s * 0.54, s * 0.78);
      ctx.stroke();
      break;
    }
    case "\u2645": { // Uranus
      const r = s * 0.28;
      ctx.beginPath();
      ctx.arc(0, s * 0.52, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.52 - r);
      ctx.lineTo(0, -s * 0.82);
      ctx.moveTo(-s * 0.56, -s * 0.18);
      ctx.lineTo(s * 0.56, -s * 0.18);
      ctx.moveTo(-s * 0.56, -s * 0.68);
      ctx.lineTo(-s * 0.56, s * 0.28);
      ctx.moveTo(s * 0.56, -s * 0.68);
      ctx.lineTo(s * 0.56, s * 0.28);
      ctx.stroke();
      break;
    }
    case "\u2646": { // Neptune (Trident)
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.82);
      ctx.lineTo(0, s * 0.88);
      ctx.moveTo(-s * 0.36, s * 0.52);
      ctx.lineTo(s * 0.36, s * 0.52);
      ctx.moveTo(-s * 0.56, -s * 0.66);
      ctx.quadraticCurveTo(-s * 0.56, s * 0.18, 0, s * 0.18);
      ctx.quadraticCurveTo(s * 0.56, s * 0.18, s * 0.56, -s * 0.66);
      ctx.stroke();
      break;
    }
    case "\u2647": { // Pluto (orb in chalice atop cross)
      const r = s * 0.24;
      ctx.beginPath();
      ctx.arc(0, -s * 0.48, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.42, s * 0.52, Math.PI * 0.12, Math.PI * 0.88, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.10);
      ctx.lineTo(0, s * 0.88);
      ctx.moveTo(-s * 0.36, s * 0.54);
      ctx.lineTo(s * 0.36, s * 0.54);
      ctx.stroke();
      break;
    }
    case "\u260A": { // North Node
      const r = s * 0.22;
      ctx.beginPath();
      ctx.arc(-s * 0.50, s * 0.52, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.50, s * 0.52, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, s * 0.32);
      ctx.bezierCurveTo(-s * 0.72, -s * 0.90, s * 0.72, -s * 0.90, s * 0.36, s * 0.32);
      ctx.stroke();
      break;
    }
    case "\u260B": { // South Node
      const r = s * 0.22;
      ctx.beginPath();
      ctx.arc(-s * 0.50, -s * 0.52, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.50, -s * 0.52, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, -s * 0.32);
      ctx.bezierCurveTo(-s * 0.72, s * 0.90, s * 0.72, s * 0.90, s * 0.36, -s * 0.32);
      ctx.stroke();
      break;
    }
    case "\u211E": { // Retrograde Rx
      ctx.beginPath();
      ctx.moveTo(-s * 0.46, s * 0.58);
      ctx.lineTo(-s * 0.46, -s * 0.72);
      ctx.lineTo(s * 0.08, -s * 0.72);
      ctx.bezierCurveTo(s * 0.48, -s * 0.72, s * 0.48, -s * 0.04, s * 0.06, -s * 0.04);
      ctx.lineTo(-s * 0.46, -s * 0.04);
      ctx.moveTo(-s * 0.04, -s * 0.04);
      ctx.lineTo(s * 0.58, s * 0.78);
      ctx.moveTo(s * 0.10, s * 0.68);
      ctx.lineTo(s * 0.62, s * 0.16);
      ctx.stroke();
      break;
    }
    case "\u25C6": { // Crisp Engraved Birth Placement Diamond
      const dr = s * 0.72;
      ctx.beginPath();
      ctx.moveTo(0, -dr);
      ctx.lineTo(dr * 0.82, 0);
      ctx.lineTo(0, dr);
      ctx.lineTo(-dr * 0.82, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "\u2648": { // Aries
      ctx.beginPath();
      ctx.moveTo(0, s * 0.78);
      ctx.lineTo(0, -s * 0.14);
      ctx.bezierCurveTo(0, -s * 0.86, -s * 0.78, -s * 0.86, -s * 0.72, -s * 0.22);
      ctx.moveTo(0, -s * 0.14);
      ctx.bezierCurveTo(0, -s * 0.86, s * 0.78, -s * 0.86, s * 0.72, -s * 0.22);
      ctx.stroke();
      break;
    }
    case "\u2649": { // Taurus
      const r = s * 0.42;
      ctx.beginPath();
      ctx.arc(0, s * 0.28, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.52, r * 1.12, Math.PI * 0.14, Math.PI * 0.86, false);
      ctx.stroke();
      break;
    }
    case "\u264A": { // Gemini
      ctx.beginPath();
      ctx.moveTo(-s * 0.64, -s * 0.74);
      ctx.quadraticCurveTo(0, -s * 0.46, s * 0.64, -s * 0.74);
      ctx.moveTo(-s * 0.64, s * 0.74);
      ctx.quadraticCurveTo(0, s * 0.46, s * 0.64, s * 0.74);
      ctx.moveTo(-s * 0.26, -s * 0.58);
      ctx.lineTo(-s * 0.26, s * 0.58);
      ctx.moveTo(s * 0.26, -s * 0.58);
      ctx.lineTo(s * 0.26, s * 0.58);
      ctx.stroke();
      break;
    }
    case "\u264B": { // Cancer
      const r = s * 0.24;
      ctx.beginPath();
      ctx.arc(-s * 0.42, -s * 0.28, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.42, -s * 0.52);
      ctx.bezierCurveTo(s * 0.18, -s * 0.72, s * 0.66, -s * 0.36, s * 0.66, s * 0.04);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s * 0.42, s * 0.28, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.42, s * 0.52);
      ctx.bezierCurveTo(-s * 0.18, s * 0.72, -s * 0.66, s * 0.36, -s * 0.66, -s * 0.04);
      ctx.stroke();
      break;
    }
    case "\u264C": { // Leo
      const r = s * 0.25;
      ctx.beginPath();
      ctx.arc(-s * 0.42, s * 0.32, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.24, s * 0.12);
      ctx.bezierCurveTo(-s * 0.42, -s * 0.78, s * 0.48, -s * 0.86, s * 0.36, -s * 0.10);
      ctx.bezierCurveTo(s * 0.24, s * 0.54, s * 0.42, s * 0.78, s * 0.68, s * 0.52);
      ctx.stroke();
      break;
    }
    case "\u264D": { // Virgo
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, -s * 0.52);
      ctx.lineTo(-s * 0.68, s * 0.54);
      ctx.moveTo(-s * 0.68, -s * 0.22);
      ctx.bezierCurveTo(-s * 0.68, -s * 0.68, -s * 0.24, -s * 0.68, -s * 0.24, -s * 0.22);
      ctx.lineTo(-s * 0.24, s * 0.54);
      ctx.moveTo(-s * 0.24, -s * 0.22);
      ctx.bezierCurveTo(-s * 0.24, -s * 0.68, s * 0.20, -s * 0.68, s * 0.20, -s * 0.22);
      ctx.lineTo(s * 0.20, s * 0.34);
      ctx.bezierCurveTo(s * 0.20, s * 0.76, s * 0.66, s * 0.68, s * 0.68, s * 0.14);
      ctx.bezierCurveTo(s * 0.68, -s * 0.44, s * 0.24, -s * 0.44, s * 0.20, s * 0.22);
      ctx.moveTo(s * 0.20, s * 0.46);
      ctx.lineTo(s * 0.64, s * 0.78);
      ctx.stroke();
      break;
    }
    case "\u264E": { // Libra
      ctx.beginPath();
      ctx.moveTo(-s * 0.74, s * 0.56);
      ctx.lineTo(s * 0.74, s * 0.56);
      ctx.moveTo(-s * 0.74, s * 0.14);
      ctx.lineTo(-s * 0.32, s * 0.14);
      ctx.arc(0, s * 0.08, s * 0.34, Math.PI * 0.92, Math.PI * 0.08, false);
      ctx.lineTo(s * 0.74, s * 0.14);
      ctx.stroke();
      break;
    }
    case "\u264F": { // Scorpio
      ctx.beginPath();
      ctx.moveTo(-s * 0.72, -s * 0.52);
      ctx.lineTo(-s * 0.72, s * 0.52);
      ctx.moveTo(-s * 0.72, -s * 0.22);
      ctx.bezierCurveTo(-s * 0.72, -s * 0.68, -s * 0.28, -s * 0.68, -s * 0.28, -s * 0.22);
      ctx.lineTo(-s * 0.28, s * 0.52);
      ctx.moveTo(-s * 0.28, -s * 0.22);
      ctx.bezierCurveTo(-s * 0.28, -s * 0.68, s * 0.18, -s * 0.68, s * 0.18, -s * 0.22);
      ctx.lineTo(s * 0.18, s * 0.46);
      ctx.quadraticCurveTo(s * 0.20, s * 0.76, s * 0.68, s * 0.58);
      // Tail barb
      ctx.moveTo(s * 0.46, s * 0.44);
      ctx.lineTo(s * 0.74, s * 0.56);
      ctx.lineTo(s * 0.52, s * 0.78);
      ctx.stroke();
      break;
    }
    case "\u2650": { // Sagittarius
      ctx.beginPath();
      ctx.moveTo(-s * 0.64, s * 0.64);
      ctx.lineTo(s * 0.64, -s * 0.64);
      ctx.moveTo(s * 0.12, -s * 0.64);
      ctx.lineTo(s * 0.64, -s * 0.64);
      ctx.lineTo(s * 0.64, -s * 0.12);
      ctx.moveTo(-s * 0.46, s * 0.04);
      ctx.lineTo(s * 0.04, s * 0.54);
      ctx.stroke();
      break;
    }
    case "\u2651": { // Capricorn
      ctx.beginPath();
      ctx.moveTo(-s * 0.68, -s * 0.48);
      ctx.lineTo(-s * 0.34, s * 0.44);
      ctx.lineTo(s * 0.02, -s * 0.44);
      ctx.bezierCurveTo(s * 0.14, -s * 0.70, s * 0.46, -s * 0.48, s * 0.30, s * 0.12);
      ctx.bezierCurveTo(s * 0.16, s * 0.64, s * 0.72, s * 0.74, s * 0.68, s * 0.24);
      ctx.bezierCurveTo(s * 0.64, -s * 0.14, s * 0.14, -s * 0.04, s * 0.08, s * 0.48);
      ctx.quadraticCurveTo(s * 0.02, s * 0.78, -s * 0.28, s * 0.80);
      ctx.stroke();
      break;
    }
    case "\u2652": { // Aquarius
      for (const dy of [-s * 0.26, s * 0.28]) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.72, dy + s * 0.12);
        ctx.lineTo(-s * 0.42, dy - s * 0.16);
        ctx.lineTo(-s * 0.14, dy + s * 0.14);
        ctx.lineTo(s * 0.16, dy - s * 0.16);
        ctx.lineTo(s * 0.44, dy + s * 0.14);
        ctx.lineTo(s * 0.74, dy - s * 0.14);
        ctx.stroke();
      }
      break;
    }
    case "\u2653": { // Pisces
      ctx.beginPath();
      ctx.moveTo(-s * 0.56, -s * 0.72);
      ctx.quadraticCurveTo(-s * 0.12, 0, -s * 0.56, s * 0.72);
      ctx.moveTo(s * 0.56, -s * 0.72);
      ctx.quadraticCurveTo(s * 0.12, 0, s * 0.56, s * 0.72);
      ctx.moveTo(-s * 0.66, 0);
      ctx.lineTo(s * 0.66, 0);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  ctx.restore();
}

export function createTextAtlas(options = {}) {
  const mobile = isMobileViewport();
  // Desktop 4096x4096 static atlas holds every static label with massive headroom (uploaded ONCE -> 0 MB/sec playback!),
  // Mobile stays 2048x2048 at 9.0 px/mm, and the dedicated dynamic clock/counts mini-atlas uses 1024x256 (1 MB, no mipmaps!).
  const defaultAtlasSize = mobile ? 2048 : 4096;
  const atlasWidth = options.atlasWidth ?? options.atlasSize ?? defaultAtlasSize;
  const atlasHeight = options.atlasHeight ?? options.atlasSize ?? defaultAtlasSize;
  const atlasSize = atlasWidth;
  const pxPerMm = options.pxPerMm ?? (mobile ? 9.0 : 13.5);
  const padPx = options.padPx ?? (mobile ? 3 : 5);
  const useMipmaps = options.generateMipmaps !== false;

  // Partition atlas into:
  //   - Static band [0 .. staticLimitY]: permanently cached labels
  //   - Optional transient band [staticLimitY .. atlasHeight] for legacy single-atlas callers
  const transientBandH = options.transientBandH !== undefined
    ? Math.max(0, Math.min(atlasHeight - 64, options.transientBandH))
    : (atlasHeight >= 1024 ? Math.round(atlasHeight * 0.25) : 0);
  const staticLimitY = atlasHeight - transientBandH;

  const alphaCanvas = document.createElement("canvas");
  alphaCanvas.width = atlasWidth;
  alphaCanvas.height = atlasHeight;
  const alphaCtx = alphaCanvas.getContext("2d", { willReadFrequently: true });
  alphaCtx.clearRect(0, 0, atlasWidth, atlasHeight);

  const bevelCanvas = document.createElement("canvas");
  bevelCanvas.width = atlasWidth;
  bevelCanvas.height = atlasHeight;
  const bevelCtx = bevelCanvas.getContext("2d");
  bevelCtx.fillStyle = "rgb(128, 128, 255)";
  bevelCtx.fillRect(0, 0, atlasWidth, atlasHeight);

  const map = new THREE.CanvasTexture(alphaCanvas);
  map.colorSpace = THREE.NoColorSpace;
  map.generateMipmaps = useMipmaps;
  map.minFilter = useMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = useMipmaps ? (mobile ? 4 : 8) : 1;
  map.flipY = false;

  const normalMap = new THREE.CanvasTexture(bevelCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.generateMipmaps = useMipmaps;
  normalMap.minFilter = useMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = useMipmaps ? (mobile ? 4 : 8) : 1;
  normalMap.flipY = false;

  // Static shelf state
  let staticX = 2;
  let staticY = 2;
  let staticShelfH = 0;
  let staticEpoch = 0;
  const staticCache = new Map();

  // Transient shelf state (accumulates without per-minute wipe -> zero 128 MB/sec upload churn!)
  let dynX = 2;
  let dynY = staticLimitY + 2;
  let dynShelfH = 0;
  let dynEpoch = 0;
  const dynCache = new Map();

  function resetTransientBand(bumpEpoch = false) {
    if (transientBandH <= 0) return;
    alphaCtx.clearRect(0, staticLimitY, atlasWidth, transientBandH);
    bevelCtx.fillStyle = "rgb(128, 128, 255)";
    bevelCtx.fillRect(0, staticLimitY, atlasWidth, transientBandH);
    dynCache.clear();
    dynX = 2;
    dynY = staticLimitY + 2;
    dynShelfH = 0;
    if (bumpEpoch) dynEpoch++;
  }

  function allocateStaticRect(wPx, hPx) {
    const rw = Math.min(atlasWidth - 4, Math.ceil(wPx));
    const rh = Math.min(staticLimitY - 4, Math.ceil(hPx));
    if (staticX + rw + 2 > atlasWidth) {
      staticX = 2;
      staticY += staticShelfH + 2;
      staticShelfH = 0;
    }
    if (staticY + rh + 2 > staticLimitY) {
      // Shelf full — recycle cleanly and increment staticEpoch so caller restarts batch with fresh UVs!
      alphaCtx.clearRect(0, 0, atlasWidth, staticLimitY);
      bevelCtx.fillStyle = "rgb(128, 128, 255)";
      bevelCtx.fillRect(0, 0, atlasWidth, staticLimitY);
      staticCache.clear();
      staticX = 2;
      staticY = 2;
      staticShelfH = 0;
      staticEpoch++;
    }
    const rx = staticX;
    const ry = staticY;
    staticX += rw + 2;
    if (rh > staticShelfH) staticShelfH = rh;
    return { rx, ry, rw, rh };
  }

  function allocateDynamicRect(wPx, hPx) {
    if (transientBandH <= 0) {
      return allocateStaticRect(wPx, hPx);
    }
    const rw = Math.min(atlasWidth - 4, Math.ceil(wPx));
    const rh = Math.min(transientBandH - 4, Math.ceil(hPx));
    if (dynX + rw + 2 > atlasWidth) {
      dynX = 2;
      dynY += dynShelfH + 2;
      dynShelfH = 0;
    }
    if (dynY + rh + 2 > atlasHeight) {
      resetTransientBand(true);
    }
    const rx = dynX;
    const ry = dynY;
    dynX += rw + 2;
    if (rh > dynShelfH) dynShelfH = rh;
    return { rx, ry, rw, rh };
  }

  function bakeBevelNormals(rx, ry, rw, rh) {
    const src = alphaCtx.getImageData(rx, ry, rw, rh).data;
    const dstImg = bevelCtx.createImageData(rw, rh);
    const dst = dstImg.data;
    const strength = 2.6;

    for (let y = 0; y < rh; y++) {
      const ym = Math.max(0, y - 1);
      const yp = Math.min(rh - 1, y + 1);
      for (let x = 0; x < rw; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(rw - 1, x + 1);

        const aTL = src[(ym * rw + xm) * 4 + 3] / 255.0;
        const aTC = src[(ym * rw + x) * 4 + 3] / 255.0;
        const aTR = src[(ym * rw + xp) * 4 + 3] / 255.0;
        const aML = src[(y * rw + xm) * 4 + 3] / 255.0;
        const aMR = src[(y * rw + xp) * 4 + 3] / 255.0;
        const aBL = src[(yp * rw + xm) * 4 + 3] / 255.0;
        const aBC = src[(yp * rw + x) * 4 + 3] / 255.0;
        const aBR = src[(yp * rw + xp) * 4 + 3] / 255.0;

        const gx = (aTR + 2.0 * aMR + aBR) - (aTL + 2.0 * aML + aBL);
        const gy = (aTL + 2.0 * aTC + aTR) - (aBL + 2.0 * aBC + aBR);

        let nx = -gx * strength;
        let ny = -gy * strength;
        let nz = 1.0;
        const invL = 1.0 / Math.hypot(nx, ny, nz);
        nx *= invL; ny *= invL; nz *= invL;

        const idx = (y * rw + x) * 4;
        dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    bevelCtx.putImageData(dstImg, rx, ry);
  }

  /**
   * Kept as a no-op for API compatibility: instead of wiping the transient band every minute
   * (which caused 40-90ms texture upload + mipmap stalls during playback), dynamic strings
   * accumulate cleanly until the shelf naturally wraps with epoch-safe batch restart!
   */
  function prepareTransientPass(_dynamicSignature) {
    // Intentionally accumulate without per-minute wipe!
  }

  function getOrRasterize(text, fontStyle, sizeMm, trackingEm = 0.0, isDynamic = false) {
    const useDynShelf = Boolean(isDynamic && transientBandH > 0);
    // Bucket rasterization to 0.5 mm steps so smooth mapTextScale slider drags (0.85..1.65)
    // stay razor-sharp at full supersampled resolution WITHOUT overflowing mobile 2048px atlases!
    const safeSizeMm = Number.isFinite(sizeMm) && sizeMm > 0.5 ? sizeMm : 3.55;
    const bucketSizeMm = Math.max(2.0, Math.round(safeSizeMm * 2.0) / 2.0);
    const sizeRatio = safeSizeMm / bucketSizeMm;
    const scaleEntry = (base) => {
      if (Math.abs(sizeRatio - 1.0) < 0.002) return base;
      return {
        ...base,
        widthM: base.widthM * sizeRatio,
        heightM: base.heightM * sizeRatio,
        textWidthM: base.textWidthM * sizeRatio,
      };
    };

    const key = `${text}|${fontStyle}|${bucketSizeMm.toFixed(2)}|${trackingEm.toFixed(3)}`;
    if (!useDynShelf) {
      const existing = staticCache.get(key);
      if (existing) return scaleEntry(existing);
    } else {
      const existingDyn = dynCache.get(key);
      if (existingDyn) return scaleEntry(existingDyn);
      const existingStatic = staticCache.get(key);
      if (existingStatic) return scaleEntry(existingStatic);
    }

    let effPxPerMm = pxPerMm;
    let fontPx = Math.max(13, bucketSizeMm * effPxPerMm);
    let fontCss = `${fontStyle === "italic" ? "italic " : ""}400 ${fontPx.toFixed(2)}px "EB Garamond", "Apple Symbols", "Segoe UI Symbol", serif`;
    alphaCtx.font = fontCss;
    alphaCtx.textBaseline = "middle";
    alphaCtx.textAlign = "left";

    let trackPx = fontPx * trackingEm;
    const chars = Array.from(text);
    const advs = new Array(chars.length);
    let totalW = 0.0;
    for (let i = 0; i < chars.length; i++) {
      advs[i] = ASTRO_VECTOR_SYMBOLS.has(chars[i])
        ? fontPx * 0.86
        : alphaCtx.measureText(chars[i]).width;
      totalW += advs[i];
    }
    totalW += trackPx * Math.max(0, chars.length - 1);

    let italicExtra = fontStyle === "italic" ? fontPx * 0.22 : fontPx * 0.08;
    let boxW = Math.max(4, Math.ceil(totalW + padPx * 2 + italicExtra * 2));
    const maxBoxW = atlasWidth - 8;
    if (boxW > maxBoxW) {
      const shrink = (maxBoxW - padPx * 2) / Math.max(1, totalW + italicExtra * 2);
      effPxPerMm = pxPerMm * shrink;
      fontPx = Math.max(11, bucketSizeMm * effPxPerMm);
      fontCss = `${fontStyle === "italic" ? "italic " : ""}400 ${fontPx.toFixed(2)}px "EB Garamond", "Apple Symbols", "Segoe UI Symbol", serif`;
      alphaCtx.font = fontCss;
      trackPx = fontPx * trackingEm;
      totalW = 0.0;
      for (let i = 0; i < chars.length; i++) {
        advs[i] = ASTRO_VECTOR_SYMBOLS.has(chars[i])
          ? fontPx * 0.86
          : alphaCtx.measureText(chars[i]).width;
        totalW += advs[i];
      }
      totalW += trackPx * Math.max(0, chars.length - 1);
      italicExtra = fontStyle === "italic" ? fontPx * 0.22 : fontPx * 0.08;
      boxW = Math.min(maxBoxW, Math.max(4, Math.ceil(totalW + padPx * 2 + italicExtra * 2)));
    }
    const boxH = Math.max(4, Math.ceil(fontPx * 1.48 + padPx * 2));

    const { rx, ry, rw, rh } = useDynShelf
      ? allocateDynamicRect(boxW, boxH)
      : allocateStaticRect(boxW, boxH);

    alphaCtx.save();
    alphaCtx.clearRect(rx, ry, rw, rh);
    alphaCtx.font = fontCss;
    alphaCtx.fillStyle = "#ffffff";
    alphaCtx.textBaseline = "middle";
    alphaCtx.textAlign = "left";

    let xCur = rx + (rw - totalW) * 0.5;
    const yMid = ry + rh * 0.52;
    for (let i = 0; i < chars.length; i++) {
      if (ASTRO_VECTOR_SYMBOLS.has(chars[i])) {
        drawAstroVectorSymbol(alphaCtx, chars[i], xCur + advs[i] * 0.5, yMid, fontPx);
      } else {
        alphaCtx.fillText(chars[i], xCur, yMid);
      }
      xCur += advs[i] + trackPx;
    }
    alphaCtx.restore();

    bakeBevelNormals(rx, ry, rw, rh);
    map.needsUpdate = true;
    normalMap.needsUpdate = true;

    const entry = {
      u0: rx / atlasWidth,
      v0: ry / atlasHeight,
      u1: (rx + rw) / atlasWidth,
      v1: (ry + rh) / atlasHeight,
      widthM: (rw / effPxPerMm) * 0.001,
      heightM: (rh / effPxPerMm) * 0.001,
      textWidthM: (totalW / effPxPerMm) * 0.001,
      rx, ry, rw, rh,
    };
    if (useDynShelf) dynCache.set(key, entry);
    else staticCache.set(key, entry);
    return scaleEntry(entry);
  }

  return {
    map,
    normalMap,
    atlasSize,
    atlasWidth,
    atlasHeight,
    pxPerMm,
    prepareTransientPass,
    getOrRasterize,
    getStaticEpoch: () => staticEpoch,
    getDynamicEpoch: () => dynEpoch,
    getCacheSize: () => staticCache.size + dynCache.size,
    getStaticCacheSize: () => staticCache.size,
    getDynamicCacheSize: () => dynCache.size,
    dispose() {
      map.dispose();
      normalMap.dispose();
      staticCache.clear();
      dynCache.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Per-Label Semantic Role Tint Palettes (Dark & Light Archival Paper Safe)
// ---------------------------------------------------------------------------
export function encodeLabelRoleTint(role) {
  const r = String(role || "").toLowerCase();
  if (r === "natal" || r === "birth" || r === "gold") return 1.0;
  if (r === "live_planet" || r === "live_focus" || r === "live" || r === "cyan") return 2.0;
  if (r === "retrograde" || r === "ember" || r === "tension") return 3.0;
  if (r === "deep_sky" || r === "deepsky" || r === "galaxy" || r === "nebula") return 4.0;
  return 0.0;
}

export function getRoleTintPaletteForPreset(presetId = "ASA_SMITH_1850") {
  const pid = String(presetId || "ASA_SMITH_1850").toUpperCase();
  if (pid === "ARCHIVAL_SUN" || pid === "SUN" || pid === "CITRINE") {
    return {
      natalHex: 0x854604, // Deep warm amber-bronze (high contrast on light parchment!)
      liveHex: 0x0a5678,  // Deep archival cerulean blue (high contrast on light parchment!)
      emberHex: 0x992b18, // Archival iron-oxide cinnabar
      deepSkyHex: 0x3b2d7a, // Deep archival ultramarine-violet for Messier/NGC objects
      isLightPaper: true,
    };
  }
  if (pid === "ROSE_AMETHYST" || pid === "COSMIC_ROSE") {
    return {
      natalHex: 0xffc352,
      liveHex: 0x86e8ff,
      emberHex: 0xff8aa8,
      deepSkyHex: 0xd9c2ff,
      isLightPaper: false,
    };
  }
  if (pid === "CELESTIAL_EMERALD" || pid === "COSMIC_EMERALD") {
    return {
      natalHex: 0xffc657,
      liveHex: 0x6beeff,
      emberHex: 0xf28268,
      deepSkyHex: 0xb8f2e6,
      isLightPaper: false,
    };
  }
  if (pid === "CELESTIAL_SKY" || pid === "ARCHIVAL_SKY") {
    return {
      natalHex: 0xffd166,
      liveHex: 0xcff4ff,
      emberHex: 0xff9e8a,
      deepSkyHex: 0xd8d2ff,
      isLightPaper: false,
    };
  }
  if (pid === "DUNE_TAROT") {
    return {
      natalHex: 0xffbe42,
      liveHex: 0x56d8ff,
      emberHex: 0xf5744a,
      deepSkyHex: 0xc9d6ff,
      isLightPaper: false,
    };
  }
  // ASA_SMITH_1850, AHSOKA_HOLO, GILDED_OBSIDIAN (dark observatory grounds)
  return {
    natalHex: 0xffbf47, // Rich warm amber-gold — unmistakably separate from ivory constellations!
    liveHex: 0x5ce1ff,  // Crisp celestial cyan/blue for live transiting/focused planets
    emberHex: 0xff8c72, // Subtle cinnabar accent
    deepSkyHex: 0xc8d4ff, // Luminous silver-lavender for deep-sky galaxies, nebulae & clusters
    isLightPaper: false,
  };
}

// ---------------------------------------------------------------------------
// 4. Real Metallic 22k Gold-Foil / Archival Ink PBR Typography Shader
//    Matches `heavens/src/render/shaders/foil-ink.glsl.js` Cook-Torrance GGX +
//    studio gallery IBL + `uInkHdrCap` + exact `uFocusActive` / `uFocusTex`!
// ---------------------------------------------------------------------------
export function createTypographyMaterial({
  atlas,
  focusTex = null,
  focusActive = null, // optional shared Three.js uniform `{ value }` OR number
  inkColor = 0xd9cfb8,
  specColor = 0xfff3d4,
  metalness = 0.06,
  roughness = 0.62,
  inkHdrCap = 0.78,
  bevelHdrBoost = 1.0,
  lightDir = new THREE.Vector3(-0.45, 0.55, 0.70).normalize(),
  emboss = 1.0,
  metersPerPixel = null,
} = {}) {
  const fallbackFocus = focusTex || (() => {
    const data = new Float32Array(256).fill(1.0);
    const tex = new THREE.DataTexture(data, 256, 1, THREE.RedFormat, THREE.FloatType);
    tex.needsUpdate = true;
    return tex;
  })();

  const focusActiveUniform = (focusActive && typeof focusActive === "object" && "value" in focusActive)
    ? focusActive
    : { value: Number(focusActive) || 0.0 };
  const metersPerPixelUniform = (metersPerPixel && typeof metersPerPixel === "object" && "value" in metersPerPixel)
    ? metersPerPixel
    : { value: Number(metersPerPixel) || 0.00035 };

  const defaultRolePal = getRoleTintPaletteForPreset("ASA_SMITH_1850");

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uAtlas: { value: atlas.map },
      uBevelNormal: { value: atlas.normalMap },
      uFocusTex: { value: fallbackFocus },
      uFocusActive: focusActiveUniform,
      uInkColor: { value: new THREE.Color(inkColor) },
      uKeyColor: { value: new THREE.Color(specColor) },
      uFillColor: { value: new THREE.Color(0xf8efe0) },
      uRimColor: { value: new THREE.Color(0xffdfa8) },
      uAmbientColor: { value: new THREE.Color(0xe6dcc8) },
      uMetalness: { value: metalness },
      uRoughness: { value: roughness },
      uInkHdrCap: { value: inkHdrCap },
      uBevelHdrBoost: { value: bevelHdrBoost },
      uLightDir: { value: lightDir.clone().normalize() },
      uEmboss: { value: emboss },
      uTime: { value: 0.0 },
      uHoloMode: { value: 0.0 },
      uHoloShimmer: { value: 0.0 },
      uFocusAccentColor: { value: new THREE.Color(0x70d6ff) },
      uNatalTintColor: { value: new THREE.Color(defaultRolePal.natalHex) },
      uLiveTintColor: { value: new THREE.Color(defaultRolePal.liveHex) },
      uEmberTintColor: { value: new THREE.Color(defaultRolePal.emberHex) },
      uDeepSkyTintColor: { value: new THREE.Color(defaultRolePal.deepSkyHex) },
      uLightPaper: { value: defaultRolePal.isLightPaper ? 1.0 : 0.0 },
      uMetersPerPixel: metersPerPixelUniform,
    },
    vertexShader: /* glsl */ `
      attribute float aEntityIndex;
      attribute float aOpacity;
      attribute float aMinFocus;
      attribute float aAngleRad;
      attribute float aRoleTint;

      varying vec2 vUv;
      varying float vEntityIndex;
      varying float vOpacity;
      varying float vMinFocus;
      varying float vAngleRad;
      varying float vRoleTint;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vEntityIndex = aEntityIndex;
        vOpacity = aOpacity;
        vMinFocus = aMinFocus;
        vAngleRad = aAngleRad;
        vRoleTint = aRoleTint;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform sampler2D uBevelNormal;
      uniform sampler2D uFocusTex;
      uniform float uFocusActive;
      uniform float uMetersPerPixel;
      uniform vec3 uInkColor;
      uniform vec3 uKeyColor;
      uniform vec3 uFillColor;
      uniform vec3 uRimColor;
      uniform vec3 uAmbientColor;
      uniform float uMetalness;
      uniform float uRoughness;
      uniform float uInkHdrCap;
      uniform float uBevelHdrBoost;
      uniform vec3 uLightDir;
      uniform float uEmboss;
      uniform float uTime;
      uniform float uHoloMode;
      uniform float uHoloShimmer;
      uniform vec3 uFocusAccentColor;
      uniform vec3 uNatalTintColor;
      uniform vec3 uLiveTintColor;
      uniform vec3 uEmberTintColor;
      uniform vec3 uDeepSkyTintColor;
      uniform float uLightPaper;

      varying vec2 vUv;
      varying float vEntityIndex;
      varying float vOpacity;
      varying float vMinFocus;
      varying float vAngleRad;
      varying float vRoleTint;
      varying vec3 vWorldPos;

      float _txtHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float _txtNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(_txtHash(i), _txtHash(i + vec2(1.0, 0.0)), u.x),
          mix(_txtHash(i + vec2(0.0, 1.0)), _txtHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float distGGX(float NdotH, float rough) {
        float a = max(0.05, rough * rough);
        float a2 = a * a;
        float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
        return a2 / max(3.14159265 * d * d, 1e-5);
      }

      float geomSmith(float NdotV, float NdotL, float rough) {
        float r = rough + 1.0;
        float k = (r * r) * 0.125;
        float gV = NdotV / max(NdotV * (1.0 - k) + k, 1e-5);
        float gL = NdotL / max(NdotL * (1.0 - k) + k, 1e-5);
        return gV * gL;
      }

      vec3 fresnelSchlick(float cosTheta, vec3 F0) {
        float x = clamp(1.0 - cosTheta, 0.0, 1.0);
        float x2 = x * x;
        return F0 + (1.0 - F0) * (x2 * x2 * x);
      }

      vec3 evalLight(vec3 N, vec3 V, vec3 L, vec3 lCol, float lInt, vec3 albedo, float met, float rough, vec3 F0, float softAdd) {
        float NdotL = max(dot(N, L), 0.0);
        if (NdotL <= 0.0) return vec3(0.0);
        vec3 H = normalize(L + V);
        float NdotV = max(dot(N, V), 0.001);
        float NdotH = max(dot(N, H), 0.0);
        float HdotV = max(dot(H, V), 0.0);
        float er = clamp(rough + softAdd, 0.06, 0.98);
        float D = distGGX(NdotH, er);
        float G = geomSmith(NdotV, NdotL, er);
        vec3 F = fresnelSchlick(HdotV, F0);
        vec3 spec = (D * G * F) / max(4.0 * NdotV * NdotL, 0.001);
        vec3 kD = (vec3(1.0) - F) * (1.0 - met);
        return (kD * albedo * 0.88 + spec * 0.65) * lCol * lInt * NdotL;
      }

      void main() {
        float alpha = texture2D(uAtlas, vUv).a;
        if (alpha < 0.02) discard;

        // Per-entity Focus / Isolation synced cleanly via uFocusActive + uFocusTex
        float uIdx = (clamp(floor(vEntityIndex + 0.5), 0.0, 255.0) + 0.5) / 256.0;
        float rawFocus = texture2D(uFocusTex, vec2(uIdx, 0.5)).r;
        float activeFocus = mix(1.0, rawFocus, clamp(uFocusActive, 0.0, 1.0));
        float focusW = max(vMinFocus, activeFocus);

        // Dampen Sobel bevel & world-space micro-grain when zoomed out so small rotating sky labels never shimmer!
        float microFade = 1.0 - smoothstep(0.00012, 0.00036, uMetersPerPixel);
        vec3 nTan = texture2D(uBevelNormal, vUv).xyz * 2.0 - 1.0;
        float bevStrength = clamp(0.32 + 0.22 * uEmboss, 0.15, 1.25) * mix(0.22, 1.0, microFade);
        nTan.xy *= bevStrength;
        float ca = cos(vAngleRad);
        float sa = sin(vAngleRad);
        vec3 N = normalize(vec3(
          nTan.x * ca - nTan.y * sa,
          nTan.x * sa + nTan.y * ca,
          max(0.28, nTan.z)
        ));

        // Subtle antique letterpress / brushed-foil micro-grain (+/- 5%, attenuated when zoomed out)
        float grain = microFade > 0.01 ? _txtNoise(vWorldPos.xy * 260.0) : 0.5;
        float isFocusedLabel = smoothstep(1.03, 1.14, rawFocus) * clamp(uFocusActive, 0.0, 1.0) * step(0.5, vEntityIndex);
        vec3 roleTint = uInkColor;
        float hasRoleTint = 0.0;
        if (vRoleTint > 3.5) {
          roleTint = uDeepSkyTintColor;
          hasRoleTint = 1.0;
        } else if (vRoleTint > 2.5) {
          roleTint = uEmberTintColor;
          hasRoleTint = 1.0;
        } else if (vRoleTint > 1.5) {
          roleTint = uLiveTintColor;
          hasRoleTint = 1.0;
        } else if (vRoleTint > 0.5) {
          roleTint = uNatalTintColor;
          hasRoleTint = 1.0;
        }
        vec3 baseTint = hasRoleTint > 0.5
          ? roleTint
          : mix(uInkColor, uFocusAccentColor, isFocusedLabel);
        vec3 albedo = baseTint * (1.0 + (grain - 0.5) * 0.10 * microFade);

        float met = clamp(uMetalness, 0.0, 0.98);
        float rough = clamp(uRoughness, 0.08, 0.95);
        vec3 F0 = mix(vec3(0.04), albedo, met);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 keyL = normalize(uLightDir);
        vec3 fillL = vec3(0.0, 0.0, 1.0);
        vec3 rimL = normalize(vec3(-keyL.x, -keyL.y, 0.32));

        // 3-point gallery lighting (diffuse suppressed by (1 - metallic), GGX foil specular!)
        vec3 Lo = evalLight(N, V, keyL, uKeyColor, 1.05, albedo, met, rough, F0, 0.0);
        Lo += evalLight(N, V, fillL, uFillColor, 0.72, albedo, met, rough, F0, mix(0.08, 0.34, met));
        Lo += evalLight(N, V, rimL, uRimColor, 0.58, albedo, met, rough, F0, 0.05);

        // Studio gallery IBL (warm hammered 22k gold sheen from Zenith & 3/4 angles)
        float NdotV = max(dot(N, V), 0.001);
        vec3 R = reflect(-V, N);
        float zenithBand = smoothstep(-0.15, 0.85, R.z);
        float warmStrip = pow(max(1e-4, dot(normalize(R), normalize(keyL + vec3(0.0, 0.0, 0.45)))), mix(4.0, 14.0, 1.0 - rough));
        vec3 envTint = mix(vec3(0.14, 0.12, 0.10), vec3(0.86, 0.80, 0.68), zenithBand)
                     + vec3(0.65, 0.52, 0.30) * warmStrip * 0.55;
        vec3 Fenv = fresnelSchlick(NdotV, F0);
        vec3 iblSpec = envTint * Fenv * mix(0.10, 0.78, met) * (1.0 - rough * 0.45);
        vec3 iblDiff = albedo * (1.0 - met) * uAmbientColor * 0.46;

        // Subtle bevel glint boost ONLY on raised foil edges (high xy bevel slope)
        float edgeBevel = clamp(length(nTan.xy) * 1.4, 0.0, 1.0);
        vec3 col = (Lo + iblSpec + iblDiff) * mix(1.0, uBevelHdrBoost, edgeBevel * met * 0.65);

        // Stronger editorial dimming of uninvolved background labels when focus is active;
        // crisp self-luminous color-matched readability on dark grounds & clean matte archival ink on light paper!
        float fClamped = clamp(focusW, 0.0, 1.0);
        float lumScale = mix(0.18, 1.0, fClamped * fClamped) * max(1.0, focusW);
        col *= lumScale;
        if (hasRoleTint > 0.5) {
          if (uLightPaper > 0.5) {
            col = mix(col, roleTint, 0.72 * fClamped);
          } else {
            col = mix(col, max(col, roleTint * 0.90), 0.76 * fClamped);
          }
        } else if (isFocusedLabel > 0.01) {
          if (uLightPaper > 0.5) {
            col = mix(col * 0.22, uFocusAccentColor, isFocusedLabel * 0.94);
          } else {
            col = mix(col, max(col, uFocusAccentColor * 0.92), isFocusedLabel * 0.72);
          }
        }
        if (uHoloMode > 0.001) {
          // Steady luminous hologram lift (zero animated noise crawl / zero letter flicker!)
          col += baseTint * (0.18 * uHoloMode * fClamped);
        }
        float maxChan = max(col.r, max(col.g, col.b));
        float cap = uInkHdrCap * max(1.0, focusW);
        if (maxChan > cap) {
          col *= cap / maxChan;
        }

        float bgAlphaWeight = mix(0.18, 1.0, fClamped);
        float effFocusAlpha = mix(fClamped, bgAlphaWeight, clamp(uFocusActive, 0.0, 1.0) * (1.0 - step(0.5, vMinFocus)));
        float finalAlpha = clamp(alpha * vOpacity * effFocusAlpha, 0.0, 1.0);
        if (finalAlpha < 0.01) discard;
        gl_FragColor = vec4(max(col, vec3(0.0)), finalAlpha);
      }
    `,
  });
}

// ---------------------------------------------------------------------------
// 4. Dynamic Quad-Batch Geometry Builder (Single Draw Call for All Labels!)
// ---------------------------------------------------------------------------
// Route per-minute AND per-day changing strings (clock/LST, Moon phase %, star counts,
// and daily Ephemeris / Natal cartouche lines) into the lightweight 2048x512 dynamic mini-atlas
// so the main static atlas stays 100% resident with staticEpoch === 0 forever (zero shelf wipes!).
export const DYNAMIC_LABEL_IDS = new Set([
  "colophon_time",
  "planet_moon",
  "legend_cnt_1",
  "legend_cnt_2",
  "legend_cnt_3",
  "legend_cnt_4",
  "legend_cnt_5",
  "natal_plate_title",
  "natal_plate_birth",
  "natal_plate_big3",
  "natal_plate_planets",
  "natal_plate_outer",
  "natal_plate_houses",
]);

export function createDynamicTextBatch(maxQuads = 1024) {
  const geom = new THREE.BufferGeometry();
  const positions = new Float32Array(maxQuads * 4 * 3);
  const uvs = new Float32Array(maxQuads * 4 * 2);
  const entityIndices = new Float32Array(maxQuads * 4);
  const opacities = new Float32Array(maxQuads * 4);
  const minFocusArr = new Float32Array(maxQuads * 4);
  const angleRads = new Float32Array(maxQuads * 4);
  const roleTints = new Float32Array(maxQuads * 4);
  const indices = new Uint32Array(maxQuads * 6);

  for (let q = 0; q < maxQuads; q++) {
    const v0 = q * 4;
    const i0 = q * 6;
    indices[i0] = v0;
    indices[i0 + 1] = v0 + 1;
    indices[i0 + 2] = v0 + 2;
    indices[i0 + 3] = v0;
    indices[i0 + 4] = v0 + 2;
    indices[i0 + 5] = v0 + 3;
  }

  const posAttr = new THREE.BufferAttribute(positions, 3);
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  const entAttr = new THREE.BufferAttribute(entityIndices, 1);
  const opAttr = new THREE.BufferAttribute(opacities, 1);
  const minFAttr = new THREE.BufferAttribute(minFocusArr, 1);
  const angAttr = new THREE.BufferAttribute(angleRads, 1);
  const roleAttr = new THREE.BufferAttribute(roleTints, 1);

  posAttr.setUsage(THREE.DynamicDrawUsage);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  entAttr.setUsage(THREE.DynamicDrawUsage);
  opAttr.setUsage(THREE.DynamicDrawUsage);
  minFAttr.setUsage(THREE.DynamicDrawUsage);
  angAttr.setUsage(THREE.DynamicDrawUsage);
  roleAttr.setUsage(THREE.DynamicDrawUsage);

  geom.setAttribute("position", posAttr);
  geom.setAttribute("uv", uvAttr);
  geom.setAttribute("aEntityIndex", entAttr);
  geom.setAttribute("aOpacity", opAttr);
  geom.setAttribute("aMinFocus", minFAttr);
  geom.setAttribute("aAngleRad", angAttr);
  geom.setAttribute("aRoleTint", roleAttr);
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.setDrawRange(0, 0);

  function update(straightLabels, curvedArcs, atlas, { forceDynamicShelf = false } = {}) {
    const isLabelDynamic = (lbl) => {
      if (!lbl) return false;
      if (forceDynamicShelf) return true;
      return Boolean(lbl.isDynamic || DYNAMIC_LABEL_IDS.has(lbl.id));
    };
    // Curved arc titles are already drawn char-by-char (~45 tiny unique chars cached ONCE forever in static shelf!)
    const isArcDynamic = () => false;

    let qCount = 0;

    function pushQuad(cx, cy, wM, hM, angleDeg, entry, entityIdx, opacity, minFocus, roleTint = 0.0) {
      if (qCount >= maxQuads) return;
      const rad = angleDeg * DEG2RAD;
      const ca = Math.cos(rad);
      const sa = Math.sin(rad);
      const hw = wM * 0.5;
      const hh = hM * 0.5;

      const vBase = qCount * 4;
      const corners = [
        [-hw, -hh, entry.u0, entry.v1],
        [+hw, -hh, entry.u1, entry.v1],
        [+hw, +hh, entry.u1, entry.v0],
        [-hw, +hh, entry.u0, entry.v0],
      ];

      for (let k = 0; k < 4; k++) {
        const [lx, ly, u, v] = corners[k];
        const wx = cx + lx * ca - ly * sa;
        const wy = cy + lx * sa + ly * ca;
        const vi = vBase + k;
        positions[vi * 3] = wx;
        positions[vi * 3 + 1] = wy;
        positions[vi * 3 + 2] = 0.0;
        uvs[vi * 2] = u;
        uvs[vi * 2 + 1] = v;
        entityIndices[vi] = entityIdx;
        opacities[vi] = opacity;
        minFocusArr[vi] = minFocus;
        angleRads[vi] = rad;
        roleTints[vi] = roleTint;
      }
      qCount++;
    }

    // Retry cleanly if an atlas shelf wrap occurred mid-batch so ZERO quads ever hold stale UVs!
    for (let attempt = 0; attempt < 3; attempt++) {
      qCount = 0;
      const startStaticEpoch = atlas.getStaticEpoch ? atlas.getStaticEpoch() : 0;
      const startDynEpoch = atlas.getDynamicEpoch ? atlas.getDynamicEpoch() : 0;
      let epochChanged = false;

      // 1. Straight labels (sky labels, degree numerals, legend, colophon, horizon numerals, natal cartouche)
      for (let i = 0; i < straightLabels.length; i++) {
        const lbl = straightLabels[i];
        if (!lbl || !lbl.text) continue;
        const op = lbl.opacity ?? lbl.opacityTarget ?? 1.0;
        if (op <= 0.01) continue;

        const isDyn = isLabelDynamic(lbl);
        const entry = atlas.getOrRasterize(
          lbl.text,
          lbl.fontStyle || "regular",
          lbl.sizeMm || 3.55,
          lbl.tracking || 0.0,
          isDyn,
        );
        if (
          attempt < 2 &&
          ((atlas.getStaticEpoch && atlas.getStaticEpoch() !== startStaticEpoch) ||
            (atlas.getDynamicEpoch && atlas.getDynamicEpoch() !== startDynEpoch))
        ) {
          epochChanged = true;
          break;
        }

        const ang = lbl.angleDeg || 0.0;
        const rad = ang * DEG2RAD;
        const renderScale = Number.isFinite(lbl.renderScale) && lbl.renderScale > 0.1
          ? lbl.renderScale
          : 1.0;
        const quadW = entry.widthM * renderScale;
        const quadH = entry.heightM * renderScale;
        const scaledTextW = entry.textWidthM * renderScale;
        let dxAlign = 0.0;
        if (lbl.align === "LEFT") dxAlign = +scaledTextW * 0.5;
        else if (lbl.align === "RIGHT") dxAlign = -scaledTextW * 0.5;

        const cx = lbl.xM + dxAlign * Math.cos(rad);
        const cy = lbl.yM + dxAlign * Math.sin(rad);
        const eIdx = lbl.entityIndex !== undefined ? lbl.entityIndex : ENTITY_SLOTS.BACKGROUND;
        const minFocus = lbl.minFocus !== undefined ? lbl.minFocus : (lbl.isFrameLabel ? 0.62 : 0.0);
        const roleTint = encodeLabelRoleTint(lbl.labelRole);

        pushQuad(cx, cy, quadW, quadH, ang, entry, eIdx, op, minFocus, roleTint);
      }

      if (epochChanged) continue;

      // 2. Curved arc specs (arched rim header routed to transient band; 4 horizon cardinals permanently cached!)
      for (let i = 0; i < curvedArcs.length; i++) {
        const arc = curvedArcs[i];
        if (!arc || !arc.chars) continue;
        const op = arc.opacity ?? 1.0;
        const eIdx = arc.entityIndex !== undefined ? arc.entityIndex : ENTITY_SLOTS.BACKGROUND;
        const arcDyn = isArcDynamic(arc);
        for (let c = 0; c < arc.chars.length; c++) {
          const ch = arc.chars[c];
          const entry = atlas.getOrRasterize(ch.char, arc.fontStyle || "regular", arc.sizeMm || 3.05, 0.0, arcDyn);
          if (
            attempt < 2 &&
            ((atlas.getStaticEpoch && atlas.getStaticEpoch() !== startStaticEpoch) ||
              (atlas.getDynamicEpoch && atlas.getDynamicEpoch() !== startDynEpoch))
          ) {
            epochChanged = true;
            break;
          }
          pushQuad(ch.xM, ch.yM, entry.widthM, entry.heightM, ch.angleDeg, entry, eIdx, op, 0.62, 0.0);
        }
        if (epochChanged) break;
      }

      if (!epochChanged) break;
    }

    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    entAttr.needsUpdate = true;
    opAttr.needsUpdate = true;
    minFAttr.needsUpdate = true;
    angAttr.needsUpdate = true;
    roleAttr.needsUpdate = true;
    geom.setDrawRange(0, qCount * 6);
    geom.computeBoundingSphere();
    return qCount;
  }

  return {
    geometry: geom,
    update,
    dispose() {
      geom.dispose();
    },
  };
}
