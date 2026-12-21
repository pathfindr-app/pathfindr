/**
 * Map of the Heavens — Exterior Brass Instrument Collar & In-Circle Mechanical Portals
 * ====================================================================================
 * Museum-grade 19th-century copperplate brass astrolabe SVGs for the Guided Walkthrough:
 *   1. `renderExteriorInstrumentCollar(ctx)` — 1:1 pixel-locked exterior brass bezel
 *      wrapping the fixed circular sky disc (`COLLAR_VIEWBOX_SIZE = 600`,
 *      `COLLAR_DISC_R = 228`, exterior collar band `r = 228..296`).
 *      Supports all 7 telemetry modes:
 *        - `dual_layer`
 *        - `degree_tracker`
 *        - `houses_dial`
 *        - `aspect_vernier`
 *        - `pace_compare`
 *        - `precession_dial`
 *        - `element_triad`
 *   2. `renderInCircleMechanicalPortal(kind, ctx)` — Unified in-circle mechanical
 *      orreries (`viewBox="0 0 400 400"`, `class="guided-orrery-svg"`):
 *        - `planetary_pace` (Solar System & Lunar Pace Orrery)
 *        - `aspect_hinge`   (Zoomed Geocentric Aspect & Conjunction Mechanics)
 *        - `retrograde`     (delegated to `renderInCircleRetrogradeOrrery`)
 *
 * Angle Convention (Clock Azimuth):
 *   - `0°`   = 12 o'clock (top / North)
 *   - `90°`  = 3 o'clock  (right / West on sky chart)
 *   - `180°` = 6 o'clock  (bottom / South)
 *   - `270°` = 9 o'clock  (left / East Horizon / Ascendant)
 *   Conversion to SVG `(x, y)`: `rad = (deg - 90) * Math.PI / 180`.
 *
 * Curved Rim Readability Guarantee:
 *   - Upper hemisphere (`deg <= 90°` or `deg >= 270°`): clockwise path (`sweep = 1`),
 *     reads upright left-to-right facing the core.
 *   - Lower hemisphere (`90° < deg < 270°`): automatically reversed counter-clockwise
 *     path (`sweep = 0`) with radial baseline compensation so bottom-arc text ALWAYS
 *     reads upright left-to-right on the exact same concentric brass track — ZERO
 *     upside-down typography!
 */

import { renderInCircleRetrogradeOrrery } from "./guided-tour-board.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  PLANET_GLYPHS,
  getCanonicalPlanetColor,
  renderPlanetMedallionSvg,
} from "../data/celestial-tokens.js";

export const COLLAR_VIEWBOX_SIZE = 600;
export const COLLAR_DISC_R = 256;
// Forbidden 6-o'clock bottom rim zone so NO collar text ever collides with `#guided-whisper-cue`
export const COLLAR_BOTTOM_SAFE_ZONE_DEG = Object.freeze({ min: 140, max: 220 });
export const PINNED_CALLOUT_MIN_CLEARANCE_PX = 18;

const CX = COLLAR_VIEWBOX_SIZE * 0.5; // 300
const CY = COLLAR_VIEWBOX_SIZE * 0.5; // 300
const R_BAND_IN = COLLAR_DISC_R + 2;   // 258
const R_BAND_OUT = COLLAR_DISC_R + 10; // 266
const R_LABEL = COLLAR_DISC_R + 22;    // 278
const R_LABEL_OUTER = COLLAR_DISC_R + 33; // 289
const FONT_SERIF = "'EB Garamond', Georgia, serif";

export function isAngleInBottomWhisperZone(deg) {
  const d = normDeg(deg);
  return d >= COLLAR_BOTTOM_SAFE_ZONE_DEG.min && d <= COLLAR_BOTTOM_SAFE_ZONE_DEG.max;
}

/**
 * Deflect any collar rim label center angle cleanly outside the 6-o'clock whisper safe zone
 * `[140°, 220°]` so exterior collar labels NEVER collide with `"Tap outside the circle for full starfield"`.
 */
export function avoidBottomWhisperZone(deg, preferredSide = 1) {
  const d = normDeg(deg);
  if (!isAngleInBottomWhisperZone(d)) return d;
  if (d < 180) return 118;
  if (d > 180) return 242;
  return preferredSide >= 0 ? 118 : 242;
}

let _collarUid = 0;
function uid(prefix) {
  _collarUid += 1;
  return `gic-${prefix}-${_collarUid}`;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clamp(v, lo, hi) {
  const n = toFiniteNumberOrNull(v);
  if (n === null) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function num(v, fallback = 0) {
  const n = toFiniteNumberOrNull(v);
  return n !== null ? n : fallback;
}

function fmt(n) {
  const v = toFiniteNumberOrNull(n);
  return (v !== null ? v : 0).toFixed(2);
}

function normDeg(d) {
  const n = num(d, 0);
  return ((n % 360) + 360) % 360;
}

function shortestAngDiff(aDeg, bDeg) {
  let d = ((normDeg(bDeg) - normDeg(aDeg)) % 360 + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}

function polar(cx, cy, r, deg) {
  const rad = ((num(deg, 0) - 90) * Math.PI) / 180;
  return {
    x: cx + Math.cos(rad) * r,
    y: cy + Math.sin(rad) * r,
  };
}

function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function describeArc(cx, cy, r, startDeg, endDeg, sweepFlag = 1) {
  const span = sweepFlag === 1
    ? normDeg(endDeg - startDeg)
    : normDeg(startDeg - endDeg);
  const clampedSpan = clamp(span, 0.01, 359.5);
  const effEnd = sweepFlag === 1 ? startDeg + clampedSpan : startDeg - clampedSpan;
  const p0 = polar(cx, cy, r, startDeg);
  const p1 = polar(cx, cy, r, effEnd);
  const largeArc = clampedSpan > 180 ? 1 : 0;
  return `M ${fmt(p0.x)} ${fmt(p0.y)} A ${fmt(r)} ${fmt(r)} 0 ${largeArc} ${sweepFlag} ${fmt(p1.x)} ${fmt(p1.y)}`;
}

function describeAnnularSector(cx, cy, rInner, rOuter, startDeg, spanDeg) {
  const span = clamp(Math.abs(num(spanDeg, 0)), 0.1, 359.5);
  const dir = num(spanDeg, 0) >= 0 ? 1 : 0;
  const endDeg = dir === 1 ? startDeg + span : startDeg - span;
  const o0 = polar(cx, cy, rOuter, startDeg);
  const o1 = polar(cx, cy, rOuter, endDeg);
  const i1 = polar(cx, cy, rInner, endDeg);
  const i0 = polar(cx, cy, rInner, startDeg);
  const largeArc = span > 180 ? 1 : 0;
  return [
    `M ${fmt(o0.x)} ${fmt(o0.y)}`,
    `A ${fmt(rOuter)} ${fmt(rOuter)} 0 ${largeArc} ${dir} ${fmt(o1.x)} ${fmt(o1.y)}`,
    `L ${fmt(i1.x)} ${fmt(i1.y)}`,
    `A ${fmt(rInner)} ${fmt(rInner)} 0 ${largeArc} ${dir === 1 ? 0 : 1} ${fmt(i0.x)} ${fmt(i0.y)}`,
    "Z",
  ].join(" ");
}

// ---------------------------------------------------------------------------
// Theme-Aware Museum Copperplate Palette
// ---------------------------------------------------------------------------
export function getCollarPalette(presetId = "ASA_SMITH_1850") {
  const up = String(presetId || "ASA_SMITH_1850").toUpperCase();
  if (up === "AHSOKA_HOLO" || up === "INDIGO") {
    return {
      presetId: "AHSOKA_HOLO",
      goldBright: "#f6d479",
      brass: "#dfc274",
      goldMuted: "#8ca8be",
      ivory: "#e4f6ff",
      cyan: "#7ceeff",
      cyanSoft: "#4fd8f2",
      cinnabar: "#ff7c66",
      ember: "#f09a5e",
      halo: "#040b11",
      plateInner: "#0c1b29",
      plateMid: "#07131d",
      plateOuter: "#040b11",
      collarShade: "#040b11",
    };
  }
  if (up === "GILDED_OBSIDIAN" || up === "GILDED") {
    return {
      presetId: "GILDED_OBSIDIAN",
      goldBright: "#ffe28c",
      brass: "#edc96d",
      goldMuted: "#b99c55",
      ivory: "#f9efd4",
      cyan: "#7ceeff",
      cyanSoft: "#63daf0",
      cinnabar: "#ff7c66",
      ember: "#f5a462",
      halo: "#0a0908",
      plateInner: "#1a1510",
      plateMid: "#110e0b",
      plateOuter: "#080706",
      collarShade: "#0a0908",
    };
  }
  if (up === "ROSE_AMETHYST" || up === "ROSE" || up === "PINK") {
    return {
      presetId: "ROSE_AMETHYST",
      goldBright: "#ffffff",
      brass: "#f8e2f0",
      goldMuted: "#cfa6c2",
      ivory: "#fff8fc",
      cyan: "#f7bae2",
      cyanSoft: "#e69dce",
      cinnabar: "#ff8aa8",
      ember: "#f4a2c6",
      halo: "#1a0f1a",
      plateInner: "#3b2038",
      plateMid: "#281527",
      plateOuter: "#190e19",
      collarShade: "#1a0f1a",
    };
  }
  if (up === "DUNE_TAROT" || up === "DUNE" || up === "ARRAKIS") {
    return {
      presetId: "DUNE_TAROT",
      goldBright: "#fad689",
      brass: "#e8b054",
      goldMuted: "#be945c",
      ivory: "#f7e6c8",
      cyan: "#49c6ff",
      cyanSoft: "#3aaee8",
      cinnabar: "#f06d44",
      ember: "#eb9a4c",
      halo: "#120b06",
      plateInner: "#2d1c0f",
      plateMid: "#1d120a",
      plateOuter: "#120b06",
      collarShade: "#120b06",
    };
  }
  if (up === "CELESTIAL_EMERALD" || up === "EMERALD") {
    return {
      presetId: "CELESTIAL_EMERALD",
      goldBright: "#f7e8be",
      brass: "#e0c78c",
      goldMuted: "#9eb8aa",
      ivory: "#f4ebd2",
      cyan: "#7ef0c8",
      cyanSoft: "#5edcb0",
      cinnabar: "#f07d65",
      ember: "#e6aa64",
      halo: "#050e0b",
      plateInner: "#123026",
      plateMid: "#0a1e18",
      plateOuter: "#050e0b",
      collarShade: "#050e0b",
    };
  }
  if (up === "CELESTIAL_SKY" || up === "SKY" || up === "BLUE" || up === "ARCHIVAL_SKY") {
    return {
      presetId: "CELESTIAL_SKY",
      goldBright: "#ffffff",
      brass: "#e6f4ff",
      goldMuted: "#c2ddf0",
      ivory: "#f8fcff",
      cyan: "#fff2b8",
      cyanSoft: "#f2df94",
      cinnabar: "#ff9c8a",
      ember: "#f7c27c",
      halo: "#1a3042",
      plateInner: "#3c698a",
      plateMid: "#294b66",
      plateOuter: "#1a3042",
      collarShade: "#1a3042",
    };
  }
  if (up === "ARCHIVAL_SUN" || up === "SUN" || up === "YELLOW" || up === "SOLAR" || up === "CITRINE") {
    return {
      presetId: "ARCHIVAL_SUN",
      goldBright: "#1f170c",
      brass: "#3d2e17",
      goldMuted: "#614e2e",
      ivory: "#292012",
      cyan: "#165d7a",
      cyanSoft: "#287694",
      cinnabar: "#a6321e",
      ember: "#9e5a1c",
      halo: "#dfd092",
      plateInner: "#efe2ab",
      plateMid: "#e3d392",
      plateOuter: "#d2be76",
      collarShade: "#d9c884",
    };
  }
  // Default: ASA_SMITH_1850 (Archival Rag / 19th-Century Copperplate Brass)
  return {
    presetId: "ASA_SMITH_1850",
    goldBright: "#f6d479",
    brass: "#e8c468",
    goldMuted: "#bda56e",
    ivory: "#f4e6c4",
    cyan: "#7ceeff",
    cyanSoft: "#62d8ee",
    cinnabar: "#ff7c66",
    ember: "#f09a5e",
    halo: "#0e0e0d",
    plateInner: "#1b1814",
    plateMid: "#12100e",
    plateOuter: "#0b0a09",
    collarShade: "#0e0e0d",
  };
}

// ---------------------------------------------------------------------------
// Inward / Core-Facing Curved Rim Typography Helper (Zero Upside-Down Text)
// ---------------------------------------------------------------------------
/**
 * Builds a `<path>` definition and core-facing `<text><textPath>` element
 * centered at `centerDeg` (0° = 12 o'clock, clockwise) at visual track radius `r`.
 *
 * Automatically flips path direction on the lower hemisphere (`90° < deg < 270°`)
 * to counter-clockwise (`sweep = 0`) and compensates baseline radius so top and
 * bottom labels sit on the exact same concentric brass track and ALWAYS read
 * upright left-to-right!
 */
export function addCurvedRimLabel(id, r, centerDeg, text, opts = {}) {
  const pathId = id || uid("arc");
  const cx = num(opts.cx, CX);
  const cy = num(opts.cy, CY);
  const deg = normDeg(centerDeg);
  const isBottom = deg > 90 && deg < 270;

  const fontSize = clamp(num(opts.fontSize, 12.2), 8, 22);
  const letterSpacing = num(opts.letterSpacing, 1.0);
  const fill = opts.fill || "#f6d479";
  const haloColor = opts.haloColor || "#0e0e0d";
  const haloWidth = num(opts.haloWidth, 4.2);
  const fontWeight = opts.fontWeight || "600";
  const fontStyle = opts.fontStyle || "normal";
  const opacity = clamp(num(opts.opacity, 1), 0, 1);

  const labelStr = String(text ?? "");
  // Generous runway padding (+36°) so curved `<textPath>` glyphs never clip their leading serif ("E" in "EARTH TRIAD")!
  const estPx = Math.max(24, labelStr.length * (fontSize * 0.68 + Math.max(0, letterSpacing)));
  const minSpanDeg = ((estPx / Math.max(60, r)) * 180) / Math.PI + 36;
  const reqSpanDeg = num(opts.spanDeg, 0);
  const halfSpan = clamp(Math.max(minSpanDeg, reqSpanDeg) * 0.5, 20, 108);

  // Visually center cap-height on track radius `r` across both top (CW) and bottom (CCW) arcs
  const rPath = isBottom ? r + fontSize * 0.34 : r - fontSize * 0.30;
  const startDeg = isBottom ? deg + halfSpan : deg - halfSpan;
  const endDeg = isBottom ? deg - halfSpan : deg + halfSpan;
  const sweepFlag = isBottom ? 0 : 1;

  const d = describeArc(cx, cy, rPath, startDeg, endDeg, sweepFlag);
  const defPath = `<path id="${esc(pathId)}" d="${d}" fill="none"/>`;

  const haloAttr = haloWidth > 0
    ? ` paint-order="stroke" stroke="${esc(haloColor)}" stroke-width="${fmt(haloWidth)}" stroke-linejoin="round"`
    : "";
  const styleAttr = fontStyle !== "normal" ? ` font-style="${esc(fontStyle)}"` : "";
  const opAttr = opacity < 0.999 ? ` opacity="${fmt(opacity)}"` : "";

  const textEl = `<text font-family="${FONT_SERIF}" font-size="${fmt(fontSize)}" font-weight="${esc(fontWeight)}"${styleAttr} letter-spacing="${fmt(letterSpacing)}" fill="${esc(fill)}"${haloAttr}${opAttr}><textPath href="#${esc(pathId)}" startOffset="50%" text-anchor="middle">${esc(labelStr)}</textPath></text>`;

  return {
    pathId,
    isBottom,
    defPath,
    textEl,
  };
}

// ---------------------------------------------------------------------------
// Shared Engraved Brass Astrolabe Bezel & Vector Pointers
// ---------------------------------------------------------------------------
function renderInwardNeedle(deg, { rTip = COLLAR_DISC_R + 1, rBase = COLLAR_DISC_R + 14, halfWidth = 4.2, fill = "#7ceeff", stroke = "#0e0e0d", glow = true } = {}) {
  const tip = polar(CX, CY, rTip, deg);
  const left = polar(CX, CY, rBase, deg - (halfWidth / rBase) * (180 / Math.PI));
  const right = polar(CX, CY, rBase, deg + (halfWidth / rBase) * (180 / Math.PI));
  const tail = polar(CX, CY, rBase + 1.5, deg);
  const glowEl = glow
    ? `<circle cx="${fmt(tip.x)}" cy="${fmt(tip.y)}" r="7.5" fill="${esc(fill)}" opacity="0.22"/>`
    : "";
  return `
    ${glowEl}
    <line x1="${fmt(tip.x)}" y1="${fmt(tip.y)}" x2="${fmt(tail.x)}" y2="${fmt(tail.y)}" stroke="${esc(fill)}" stroke-width="1.25" opacity="0.9"/>
    <polygon points="${fmt(tip.x)},${fmt(tip.y)} ${fmt(left.x)},${fmt(left.y)} ${fmt(right.x)},${fmt(right.y)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="0.95" stroke-linejoin="round"/>
  `;
}

function renderDiamondFinial(deg, r, { size = 3.6, fill = "#f6d479", stroke = "#0e0e0d" } = {}) {
  const c = polar(CX, CY, r, deg);
  const rot = normDeg(deg);
  return `<polygon points="${fmt(c.x)},${fmt(c.y - size)} ${fmt(c.x + size * 0.78)},${fmt(c.y)} ${fmt(c.x)},${fmt(c.y + size)} ${fmt(c.x - size * 0.78)},${fmt(c.y)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="0.7" transform="rotate(${fmt(rot)} ${fmt(c.x)} ${fmt(c.y)})"/>`;
}

function renderTangentArrowhead(deg, r, { clockwise = true, size = 5.4, fill = "#7ceeff", stroke = "#0e0e0d" } = {}) {
  const c = polar(CX, CY, r, deg);
  // Tangent angle at `deg`: +90° for clockwise, -90° for counter-clockwise
  const rot = normDeg(deg + (clockwise ? 90 : -90));
  return `<polygon points="${fmt(c.x)},${fmt(c.y - size)} ${fmt(c.x + size * 0.76)},${fmt(c.y + size * 0.65)} ${fmt(c.x)},${fmt(c.y + size * 0.22)} ${fmt(c.x - size * 0.76)},${fmt(c.y + size * 0.65)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="0.7" stroke-linejoin="round" transform="rotate(${fmt(rot)} ${fmt(c.x)} ${fmt(c.y)})"/>`;
}

function renderBaseBrassBezel(pal) {
  // Whisper-subtle hairline resting directly on the existing brass astrolabe rim —
  // ZERO bulky dark shade ring, ZERO extra black border, ZERO permanent tick clutter!
  return `
    <circle cx="${CX}" cy="${CY}" r="${COLLAR_DISC_R + 0.6}" fill="none" stroke="${pal.brass}" stroke-width="0.85" opacity="0.34"/>
  `;
}

// ---------------------------------------------------------------------------
// Mode Builders (All 7 Exterior Collar Modes — Whisper-Subtle Dynamic Rim Markings)
// ---------------------------------------------------------------------------
function buildDualLayerMode(ctx, pal, defs, texts) {
  const activeLayer = String(ctx.activeLayer || "both").toLowerCase();
  // Pure unobstructed sky intro (Lesson I Step 1 Beat 0): keep exterior rim completely clean!
  if (activeLayer === "none" || activeLayer === "intro") {
    return "";
  }
  const isBirth = activeLayer === "birth" || activeLayer === "natal" || activeLayer === "both";
  const isLive = activeLayer === "live" || activeLayer === "tonight" || activeLayer === "both";
  const isTransit = activeLayer === "transit" || ctx.orbDeg != null || Boolean(ctx.transitBadge);

  const birthOp = activeLayer === "live" || activeLayer === "tonight" ? 0.34 : 0.96;
  const liveOp = activeLayer === "birth" || activeLayer === "natal" ? 0.0 : 0.96;

  let geom = "";

  const bothVisible = liveOp > 0.05;
  const birthTitle = ctx.birthLabel || "◆ GOLD · YOUR BIRTH SKY (FROZEN)";

  if (!bothVisible) {
    // Birth-only layer: regal centered 12-o'clock brass arc (deflect to 312° when 12-sign wheel is active so PIS/ARI stay clear!)
    const soloDeg = ctx.showZodiacWheelDivisions ? 312 : 0;
    const soloStart = normDeg(soloDeg - 34);
    const soloEnd = normDeg(soloDeg + 34);
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, soloStart, soloEnd, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="${isBirth ? "1.15" : "0.65"}" opacity="${fmt(birthOp * 0.82)}"/>`;
    geom += renderDiamondFinial(soloStart, R_BAND_IN + 3, { size: 2.6, fill: pal.goldBright, stroke: pal.halo });
    geom += renderDiamondFinial(soloEnd, R_BAND_IN + 3, { size: 2.6, fill: pal.goldBright, stroke: pal.halo });
    const lblTop = addCurvedRimLabel(uid("dl-top"), R_LABEL, soloDeg, birthTitle, {
      fontSize: 11.2,
      letterSpacing: 1.1,
      fill: pal.goldBright,
      haloColor: pal.halo,
      opacity: birthOp,
    });
    defs.push(lblTop.defPath);
    texts.push(lblTop.textEl);
  } else {
    // Dual-layer twin upper shoulders (10:30 Gold Birth & 1:30 Cyan Live Sky):
    // Keeps 6 o'clock 100% clear above `#guided-whisper-cue` ("Tap outside the circle for full starfield")!
    const birthDeg = 312;
    const liveDeg = 48;

    // Upper-left shoulder: Birth Sky (warm burnished gold)
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 284, 340, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="${isBirth ? "1.15" : "0.65"}" opacity="${fmt(birthOp * 0.82)}"/>`;
    geom += renderDiamondFinial(284, R_BAND_IN + 3, { size: 2.5, fill: pal.goldBright, stroke: pal.halo });
    geom += renderDiamondFinial(340, R_BAND_IN + 3, { size: 2.5, fill: pal.goldBright, stroke: pal.halo });
    const lblBirth = addCurvedRimLabel(uid("dl-top"), R_LABEL, birthDeg, birthTitle, {
      fontSize: 10.6,
      letterSpacing: 0.95,
      fill: pal.goldBright,
      haloColor: pal.halo,
      opacity: birthOp,
    });
    defs.push(lblBirth.defPath);
    texts.push(lblBirth.textEl);

    // Upper-right shoulder: Live Sky (`◎ LIVE SKY · DEC 18` / `◎ BLUE RINGS · LIVE PLANETS TONIGHT`)
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 20, 76, 1)}" fill="none" stroke="${pal.cyan}" stroke-width="${isLive ? "1.2" : "0.65"}" opacity="${fmt(liveOp * 0.86)}"/>`;
    const pLeftRing = polar(CX, CY, R_BAND_IN + 3, 20);
    const pRightRing = polar(CX, CY, R_BAND_IN + 3, 76);
    geom += `<circle cx="${fmt(pLeftRing.x)}" cy="${fmt(pLeftRing.y)}" r="2.6" fill="${pal.halo}" stroke="${pal.cyan}" stroke-width="1.1" opacity="${fmt(liveOp)}"/>`;
    geom += `<circle cx="${fmt(pRightRing.x)}" cy="${fmt(pRightRing.y)}" r="2.6" fill="${pal.halo}" stroke="${pal.cyan}" stroke-width="1.1" opacity="${fmt(liveOp)}"/>`;
    const liveTitle = ctx.liveLabel || "◎ BLUE RINGS · LIVE PLANETS TONIGHT";
    const lblLive = addCurvedRimLabel(uid("dl-live"), R_LABEL, liveDeg, liveTitle, {
      fontSize: 10.6,
      letterSpacing: 0.95,
      fill: pal.cyan,
      haloColor: pal.halo,
      opacity: liveOp,
    });
    defs.push(lblLive.defPath);
    texts.push(lblLive.textEl);
  }

  // Active Live Transit Orb indicator when beam is active (routed cleanly to open lateral flank, NEVER 6 o'clock!)
  if (isTransit) {
    const orbVal = toFiniteNumberOrNull(ctx.orbDeg);
    const orbSuffix = orbVal !== null ? `${Math.abs(orbVal).toFixed(1)}° ORB` : "ACTIVE BEAM";
    const transitTxt = ctx.transitBadge
      || (orbVal !== null ? `LIVE TRANSIT · ${orbSuffix}` : (ctx.badge || "LIVE TRANSIT · ACTIVE BEAM"));
    const rawTrDeg = normDeg(ctx.transitAngleDeg ?? 104);
    const transitDeg = rawTrDeg <= 180 ? clamp(rawTrDeg, 96, 122) : clamp(rawTrDeg, 238, 264);
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, transitDeg - 20, 40)}" fill="${pal.cyan}" fill-opacity="0.18" stroke="${pal.goldBright}" stroke-width="1.0"/>`;
    geom += renderInwardNeedle(transitDeg, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 3, halfWidth: 3.4, fill: pal.cyan, stroke: pal.halo });
    const lblTr = addCurvedRimLabel(uid("dl-tr"), R_LABEL, transitDeg, transitTxt, {
      fontSize: 10.4,
      letterSpacing: 0.95,
      fill: pal.ivory,
      haloColor: pal.halo,
    });
    defs.push(lblTr.defPath);
    texts.push(lblTr.textEl);
  }

  return geom;
}

const ZODIAC_RIM_CODES = Object.freeze([
  "ARI", "TAU", "GEM", "CAN", "LEO", "VIR",
  "LIB", "SCO", "SAG", "CAP", "AQU", "PIS",
]);
const ZODIAC_FULL_UPPER = Object.freeze([
  "ARIES", "TAURUS", "GEMINI", "CANCER", "LEO", "VIRGO",
  "LIBRA", "SCORPIO", "SAGITTARIUS", "CAPRICORN", "AQUARIUS", "PISCES",
]);

function isInBottomTightZone(deg, padLo = 150, padHi = 210) {
  const d = normDeg(deg);
  return d >= padLo && d <= padHi;
}

function renderZodiacWheelDivisions(ctx, pal, defs, texts) {
  const rawOff = toFiniteNumberOrNull(ctx.zodiacWheelOffsetDeg);
  const offsetDeg = normDeg(rawOff !== null ? rawOff : 0);
  const activeUp = String(ctx.activeSign || "").trim().toUpperCase();
  const hasModeTexts = texts.length > 0;
  const labelTrackR = hasModeTexts ? R_LABEL_OUTER : R_LABEL;
  let geom = '<g class="guided-collar-zodiac-divisions" data-zodiac-wheel="12">';
  // Upper & lateral outer ring stops cleanly clear of the 6-o'clock zone [152°, 208°] so nothing pokes down into #guided-whisper-cue!
  geom += `<path d="${describeArc(CX, CY, R_BAND_OUT, 208, 152, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.75" opacity="0.62"/>`;
  geom += `<path d="${describeArc(CX, CY, COLLAR_DISC_R + 5, 152, 208, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.65" opacity="0.45"/>`;

  for (let i = 0; i < 12; i++) {
    const startDeg = normDeg(offsetDeg + i * 30);
    const midDeg = normDeg(startDeg + 15);
    const endDeg = normDeg(startDeg + 30);
    const fullName = ZODIAC_FULL_UPPER[i];
    const isActive = Boolean(activeUp && (activeUp === fullName || activeUp === ZODIAC_RIM_CODES[i]));
    const touchesBottom = isInBottomTightZone(startDeg, 152, 208)
      || isInBottomTightZone(midDeg, 152, 208)
      || isInBottomTightZone(endDeg, 152, 208);

    // Strictly cap bottom 6-o'clock zone [152°, 208°] radius <= COLLAR_DISC_R + 8 so collar never intrudes on #guided-whisper-cue
    const secIn = touchesBottom ? COLLAR_DISC_R - 2 : R_BAND_IN;
    const secOut = touchesBottom ? COLLAR_DISC_R + 6 : R_BAND_OUT;
    geom += `<path data-zodiac-division="${i}" d="${describeAnnularSector(CX, CY, secIn, secOut, startDeg, 30)}" fill="${isActive ? pal.cyan : pal.goldBright}" fill-opacity="${isActive ? "0.22" : "0.06"}" stroke="${isActive ? pal.cyan : pal.brass}" stroke-width="${isActive ? "1.05" : "0.55"}" opacity="${isActive ? "0.96" : "0.64"}"/>`;

    const tickInBottom = isInBottomTightZone(startDeg, 152, 208);
    const p0 = polar(CX, CY, tickInBottom ? COLLAR_DISC_R - 2 : R_BAND_IN, startDeg);
    const p1 = polar(CX, CY, tickInBottom ? COLLAR_DISC_R + 7 : R_BAND_OUT + 4, startDeg);
    const isCardinal = i % 3 === 0;
    geom += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isCardinal ? pal.goldBright : pal.brass}" stroke-width="${isCardinal ? "1.2" : "0.8"}" opacity="${isCardinal ? "0.92" : "0.68"}"/>`;

    // Strictly respect COLLAR_BOTTOM_SAFE_ZONE_DEG [140°, 220°] so bottom whisper cue stays 100% collision-free!
    if (!isAngleInBottomWhisperZone(midDeg)) {
      const lbl = addCurvedRimLabel(uid(`zw-${i}`), labelTrackR, midDeg, ZODIAC_RIM_CODES[i], {
        fontSize: isActive ? 10.2 : 9.2,
        letterSpacing: 0.9,
        fill: isActive ? pal.cyan : pal.goldBright,
        haloColor: pal.halo,
        haloWidth: 3.2,
        opacity: isActive ? 0.98 : 0.84,
        spanDeg: 22,
      });
      defs.push(lbl.defPath);
      texts.push(lbl.textEl);
    }
  }

  geom += "</g>";
  return geom;
}

function buildDegreeTrackerMode(ctx, pal, defs, texts) {
  // Neutral overview (e.g. Fixed Stars clock face): whisper-subtle top arc only.
  // When showZodiacWheelDivisions is active, omit the 0° curved banner so PIS (345°) & ARI (15°) NEVER collide!
  if (!ctx.bodyName && !ctx.activeBody && !ctx.signName) {
    if (ctx.showZodiacWheelDivisions) {
      return "";
    }
    let geom = "";
    const topStr = ctx.badge || "FIXED STARS · ECLIPTIC CLOCK TRACK";
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 330, 30, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.85" opacity="0.58"/>`;
    const lbl = addCurvedRimLabel(uid("dt-idle"), R_LABEL, 0, topStr, {
      fontSize: 11.2,
      letterSpacing: 1.15,
      fill: pal.goldBright,
      haloColor: pal.halo,
      opacity: 0.88,
    });
    defs.push(lbl.defPath);
    texts.push(lbl.textEl);
    return geom;
  }

  const rawEclLon = toFiniteNumberOrNull(ctx.eclLonDeg)
    ?? toFiniteNumberOrNull(ctx.degEcl)
    ?? toFiniteNumberOrNull(ctx.lonDeg);
  const eclLon = normDeg(rawEclLon ?? 75);
  const rawDegInSign = toFiniteNumberOrNull(ctx.degInSign);
  const degInSign = rawDegInSign !== null
    ? clamp(rawDegInSign, 0, 29.99)
    : eclLon % 30;
  const pointerDeg = normDeg(ctx.pointerAngleDeg ?? eclLon);
  const sliceSpan = clamp(num(ctx.sliceSpanDeg, 30), 10, 60);
  const sliceStart = normDeg(pointerDeg - degInSign);
  const sliceMid = normDeg(sliceStart + sliceSpan * 0.5);
  const sliceEnd = normDeg(sliceStart + sliceSpan);

  const bodyName = String(ctx.bodyName || ctx.activeBody || "Mercury").toUpperCase();
  const signName = String(ctx.signName || ctx.activeSign || ZODIAC_FULL_UPPER[Math.floor(eclLon / 30) % 12] || "ARIES").toUpperCase();
  const isRetro = Boolean(ctx.isRetrograde) || String(ctx.motionDir || "prograde").toLowerCase() === "retrograde";
  const accentCol = ctx.accent === "gold" ? pal.goldBright : pal.cyan;

  // Detect bottom 6-o'clock clearance band [150°, 210°] (e.g. Libra 180°–210°):
  // keep bracket, ticks, pointer triangle & caret strictly INWARD / tight (r <= COLLAR_DISC_R + 10)
  // so NOTHING ever protrudes into #guided-whisper-cue or "SIGN IN FOR LEDA VOICE"!
  const sliceInBottom = isInBottomTightZone(sliceStart, 150, 210)
    || isInBottomTightZone(sliceMid, 150, 210)
    || isInBottomTightZone(sliceEnd, 150, 210);
  const pointerInBottom = isInBottomTightZone(pointerDeg, 150, 210);
  const bracketIn = sliceInBottom ? COLLAR_DISC_R - 4 : R_BAND_IN;
  const bracketOut = sliceInBottom ? COLLAR_DISC_R + 6 : R_BAND_OUT;

  let geom = "";

  // Subtle 30° vernier bracket hugging the brass rim (tucked tight along bottom arc!)
  geom += `<path d="${describeAnnularSector(CX, CY, bracketIn, bracketOut, sliceStart, sliceSpan)}" fill="${accentCol}" fill-opacity="0.14" stroke="${accentCol}" stroke-width="1.0"/>`;

  for (let off = 0; off <= sliceSpan + 0.01; off += 5) {
    const d = sliceStart + off;
    const isEnd = off === 0 || Math.abs(off - sliceSpan) < 0.5;
    const dBottom = sliceInBottom || isInBottomTightZone(d, 150, 210);
    const r0 = dBottom ? COLLAR_DISC_R - 4 : R_BAND_IN;
    const r1 = dBottom
      ? (isEnd ? COLLAR_DISC_R + 8 : COLLAR_DISC_R + 5)
      : (isEnd ? R_BAND_OUT + 4 : R_BAND_OUT - 1);
    const p0 = polar(CX, CY, r0, d);
    const p1 = polar(CX, CY, r1, d);
    geom += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isEnd ? pal.goldBright : accentCol}" stroke-width="${isEnd ? "1.2" : "0.7"}" opacity="${isEnd ? "0.9" : "0.68"}"/>`;
  }

  // Delicate inward pointer needle & directional caret (strictly tucked <= COLLAR_DISC_R + 10 in bottom zone!)
  geom += renderInwardNeedle(pointerDeg, {
    rTip: pointerInBottom ? COLLAR_DISC_R - 7 : COLLAR_DISC_R + 0.5,
    rBase: pointerInBottom ? COLLAR_DISC_R + 6 : R_BAND_OUT + 1,
    halfWidth: pointerInBottom ? 3.4 : 3.8,
    fill: accentCol,
    stroke: pal.halo,
  });
  const arrowDeg = normDeg(pointerDeg + (isRetro ? -6.5 : 6.5));
  const caretR = pointerInBottom ? COLLAR_DISC_R + 6 : R_BAND_OUT + 3;
  geom += `<path d="${describeArc(CX, CY, caretR, pointerDeg, arrowDeg, isRetro ? 0 : 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="1.15"/>`;
  geom += renderTangentArrowhead(arrowDeg, caretR, {
    clockwise: !isRetro,
    size: pointerInBottom ? 3.2 : 4.0,
    fill: pal.goldBright,
    stroke: pal.halo,
  });

  // Primary curved facing-core readout right outside the existing rim (safely clear of 6-o'clock whisper cue!)
  const defaultReadout = eclLon >= 30
    ? `${bodyName} · ${Math.floor(eclLon)}° · ${Math.floor(degInSign)}° ${signName} ${isRetro ? "◂" : "▸"}`
    : `${bodyName} · ${Math.floor(degInSign)}° ${signName} ${isRetro ? "◂" : "▸"}`;
  const readoutText = ctx.readoutText || defaultReadout;
  const mainLblDeg = avoidBottomWhisperZone(pointerDeg, 1);
  const lblMain = addCurvedRimLabel(uid("dt-main"), R_LABEL, mainLblDeg, readoutText, {
    fontSize: 11.2,
    letterSpacing: 1.05,
    fill: accentCol,
    haloColor: pal.halo,
  });
  defs.push(lblMain.defPath);
  texts.push(lblMain.textEl);

  // Companion Planet Drive × Sign Style modifier arc (placed cleanly on top/lateral shoulder — NEVER 6 o'clock!)
  let modifierStr = "";
  if (typeof ctx.driveModifier === "string" && ctx.driveModifier.trim()) {
    modifierStr = ctx.driveModifier.trim();
  } else if (ctx.driveModifier && typeof ctx.driveModifier === "object") {
    const p = String(ctx.driveModifier.planet || bodyName).toUpperCase();
    const dr = String(ctx.driveModifier.drive || "MIND").toUpperCase();
    const sg = String(ctx.driveModifier.sign || signName).toUpperCase();
    const st = String(ctx.driveModifier.style || "AIR · QUICK").toUpperCase();
    modifierStr = `${p} (${dr}) × ${sg} (${st})`;
  } else if (ctx.driveLabel && ctx.styleLabel) {
    modifierStr = `${bodyName} (${String(ctx.driveLabel).toUpperCase()}) × ${signName} (${String(ctx.styleLabel).toUpperCase()})`;
  }

  if (modifierStr) {
    const modCandidates = ctx.showZodiacWheelDivisions ? [310, 50, 252, 108] : [0, 310, 50, 252, 108];
    let modDeg = 0;
    let bestSep = -1;
    for (const cDeg of modCandidates) {
      const sep = Math.abs(shortestAngDiff(mainLblDeg, cDeg));
      if (sep > bestSep) {
        bestSep = sep;
        modDeg = cDeg;
      }
    }
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 4, modDeg - 30, modDeg + 30, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.85" opacity="0.62"/>`;
    geom += renderDiamondFinial(modDeg - 30, R_BAND_IN + 4, { size: 2.4, fill: pal.goldBright, stroke: pal.halo });
    geom += renderDiamondFinial(modDeg + 30, R_BAND_IN + 4, { size: 2.4, fill: pal.goldBright, stroke: pal.halo });
    const lblMod = addCurvedRimLabel(uid("dt-mod"), R_LABEL, modDeg, modifierStr, {
      fontSize: 10.6,
      letterSpacing: 0.85,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lblMod.defPath);
    texts.push(lblMod.textEl);
  }

  return geom;
}

const HOUSE_LABELS = Object.freeze([
  "I SELF",
  "II RESOURCES",
  "III MIND",
  "IV HOME",
  "V JOY",
  "VI CRAFT",
  "VII LOVE",
  "VIII DEPTH",
  "IX VISION",
  "X CAREER",
  "XI CIRCLE",
  "XII REST",
]);

function resolveWholeSignCardinalTags(ctx) {
  const tags = { 1: "ASC", 7: "DSC" };
  let mcHouse = toFiniteNumberOrNull(ctx?.mcHouse ?? ctx?.natalChart?.mcSign?.house);
  let icHouse = toFiniteNumberOrNull(ctx?.icHouse ?? ctx?.natalChart?.icSign?.house);
  const ascLon = toFiniteNumberOrNull(ctx?.ascLonDeg ?? ctx?.natalChart?.risingSign?.eclLonDeg);
  const mcLon = toFiniteNumberOrNull(ctx?.mcLonDeg ?? ctx?.natalChart?.mcSign?.eclLonDeg);
  if (mcHouse === null && ascLon !== null && mcLon !== null) {
    const ascSignIdx = Math.floor((((ascLon % 360) + 360) % 360) / 30) % 12;
    const mcSignIdx = Math.floor((((mcLon % 360) + 360) % 360) / 30) % 12;
    mcHouse = ((mcSignIdx - ascSignIdx + 12) % 12) + 1;
  }
  if (icHouse === null && mcHouse !== null) {
    icHouse = ((Math.round(mcHouse) - 1 + 6) % 12) + 1;
  }
  const finalMc = mcHouse !== null && mcHouse >= 1 && mcHouse <= 12 ? Math.round(mcHouse) : 10;
  const finalIc = icHouse !== null && icHouse >= 1 && icHouse <= 12 ? Math.round(icHouse) : 4;
  tags[finalMc] = tags[finalMc] ? `${tags[finalMc]}/MC` : "MC";
  tags[finalIc] = tags[finalIc] ? `${tags[finalIc]}/IC` : "IC";
  return { tags, mcHouse: finalMc, icHouse: finalIc };
}

function buildHousesDialMode(ctx, pal, defs, texts) {
  if (ctx.timeUnknown) {
    let g = "";
    g += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 322, 38, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="1.0" opacity="0.72"/>`;
    const lNoon = addCurvedRimLabel(uid("hs-noon"), R_LABEL, 0, "NOON CHART · ADD BIRTH TIME TO UNLOCK HOUSES", {
      fontSize: 10.4,
      letterSpacing: 0.9,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lNoon.defPath);
    texts.push(lNoon.textEl);
    return g;
  }
  // Default East Horizon (Ascendant) at 9 o'clock = 270°.
  // Hemisphere-aware orientation:
  //   Northern Hemisphere (latDeg >= 0): MC/House 10 culminates South (180°, 6 o'clock),
  //     IC/House 4 is North (0°, 12 o'clock), ASC=East (270°), DSC=West (90°) -> clockwise (+30°).
  //   Southern Hemisphere (latDeg < 0): MC/House 10 culminates North (0°, 12 o'clock),
  //     IC/House 4 is South (180°, 6 o'clock), ASC=East (270°), DSC=West (90°) -> counter-clockwise (-30°).
  const ascDeg = normDeg(ctx.ascAngleDeg ?? 270);
  const obsLat = toFiniteNumberOrNull(ctx.latDeg);
  const isNorthern = obsLat === null ? true : obsLat >= 0;
  const houseStepDir = isNorthern ? 1 : -1;
  // Beat 1 of L1S4 (East Horizon Rising zoom): show ONLY a crisp Eastern Horizon Rising marker so the 12-house wheel unveils cleanly at 1.0x on Beat 2!
  if (ctx.singleAscOnly || ctx.rotating) {
    let g = "";
    g += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, ascDeg - 18, 36)}" fill="${pal.cyan}" fill-opacity="0.18" stroke="${pal.cyan}" stroke-width="1.1"/>`;
    g += renderInwardNeedle(ascDeg, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 4, halfWidth: 4.0, fill: pal.cyan, stroke: pal.halo });
    const lAsc = addCurvedRimLabel(uid("hs-asc-only"), R_LABEL, ascDeg, "EAST HORIZON · RISING SIGN (ASC)", {
      fontSize: 11.2,
      letterSpacing: 1.05,
      fill: pal.cyan,
      haloColor: pal.halo,
    });
    defs.push(lAsc.defPath);
    texts.push(lAsc.textEl);
    return g;
  }
  const { tags: cardinalTags, mcHouse, icHouse } = resolveWholeSignCardinalTags(ctx);
  const activeSet = new Set();
  if (ctx.activeHouse === "cardinals" || ctx.highlightCardinals) {
    activeSet.add(1);
    activeSet.add(icHouse);
    activeSet.add(7);
    activeSet.add(mcHouse);
  } else if (Array.isArray(ctx.activeHouse)) {
    for (const h of ctx.activeHouse) {
      const n = toFiniteNumberOrNull(h);
      if (n !== null && n >= 1 && n <= 12) activeSet.add(Math.round(n));
    }
  } else {
    const activeHouseNum = toFiniteNumberOrNull(ctx.activeHouse);
    if (activeHouseNum !== null) {
      const n = Math.round(activeHouseNum);
      if (n >= 1 && n <= 12) activeSet.add(n);
    }
  }

  let geom = "";

  for (let i = 0; i < 12; i++) {
    const hNum = i + 1;
    // Hemisphere-aware house progression so Houses 7-12 ALWAYS trace the visible sky side
    // from DSC (West=90°) through MC (South=180° in N-hemi, North=0° in S-hemi) to ASC (East=270°).
    const cuspStart = normDeg(ascDeg + houseStepDir * i * 30);
    const centerDeg = normDeg(cuspStart + houseStepDir * 15);
    const isCardinal = Boolean(cardinalTags[hNum]);
    const isActive = activeSet.has(hNum);

    // Highlighted annular band for active house(s) — subtle, hugging existing brass rim
    if (isActive) {
      const bandCol = hNum === 1 ? pal.cyan : pal.goldBright;
      geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_LABEL + 10, cuspStart, houseStepDir * 30)}" fill="${bandCol}" fill-opacity="0.13" stroke="${bandCol}" stroke-width="1.0"/>`;
      geom += renderInwardNeedle(centerDeg, {
        rTip: COLLAR_DISC_R + 0.5,
        rBase: R_BAND_OUT + 1,
        halfWidth: 3.0,
        fill: bandCol,
        stroke: pal.halo,
      });
    }

    // Radial house division tick extending subtly outward from existing rim
    const p0 = polar(CX, CY, COLLAR_DISC_R + 0.5, cuspStart);
    const p1 = polar(CX, CY, isCardinal ? R_LABEL + 14 : R_LABEL + 8, cuspStart);
    geom += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isCardinal ? pal.goldBright : pal.brass}" stroke-width="${isCardinal ? "1.2" : "0.65"}" opacity="${isCardinal ? "0.86" : "0.42"}"/>`;

    if (isCardinal) {
      geom += renderDiamondFinial(cuspStart, R_LABEL + 14, {
        size: isActive ? 3.2 : 2.5,
        fill: hNum === 1 ? pal.cyan : pal.goldBright,
        stroke: pal.halo,
      });
      const tag = cardinalTags[hNum];
      const tagPt = polar(CX, CY, R_BAND_IN + 5, cuspStart);
      geom += `<text x="${fmt(tagPt.x)}" y="${fmt(tagPt.y + 3)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.0" font-weight="700" letter-spacing="0.7" fill="${hNum === 1 ? pal.cyan : pal.goldBright}" paint-order="stroke" stroke="${pal.halo}" stroke-width="2.8" stroke-linejoin="round">${tag}</text>`;
    }

    // Curved facing-core house label right outside existing rim
    const fillCol = isActive
      ? (hNum === 1 ? pal.cyan : pal.goldBright)
      : (isCardinal ? pal.ivory : pal.brass);
    const lbl = addCurvedRimLabel(uid(`hs-${hNum}`), R_LABEL, centerDeg, HOUSE_LABELS[i], {
      fontSize: isActive ? 11.2 : isCardinal ? 10.4 : 9.6,
      letterSpacing: isActive ? 1.0 : 0.7,
      fill: fillCol,
      haloColor: pal.halo,
      opacity: activeSet.size > 0 && !isActive ? 0.58 : 0.94,
      spanDeg: 28,
    });
    defs.push(lbl.defPath);
    texts.push(lbl.textEl);
  }

  return geom;
}

function aspectFormulaLabel(angleDeg, customName) {
  const a = Math.round(clamp(num(angleDeg, 60), 0, 180));
  if (a === 0) return "0° CONJUNCTION · UNISON";
  if (a === 60) return "360° ÷ 6 = 60° SEXTILE";
  if (a === 90) return "360° ÷ 4 = 90° SQUARE";
  if (a === 120) return "360° ÷ 3 = 120° TRINE";
  if (a === 180) return "360° ÷ 2 = 180° OPPOSITION";
  const name = String(customName || "ASPECT").toUpperCase();
  return `${a}° ${name}`;
}

function buildAspectVernierMode(ctx, pal, defs, texts) {
  const targetAngle = clamp(num(ctx.angleDeg, 60), 0, 180);
  const startDeg = normDeg(ctx.startAngleDeg ?? 300);
  const sweepFrac = clamp(num(ctx.sweepFrac, 1), 0, 1);
  // When true sky screen azimuth `endAngleDeg` is provided, sweep cleanly between exact screen azimuths
  // of Planet A and Planet B so both needles lock 1:1 onto the live stereographic rim positions!
  const rawEndAngleDeg = toFiniteNumberOrNull(ctx.endAngleDeg);
  const hasRealEnd = rawEndAngleDeg !== null && targetAngle >= 1;
  let signedDelta = targetAngle;
  if (hasRealEnd) {
    const rawDiff = shortestAngDiff(startDeg, normDeg(rawEndAngleDeg));
    signedDelta = Math.abs(rawDiff) < 0.5 ? targetAngle : rawDiff;
  }
  const curDelta = signedDelta * sweepFrac;
  const absSpan = Math.abs(curDelta);
  const sweepSign = curDelta >= 0 ? 1 : -1;
  const endDeg = normDeg(startDeg + curDelta);

  const isTension = Math.round(targetAngle) === 90 || Math.round(targetAngle) === 180;
  const accent = isTension ? pal.cinnabar : pal.cyan;

  let geom = "";

  if (targetAngle < 1) {
    // 0° Conjunction unison beacon & twin clasp needles
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT + 2, startDeg - 10, 20)}" fill="${pal.goldBright}" fill-opacity="0.18" stroke="${pal.goldBright}" stroke-width="1.05"/>`;
    geom += renderInwardNeedle(startDeg - 3.0, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 3, halfWidth: 3.2, fill: pal.cyan, stroke: pal.halo });
    geom += renderInwardNeedle(startDeg + 3.0, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 3, halfWidth: 3.2, fill: pal.goldBright, stroke: pal.halo });
    geom += renderDiamondFinial(startDeg, R_BAND_OUT + 5, { size: 3.4, fill: pal.goldBright, stroke: pal.halo });
  } else {
    // Swept subtle exterior vernier protractor band
    if (absSpan > 0.4) {
      geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, startDeg, curDelta)}" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="1.05"/>`;
      geom += `<path d="${describeArc(CX, CY, R_BAND_OUT, startDeg, endDeg, sweepSign > 0 ? 1 : 0)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.95" opacity="0.82"/>`;

      for (let off = 0; off <= absSpan + 0.01; off += 5) {
        const d = startDeg + off * sweepSign;
        const isMajor = off % 30 === 0;
        const p0 = polar(CX, CY, R_BAND_IN, d);
        const p1 = polar(CX, CY, isMajor ? R_BAND_OUT + 3 : R_BAND_OUT - 1.5, d);
        geom += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isMajor ? pal.goldBright : accent}" stroke-width="${isMajor ? "1.15" : "0.68"}" opacity="${isMajor ? "0.9" : "0.68"}"/>`;
      }
    }

    // Two subtle inward-pointing endpoint needles targeting the two exact live rim planets
    geom += renderInwardNeedle(startDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + 4,
      halfWidth: 3.8,
      fill: pal.goldBright,
      stroke: pal.halo,
    });
    geom += renderInwardNeedle(endDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + 4,
      halfWidth: 3.8,
      fill: accent,
      stroke: pal.halo,
    });
  }

  // Curved facing-core formula callout centered on swept arc midpoint (deflected out of 6-o'clock whisper zone!)
  const midDeg = avoidBottomWhisperZone(normDeg(startDeg + curDelta * 0.5), 1);
  const formulaStr = ctx.formulaText || aspectFormulaLabel(targetAngle, ctx.aspectName);
  const lbl = addCurvedRimLabel(uid("av-lbl"), R_LABEL, midDeg, formulaStr, {
    fontSize: 11.2,
    letterSpacing: 1.05,
    fill: targetAngle < 1 ? pal.goldBright : accent,
    haloColor: pal.halo,
  });
  defs.push(lbl.defPath);
  texts.push(lbl.textEl);

  return geom;
}

function buildPaceCompareMode(ctx, pal, defs, texts) {
  const focus = String(ctx.activeFocus || ctx.focus || ctx.activeBody || "both").toLowerCase();
  const showMoon = focus === "moon" || focus === "both";
  const showOuter = focus === "outer" || focus === "both" || focus === "jupiter" || focus === "saturn";

  const moonDeg = normDeg(ctx.moonAngleDeg ?? 315);
  const jupDeg = normDeg(ctx.jupiterAngleDeg ?? 48);
  const satDeg = normDeg(ctx.saturnAngleDeg ?? 248);
  const jupVis = ctx.jupiterVisible !== false;
  const satVis = ctx.saturnVisible !== false;

  // Clean twin upper-shoulder pace legend arcs when the heliocentric Planetary Pace Orrery portal is open (ZERO 6-o'clock overlap!)
  if (ctx.portalActive && ctx.portalKind === "planetary_pace") {
    let g = "";
    g += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 282, 342, 1)}" fill="none" stroke="${pal.cyan}" stroke-width="1.05" opacity="0.82"/>`;
    const lTop = addCurvedRimLabel(uid("pc-p-top"), R_LABEL, 312, "FAST INNER · MOON 13°/D · MERCURY 88D", {
      fontSize: 10.6,
      letterSpacing: 0.95,
      fill: pal.cyan,
      haloColor: pal.halo,
    });
    defs.push(lTop.defPath);
    texts.push(lTop.textEl);

    g += `<path d="${describeArc(CX, CY, R_BAND_IN + 3, 18, 78, 1)}" fill="none" stroke="${pal.goldBright}" stroke-width="1.05" opacity="0.82"/>`;
    const lBot = addCurvedRimLabel(uid("pc-p-bot"), R_LABEL, 48, "SLOW OUTER · JUPITER 12Y · SATURN 29Y", {
      fontSize: 10.6,
      letterSpacing: 0.95,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lBot.defPath);
    texts.push(lBot.textEl);
    return g;
  }

  let geom = "";

  let moonLblDegResolved = null;
  if (showMoon) {
    const wakeStart = normDeg(moonDeg - 36);
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, wakeStart, 36)}" fill="${pal.cyan}" fill-opacity="0.18" stroke="${pal.cyan}" stroke-width="1.0"/>`;
    for (let k = 6; k <= 30; k += 8) {
      geom += renderTangentArrowhead(normDeg(moonDeg - k), R_BAND_IN + 4, {
        clockwise: true,
        size: 3.2,
        fill: pal.cyan,
        stroke: pal.halo,
      });
    }
    geom += renderInwardNeedle(moonDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + 4,
      halfWidth: 4.0,
      fill: pal.cyan,
      stroke: pal.halo,
    });
    const moonLblDeg = avoidBottomWhisperZone(moonDeg, -1);
    moonLblDegResolved = moonLblDeg;
    const lblMoon = addCurvedRimLabel(uid("pc-moon"), R_LABEL, moonLblDeg, "MOON · +13.2° / 24H · 6–24 HR MOOD", {
      fontSize: 10.8,
      letterSpacing: 0.9,
      fill: pal.cyan,
      haloColor: pal.halo,
    });
    defs.push(lblMoon.defPath);
    texts.push(lblMoon.textEl);
  }

  if (showOuter) {
    const refMoonDeg = moonLblDegResolved !== null ? moonLblDegResolved : moonDeg;
    const closeJupSat = Math.abs(shortestAngDiff(jupDeg, satDeg)) < 58;
    const closeMoonSat = showMoon && (Math.abs(shortestAngDiff(refMoonDeg, satDeg)) < 72 || Math.abs(shortestAngDiff(moonDeg, satDeg)) < 68);
    const closeMoonJup = showMoon && (Math.abs(shortestAngDiff(refMoonDeg, jupDeg)) < 72 || Math.abs(shortestAngDiff(moonDeg, jupDeg)) < 68);

    const jupTrackR = closeMoonJup ? R_LABEL_OUTER : R_LABEL;
    const jupLabelDeg = avoidBottomWhisperZone(
      closeMoonJup ? normDeg(jupDeg + (shortestAngDiff(refMoonDeg, jupDeg) >= 0 ? 28 : -28)) : jupDeg,
      1
    );
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, jupDeg - 14, 28)}" fill="${pal.goldBright}" fill-opacity="0.18" stroke="${pal.goldBright}" stroke-width="1.05"${jupVis ? "" : ' stroke-dasharray="3 2.5"'}/>`;
    geom += renderInwardNeedle(jupDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + 4,
      halfWidth: 4.2,
      fill: pal.goldBright,
      stroke: pal.halo,
    });
    geom += renderDiamondFinial(jupDeg, R_BAND_OUT + 6, { size: 3.2, fill: pal.goldBright, stroke: pal.halo });
    const jupTxt = jupVis ? "JUPITER · 12 YR CYCLE" : "JUPITER · 12 YR (NEAR HORIZON)";
    const lblJup = addCurvedRimLabel(uid("pc-jup"), jupTrackR, jupLabelDeg, jupTxt, {
      fontSize: 10.8,
      letterSpacing: 0.95,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lblJup.defPath);
    texts.push(lblJup.textEl);

    const needSatOffset = closeJupSat || closeMoonSat;
    const satTrackR = needSatOffset ? R_LABEL_OUTER : R_LABEL;
    const satRefDeg = closeMoonSat ? moonDeg : jupDeg;
    const satLabelDeg = avoidBottomWhisperZone(
      needSatOffset ? normDeg(satDeg + (shortestAngDiff(satRefDeg, satDeg) >= 0 ? 22 : -22)) : satDeg,
      -1
    );
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, satDeg - 14, 28)}" fill="${pal.ivory}" fill-opacity="0.16" stroke="${pal.ivory}" stroke-width="1.05"${satVis ? "" : ' stroke-dasharray="3 2.5"'}/>`;
    geom += renderInwardNeedle(satDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + 4,
      halfWidth: 4.2,
      fill: pal.ivory,
      stroke: pal.halo,
    });
    geom += renderDiamondFinial(satDeg, R_BAND_OUT + 6, { size: 3.2, fill: pal.cyan, stroke: pal.halo });
    const satTxt = satVis ? "SATURN · 29 YR CYCLE" : "SATURN · 29 YR (NEAR HORIZON)";
    const lblSat = addCurvedRimLabel(uid("pc-sat"), satTrackR, satLabelDeg, satTxt, {
      fontSize: 10.8,
      letterSpacing: 0.95,
      fill: pal.ivory,
      haloColor: pal.halo,
    });
    defs.push(lblSat.defPath);
    texts.push(lblSat.textEl);
  }

  return geom;
}

function buildPrecessionDialMode(ctx, pal, defs, texts) {
  const defaultEndYear = Math.max(2026, new Date().getUTCFullYear());
  const rawYear = toFiniteNumberOrNull(ctx.year) ?? toFiniteNumberOrNull(ctx.epochYear) ?? defaultEndYear;
  const endYear = Math.max(defaultEndYear, Math.round(num(ctx.endYear, Math.max(defaultEndYear, rawYear))));
  const year = Math.round(clamp(rawYear, -150, endYear));
  const spanYears = Math.max(1, endYear - -150);
  const frac = clamp((year - -150) / spanYears, 0, 1);
  // Honor explicit `ctx.driftDeg` directly without multiplying by `frac` a second time (prevents frac^2 double-drift).
  const explicitDrift = toFiniteNumberOrNull(ctx.driftDeg);
  const curDrift = explicitDrift !== null
    ? clamp(explicitDrift, 0, 60)
    : clamp((spanYears / 71.6) * frac, 0, 60);
  const anchorDeg = normDeg(ctx.equinoxAngleDeg ?? 0);
  // Precession drifts the equinox WESTWARD (+angle toward West=90° on our N=0°, W=90°, S=180°, E=270° collar).
  const driftedDeg = normDeg(anchorDeg + curDrift);
  // Skip non-existent historical year 0 (0 -> 1 BCE).
  const yearLabel = year === 0
    ? "1 BCE"
    : year < 0
      ? `${Math.abs(year)} BCE`
      : `${year} CE`;
  const endLabel = `${endYear} CE`;

  if (String(ctx.phase || "").toLowerCase() === "equinox") {
    let g = "";
    g += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, anchorDeg - 15, 30)}" fill="${pal.cyan}" fill-opacity="0.18" stroke="${pal.cyan}" stroke-width="1.05"/>`;
    g += renderInwardNeedle(anchorDeg, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 4, halfWidth: 3.8, fill: pal.goldBright, stroke: pal.halo });
    const topDeg = avoidBottomWhisperZone(anchorDeg === 0 ? 312 : anchorDeg, -1);
    const lTop = addCurvedRimLabel(uid("pr-eq-top"), R_LABEL, topDeg, "0°–30° ARIES · MARCH EQUINOX ANCHOR", {
      fontSize: 10.6,
      letterSpacing: 0.95,
      fill: pal.cyan,
      haloColor: pal.halo,
    });
    defs.push(lTop.defPath);
    texts.push(lTop.textEl);
    const lBot = addCurvedRimLabel(uid("pr-eq-bot"), R_LABEL, 48, "360° SEASONAL WHEEL · 12 × 30° SLICES", {
      fontSize: 10.4,
      letterSpacing: 0.95,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lBot.defPath);
    texts.push(lBot.textEl);
    return g;
  }

  let geom = "";

  // Top rim westward drift arc bracket (Aries 150 BCE -> Pisces modern epoch)
  if (curDrift > 0.5) {
    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, anchorDeg, curDrift)}" fill="${pal.cyan}" fill-opacity="0.18" stroke="${pal.cyan}" stroke-width="1.05"/>`;
    for (let off = 0; off <= curDrift + 0.01; off += 5) {
      const p0 = polar(CX, CY, R_BAND_IN, anchorDeg + off);
      const p1 = polar(CX, CY, R_BAND_OUT - 1, anchorDeg + off);
      geom += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${pal.goldBright}" stroke-width="0.7" opacity="0.7"/>`;
    }
  }
  geom += renderInwardNeedle(anchorDeg, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 4, halfWidth: 3.6, fill: pal.goldBright, stroke: pal.halo });
  if (curDrift > 1.2) {
    geom += renderInwardNeedle(driftedDeg, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 4, halfWidth: 3.6, fill: pal.cyan, stroke: pal.halo });
  }

  // Vernal equinox crossed from Aries into Pisces around 68 BCE (astronomical year -68).
  const inAries = year < -68;
  const topStr = inAries
    ? `${yearLabel} · EQUINOX IN ARIES · ${curDrift > 0.1 ? `−${curDrift.toFixed(1)}°` : "0°"}`
    : `EQUINOX IN PISCES · −${curDrift.toFixed(1)}°`;
  const topLabelDeg = avoidBottomWhisperZone(normDeg(anchorDeg + curDrift * 0.5), -1);
  const lblTop = addCurvedRimLabel(uid("pr-top"), R_LABEL, topLabelDeg, topStr, {
    fontSize: 10.8,
    letterSpacing: 0.95,
    fill: inAries ? pal.goldBright : pal.cyan,
    haloColor: pal.halo,
  });
  defs.push(lblTop.defPath);
  texts.push(lblTop.textEl);

  // Subtle side-flank timeline rail (150 BCE -> modern epoch) cleanly off 6 o'clock so `#guided-whisper-cue` never overlaps!
  const railStartDeg = 68;
  const railEndDeg = 124;
  const cursorDeg = railStartDeg + (railEndDeg - railStartDeg) * frac;
  geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 5, railStartDeg, railEndDeg, 1)}" fill="none" stroke="${pal.brass}" stroke-width="1.05" opacity="0.52"/>`;
  if (frac > 0.01) {
    geom += `<path d="${describeArc(CX, CY, R_BAND_IN + 5, railStartDeg, cursorDeg, 1)}" fill="none" stroke="${pal.cyan}" stroke-width="1.9" opacity="0.9"/>`;
  }
  geom += renderDiamondFinial(railStartDeg, R_BAND_IN + 5, { size: 2.5, fill: pal.brass, stroke: pal.halo });
  geom += renderDiamondFinial(railEndDeg, R_BAND_IN + 5, { size: 2.5, fill: pal.brass, stroke: pal.halo });
  geom += renderDiamondFinial(cursorDeg, R_BAND_IN + 5, { size: 3.6, fill: pal.goldBright, stroke: pal.halo });

  const botRangeStr = yearLabel === endLabel
    ? `150 BCE → ${endLabel} · ${spanYears.toLocaleString("en-US")} YRS`
    : yearLabel === "150 BCE"
      ? `150 BCE → ${endLabel}`
      : `150 BCE → ${yearLabel} → ${endLabel}`;
  const lblBot = addCurvedRimLabel(uid("pr-bot"), R_LABEL, 96, botRangeStr, {
    fontSize: 10.4,
    letterSpacing: 0.95,
    fill: pal.goldBright,
    haloColor: pal.halo,
  });
  defs.push(lblBot.defPath);
  texts.push(lblBot.textEl);

  return geom;
}

const ELEMENT_TRIADS = Object.freeze({
  fire: {
    title: "FIRE TRIAD · 120° EQUILATERAL",
    signs: [
      { name: "ARIES", deg: 0 },
      { name: "LEO", deg: 120 },
      { name: "SAGITTARIUS", deg: 240 },
    ],
  },
  earth: {
    title: "EARTH TRIAD · 120° EQUILATERAL",
    signs: [
      { name: "TAURUS", deg: 30 },
      { name: "VIRGO", deg: 150 },
      { name: "CAPRICORN", deg: 270 },
    ],
  },
  air: {
    title: "AIR TRIAD · 120° EQUILATERAL",
    signs: [
      { name: "GEMINI", deg: 60 },
      { name: "LIBRA", deg: 180 },
      { name: "AQUARIUS", deg: 300 },
    ],
  },
  water: {
    title: "WATER TRIAD · 120° EQUILATERAL",
    signs: [
      { name: "CANCER", deg: 90 },
      { name: "SCORPIO", deg: 210 },
      { name: "PISCES", deg: 330 },
    ],
  },
});

function buildElementTriadMode(ctx, pal, defs, texts) {
  const elKey = String(ctx.element || "Fire").toLowerCase();
  const triad = ELEMENT_TRIADS[elKey] || ELEMENT_TRIADS.fire;
  const accent = elKey === "fire"
    ? pal.ember
    : elKey === "earth"
      ? pal.goldBright
      : pal.cyan;
  const rotOff = num(ctx.rotationOffsetDeg, 0);
  const activeSignUp = String(ctx.activeSign || "").trim().toUpperCase();
  const customAngles = Array.isArray(ctx.signAnglesDeg) && ctx.signAnglesDeg.length === 3
    ? ctx.signAnglesDeg
    : (Array.isArray(ctx.signs) && ctx.signs.length === 3 && ctx.signs.every((s) => toFiniteNumberOrNull(s?.angleDeg) !== null)
        ? ctx.signs.map((s) => toFiniteNumberOrNull(s.angleDeg))
        : null);

  let geom = "";

  // Harmonic exterior dashed ring linking all 3 vertices
  geom += `<circle cx="${CX}" cy="${CY}" r="${R_BAND_IN + 4}" fill="none" stroke="${accent}" stroke-width="0.8" stroke-dasharray="4 4" opacity="0.45"/>`;

  const placedDegs = [];
  triad.signs.forEach((sign, idx) => {
    const screenDeg = customAngles ? normDeg(customAngles[idx]) : normDeg(sign.deg + rotOff);
    placedDegs.push(screenDeg);
    const isLit = !activeSignUp || activeSignUp === sign.name;
    const isHero = Boolean(activeSignUp && activeSignUp === sign.name);

    geom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, screenDeg - 15, 30)}" fill="${accent}" fill-opacity="${isHero ? "0.22" : "0.11"}" stroke="${isHero ? pal.goldBright : accent}" stroke-width="${isHero ? "1.2" : "0.85"}" opacity="${isLit ? "1" : "0.48"}"/>`;
    geom += renderInwardNeedle(screenDeg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: R_BAND_OUT + (isHero ? 2 : 1),
      halfWidth: isHero ? 3.8 : 3.2,
      fill: isHero ? pal.goldBright : accent,
      stroke: pal.halo,
      glow: isLit,
    });
    if (isHero) {
      geom += renderDiamondFinial(screenDeg, R_BAND_OUT + 4, { size: 2.8, fill: pal.goldBright, stroke: pal.halo });
    }

    const lblDeg = avoidBottomWhisperZone(screenDeg, idx % 2 === 0 ? 1 : -1);
    const lbl = addCurvedRimLabel(uid(`et-${idx}`), R_LABEL, lblDeg, `${sign.name} · ${sign.deg}°`, {
      fontSize: isHero ? 11.4 : 10.6,
      letterSpacing: 1.0,
      fill: isHero ? pal.goldBright : accent,
      haloColor: pal.halo,
      opacity: isLit ? 1.0 : 0.52,
    });
    defs.push(lbl.defPath);
    texts.push(lbl.textEl);
  });

  // Place triad header at the candidate gap midpoint with MAXIMUM clearance from all 3 sign labels!
  const sortedDegs = [...placedDegs].sort((a, b) => a - b);
  let bestClear = -1;
  let gapDeg = 20;
  const minClearanceToSigns = (cand) => {
    let m = 360;
    for (const d of placedDegs) {
      const diff = Math.abs(shortestAngDiff(cand, d));
      if (diff < m) m = diff;
    }
    return m;
  };
  for (let i = 0; i < sortedDegs.length; i++) {
    const a = sortedDegs[i];
    const b = i + 1 < sortedDegs.length ? sortedDegs[i + 1] : sortedDegs[0] + 360;
    const rawMid = normDeg(a + (b - a) * 0.5);
    for (const dir of [1, -1]) {
      const cand = avoidBottomWhisperZone(rawMid, dir);
      const clr = minClearanceToSigns(cand);
      if (clr > bestClear) {
        bestClear = clr;
        gapDeg = cand;
      }
    }
  }
  // Keep leading glyph off the exact 9-o'clock (270°) tangent seam where Chromium Skia can clip the bottom bar of "E" in "EARTH TRIAD"
  if (gapDeg >= 265 && gapDeg <= 306) {
    gapDeg = normDeg(gapDeg + 18);
  }
  const lblHead = addCurvedRimLabel(uid("et-head"), R_LABEL, gapDeg, triad.title, {
    fontSize: 10.0,
    letterSpacing: 0.95,
    fill: pal.ivory,
    haloColor: pal.halo,
    opacity: 0.78,
  });
  defs.push(lblHead.defPath);
  texts.push(lblHead.textEl);

  return geom;
}

// ---------------------------------------------------------------------------
// 1. Primary Export: Exterior Instrument Collar SVG (`viewBox="0 0 600 600"`)
// ---------------------------------------------------------------------------
export function renderExteriorInstrumentCollar(ctx = {}) {
  const pal = getCollarPalette(ctx.presetId);
  const mode = String(ctx.mode || "dual_layer").toLowerCase();
  const zoom = num(ctx.apertureZoom, 1.0);

  const shadeGradId = uid("col-shade");
  const defs = [];
  const texts = [];

  let modeGeom = "";
  if (ctx.portalActive && ctx.portalKind === "retrograde") {
    const rxPhaseNorm = String(ctx.rxPhase || "").toLowerCase();
    const isLoop = rxPhaseNorm === "retrograde";
    const isStationDir = rxPhaseNorm === "station_dir" || rxPhaseNorm === "forward_out";
    const col = isLoop ? pal.cinnabar : (isStationDir ? pal.cyan : pal.goldBright);
    const rxTopLabel = isStationDir
      ? "STATION DIRECT · FORWARD MOTION RESUMES ▸"
      : (isLoop ? "RETROGRADE · APPARENT WESTWARD S-LOOP ◂" : "STATION RETROGRADE · APPARENT PAUSE");
    modeGeom += `<path d="${describeAnnularSector(CX, CY, R_BAND_IN, R_BAND_OUT, 286, 52)}" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="1.05"/>`;
    modeGeom += renderInwardNeedle(312, { rTip: COLLAR_DISC_R + 0.5, rBase: R_BAND_OUT + 4, halfWidth: 3.8, fill: col, stroke: pal.halo });
    const lTop = addCurvedRimLabel(uid("rx-p-top"), R_LABEL, 312, rxTopLabel, {
      fontSize: 10.4,
      letterSpacing: 0.9,
      fill: col,
      haloColor: pal.halo,
    });
    defs.push(lTop.defPath);
    texts.push(lTop.textEl);
    const lBot = addCurvedRimLabel(uid("rx-p-bot"), R_LABEL, 48, "HELIOCENTRIC ORRERY · LINE OF SIGHT TO STARS", {
      fontSize: 10.2,
      letterSpacing: 0.9,
      fill: pal.goldBright,
      haloColor: pal.halo,
    });
    defs.push(lBot.defPath);
    texts.push(lBot.textEl);
  } else {
    switch (mode) {
      case "dual_layer":
        modeGeom = buildDualLayerMode(ctx, pal, defs, texts);
        break;
      case "degree_tracker":
        modeGeom = buildDegreeTrackerMode(ctx, pal, defs, texts);
        break;
      case "houses_dial":
        modeGeom = buildHousesDialMode(ctx, pal, defs, texts);
        break;
      case "aspect_vernier":
        modeGeom = buildAspectVernierMode(ctx, pal, defs, texts);
        break;
      case "pace_compare":
        modeGeom = buildPaceCompareMode(ctx, pal, defs, texts);
        break;
      case "precession_dial":
        modeGeom = buildPrecessionDialMode(ctx, pal, defs, texts);
        break;
      case "element_triad":
        modeGeom = buildElementTriadMode(ctx, pal, defs, texts);
        break;
      default:
        // Graceful calibrated bezel-only fallback for idle/off modes
        modeGeom = "";
        break;
    }
  }

  // Optional full 12-division zodiac wheel along outer collar (strictly respecting COLLAR_BOTTOM_SAFE_ZONE_DEG)
  const zodiacWheelGeom = (Boolean(ctx.showZodiacWheelDivisions) && !ctx.portalActive)
    ? renderZodiacWheelDivisions(ctx, pal, defs, texts)
    : "";

  // Whisper-subtle zoom indicator only when aperture is actively zoomed (> 1.15x) and outer zodiac track is clear
  let zoomBadgeGeom = "";
  if (zoom > 1.15 && !ctx.portalActive && mode !== "element_triad" && !ctx.showZodiacWheelDivisions) {
    const hasTopModifier = mode === "degree_tracker" && Boolean(ctx.driveModifier || (ctx.driveLabel && ctx.styleLabel));
    const zoomDeg = hasTopModifier ? 222 : 42;
    const lblZoom = addCurvedRimLabel(uid("col-zoom"), R_LABEL_OUTER, zoomDeg, `${zoom.toFixed(1)}×`, {
      fontSize: 9.2,
      letterSpacing: 1.0,
      fill: pal.goldMuted,
      haloColor: pal.halo,
      haloWidth: 2.8,
      opacity: 0.72,
    });
    defs.push(lblZoom.defPath);
    texts.push(lblZoom.textEl);
  }

  // Planet-colored emissive off-horizon rim beacons (broad rim glow band + canonical planet symbol + de-conflicted track label!)
  const offHorizonGeom = (!ctx.portalActive && Array.isArray(ctx.offHorizonBeacons) && ctx.offHorizonBeacons.length)
    ? renderOffHorizonRimBeacons(ctx.offHorizonBeacons, pal, defs, texts, mode)
    : "";

  // Crisp On-Sky Pinned Callouts (boxless engraved archival ink + subtle hairline leader!)
  const calloutGeom = (!ctx.portalActive && Array.isArray(ctx.pinnedCallouts) && ctx.pinnedCallouts.length)
    ? renderPinnedSkyCallouts(ctx.pinnedCallouts, pal)
    : "";

  // Subtle Cardinal Horizon Markers (N, E, S, W) locked to the Pathfindr circular bezel
  const cardinals = [
    { deg: 0, lbl: "N" },
    { deg: 90, lbl: "W" },
    { deg: 180, lbl: "S" },
    { deg: 270, lbl: "E" },
  ];
  let cardinalGeom = '<g class="guided-collar-cardinals" opacity="0.72">';
  for (const c of cardinals) {
    const pt = polar(CX, CY, COLLAR_DISC_R - 9.5, c.deg);
    const tIn = polar(CX, CY, COLLAR_DISC_R - 2.5, c.deg);
    const tOut = polar(CX, CY, COLLAR_DISC_R + 2.8, c.deg);
    cardinalGeom += `<line x1="${fmt(tIn.x)}" y1="${fmt(tIn.y)}" x2="${fmt(tOut.x)}" y2="${fmt(tOut.y)}" stroke="${pal.goldBright}" stroke-width="1.25"/>`;
    cardinalGeom += `<text x="${fmt(pt.x)}" y="${fmt(pt.y + 3.2)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.8" font-weight="600" letter-spacing="0.8" fill="${pal.goldBright}" paint-order="stroke" stroke="${pal.halo}" stroke-width="2.6">${c.lbl}</text>`;
  }
  cardinalGeom += "</g>";

  return `<svg class="guided-collar-svg" viewBox="0 0 ${COLLAR_VIEWBOX_SIZE} ${COLLAR_VIEWBOX_SIZE}" style="overflow:visible" role="img" aria-label="Subtle exterior celestial instrument markings (${esc(mode)})">
  <defs>
    ${defs.join("\n    ")}
  </defs>
  ${renderBaseBrassBezel(pal)}
  ${cardinalGeom}
  ${zodiacWheelGeom}
  ${modeGeom}
  ${offHorizonGeom}
  ${zoomBadgeGeom}
  ${texts.join("\n  ")}
  ${calloutGeom}
</svg>`;
}

function pointToRectDistPx(px, py, rx, ry, w, h) {
  const cx = rx + w * 0.5;
  const cy = ry + h * 0.5;
  const ox = Math.max(0, Math.abs(px - cx) - w * 0.5);
  const oy = Math.max(0, Math.abs(py - cy) - h * 0.5);
  return Math.hypot(ox, oy);
}

function resolveCalloutColor(raw, pal) {
  const acc = String(raw.accent || raw.role || "").toLowerCase();
  if (acc === "cyan" || acc === "live" || acc === "live_planet" || acc === "live_focus" || acc === "blue") {
    return pal.cyan;
  }
  if (acc === "ember" || acc === "retrograde" || acc === "tension") {
    return pal.cinnabar;
  }
  if (acc === "ivory" || acc === "star") {
    return pal.ivory;
  }
  if (acc === "gold" || acc === "natal" || acc === "birth") {
    return pal.goldBright;
  }
  // Infer semantic color-matching from marker glyph/title if accent omitted
  const titleStr = String(raw.title || "");
  if (titleStr.includes("\u25CE") || /\bLIVE\b/i.test(titleStr)) return pal.cyan;
  return pal.goldBright;
}

/**
 * Render museum-grade copperplate pinned callouts directly over the sky aperture (`viewBox 600×600`).
 * Each item: `{ x, y, title, sub?, accent?: "gold"|"cyan"|"ivory"|"ember", dx?, dy?, dot?: boolean, fixedPos?: boolean }`
 * Enforces the HARD outside-circle geometry invariant (`pointToRectDistPx >= PINNED_CALLOUT_MIN_CLEARANCE_PX`)
 * against OWN and ALL neighbor anchors, plus zero pairwise pill overlap and strict aperture containment!
 */
function renderPinnedSkyCallouts(callouts, pal) {
  let out = '<g class="guided-sky-callouts">';
  const placedBoxes = [];

  // Pre-collect all anchored marker centers so no callout pill can cover a neighbor marker ring!
  const markerAnchors = [];
  for (const raw of callouts) {
    if (!raw || !raw.title || raw.fixedPos) continue;
    const ax = clamp(num(raw.x, CX), CX - COLLAR_DISC_R + 10, CX + COLLAR_DISC_R - 10);
    const ay = clamp(num(raw.y, CY), CY - COLLAR_DISC_R + 10, CY + COLLAR_DISC_R - 10);
    markerAnchors.push({ x: ax, y: ay });
  }

  const maxR = COLLAR_DISC_R - 14;
  const isInsideCircle = (cx0, cy0, pillW, pillH) => {
    const halfW = pillW * 0.5;
    const halfH = pillH * 0.5;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      if (Math.hypot(cx0 + sx * halfW - CX, cy0 + sy * halfH - CY) > maxR) return false;
    }
    return true;
  };

  const clampToCircle = (cx0, cy0, pillW, pillH) => {
    const halfW = pillW * 0.5;
    const halfH = pillH * 0.5;
    let nx = cx0;
    let ny = cy0;
    for (let iter = 0; iter < 5; iter++) {
      let worst = 0;
      let wx = 0;
      let wy = 0;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = nx + sx * halfW - CX;
        const py = ny + sy * halfH - CY;
        const d = Math.hypot(px, py);
        if (d > maxR && d > worst) {
          worst = d;
          wx = px;
          wy = py;
        }
      }
      if (worst <= maxR) break;
      const push = (worst - maxR) + 2;
      nx -= (wx / worst) * push;
      ny -= (wy / worst) * push;
    }
    return { x: nx, y: ny };
  };

  const ANG_OFFS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180];
  const EXTRA_DISTS = [0, 14, 30, 48, 68];

  for (const raw of callouts) {
    if (!raw || !raw.title) continue;
    const ax = clamp(num(raw.x, CX), CX - COLLAR_DISC_R + 10, CX + COLLAR_DISC_R - 10);
    const ay = clamp(num(raw.y, CY), CY - COLLAR_DISC_R + 10, CY + COLLAR_DISC_R - 10);
    const title = String(raw.title).trim();
    const sub = raw.sub ? String(raw.sub).trim() : "";
    const col = resolveCalloutColor(raw, pal);

    const pillW = clamp(Math.max(title.length * 6.5, sub.length * 5.6) + 22, 92, 270);
    const pillH = sub ? 32 : 21;

    let pos;
    if (raw.fixedPos) {
      pos = clampToCircle(ax, ay, pillW, pillH);
      for (const prev of placedBoxes) {
        if (Math.abs(pos.x - prev.x) < (pillW + prev.w) * 0.5 + 6 && Math.abs(pos.y - prev.y) < (pillH + prev.h) * 0.5 + 6) {
          const shiftY = pos.y >= prev.y ? (prev.h * 0.5 + pillH * 0.5 + 8) : -(prev.h * 0.5 + pillH * 0.5 + 8);
          pos = clampToCircle(pos.x, prev.y + shiftY, pillW, pillH);
        }
      }
    } else {
      const defDy = toFiniteNumberOrNull(raw.dy) ?? (ay > CY + 50 ? -46 : 46);
      const defDx = toFiniteNumberOrNull(raw.dx) ?? (ax < CX - 75 ? 40 : ax > CX + 75 ? -40 : 0);
      const prefAng = Math.atan2(defDy, defDx);
      const minClr = PINNED_CALLOUT_MIN_CLEARANCE_PX;
      const hw = pillW * 0.5;
      const hh = pillH * 0.5;

      let bestCand = null;
      for (let ri = 0; ri < EXTRA_DISTS.length; ri++) {
        const reqClr = minClr + EXTRA_DISTS[ri];
        for (let ai = 0; ai < ANG_OFFS.length; ai++) {
          const a = prefAng + (ANG_OFFS[ai] * Math.PI) / 180;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const dX = Math.abs(ca) > 1e-4 ? (hw + reqClr) / Math.abs(ca) : Infinity;
          const dY = Math.abs(sa) > 1e-4 ? (hh + reqClr) / Math.abs(sa) : Infinity;
          const dist = Math.min(dX, dY);
          const rawX = ax + dist * ca;
          const rawY = ay + dist * sa;
          const cand = isInsideCircle(rawX, rawY, pillW, pillH)
            ? { x: rawX, y: rawY }
            : clampToCircle(rawX, rawY, pillW, pillH);
          const crx = cand.x - hw;
          const cry = cand.y - hh;

          let penalty = 0;
          for (let mi = 0; mi < markerAnchors.length; mi++) {
            const m = markerAnchors[mi];
            const dM = pointToRectDistPx(m.x, m.y, crx, cry, pillW, pillH);
            if (dM < minClr - 0.5) {
              penalty += 2000 + (minClr - dM) * 80;
            }
          }
          for (let bi = 0; bi < placedBoxes.length; bi++) {
            const prev = placedBoxes[bi];
            const ox = (hw + prev.w * 0.5 + 6) - Math.abs(cand.x - prev.x);
            const oy = (hh + prev.h * 0.5 + 6) - Math.abs(cand.y - prev.y);
            if (ox > 0 && oy > 0) {
              penalty += 1500 + ox * oy;
            }
          }
          const score = penalty + ri * 18 + Math.abs(ANG_OFFS[ai]) * 0.15;
          if (!bestCand || score < bestCand.score) {
            bestCand = { x: cand.x, y: cand.y, score, penalty };
          }
          if (penalty === 0) break;
        }
        if (bestCand && bestCand.penalty === 0) break;
      }
      pos = bestCand ? { x: bestCand.x, y: bestCand.y } : clampToCircle(ax + defDx, ay + defDy, pillW, pillH);
    }

    placedBoxes.push({ x: pos.x, y: pos.y, w: pillW, h: pillH });

    const rx = pos.x - pillW * 0.5;
    const ry = pos.y - pillH * 0.5;

    // Hairline leader line starting strictly OUTSIDE the circular marker (rStart = 11 px) to nearest pill edge!
    if (!raw.fixedPos && raw.leader !== false) {
      const lx = clamp(ax, rx + 8, rx + pillW - 8);
      const ly = ay < ry ? ry : ay > ry + pillH ? ry + pillH : clamp(ay, ry + 4, ry + pillH - 4);
      const dxL = lx - ax;
      const dyL = ly - ay;
      const dist = Math.hypot(dxL, dyL);
      const rStart = 11.0;
      if (dist > rStart + 4) {
        const sx = ax + (dxL / dist) * rStart;
        const sy = ay + (dyL / dist) * rStart;
        out += `<line x1="${fmt(sx)}" y1="${fmt(sy)}" x2="${fmt(lx)}" y2="${fmt(ly)}" stroke="${col}" stroke-width="0.95" stroke-dasharray="2.5 2.2" opacity="0.86"/>`;
        if (raw.dot !== false) {
          out += `<circle cx="${fmt(sx)}" cy="${fmt(sy)}" r="2.0" fill="${col}" stroke="${pal.halo}" stroke-width="0.8"/>`;
        }
      }
    }

    // Boxless archival cartographic callout: zero opaque RPG rectangle covering planets/loops!
    // Keeps invisible geometry bounds `<rect>` for strict clearance audit, paired with crisp haloed ink + fine hairline rule.
    out += `<rect x="${fmt(rx)}" y="${fmt(ry)}" width="${fmt(pillW)}" height="${fmt(pillH)}" rx="3.5" fill="none" fill-opacity="0" stroke="${col}" stroke-width="0" stroke-opacity="0"/>`;
    out += `<line x1="${fmt(rx + 10)}" y1="${fmt(ry + pillH - 1.5)}" x2="${fmt(rx + pillW - 10)}" y2="${fmt(ry + pillH - 1.5)}" stroke="${col}" stroke-width="0.7" opacity="0.55"/>`;
    if (sub) {
      out += `<text x="${fmt(pos.x)}" y="${fmt(ry + 13.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.8" font-weight="600" letter-spacing="0.88" fill="${col}" paint-order="stroke" stroke="${pal.halo}" stroke-width="3.6" stroke-linejoin="round">${esc(title)}</text>`;
      out += `<text x="${fmt(pos.x)}" y="${fmt(ry + 25.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.6" font-style="italic" fill="${pal.ivory}" opacity="0.94" paint-order="stroke" stroke="${pal.halo}" stroke-width="3.0" stroke-linejoin="round">${esc(sub)}</text>`;
    } else {
      out += `<text x="${fmt(pos.x)}" y="${fmt(ry + 14.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.8" font-weight="600" letter-spacing="0.88" fill="${col}" paint-order="stroke" stroke="${pal.halo}" stroke-width="3.6" stroke-linejoin="round">${esc(title)}</text>`;
    }
  }

  out += "</g>";
  return out;
}

const COLLAR_PLANET_GLYPHS = PLANET_GLYPHS;

function isLightHexColor(hex) {
  const raw = String(hex || "").trim().replace(/^#/, "");
  const norm = raw.length === 3
    ? raw.split("").map((c) => c + c).join("")
    : raw.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(norm)) return false;
  const r = parseInt(norm.slice(0, 2), 16);
  const g = parseInt(norm.slice(2, 4), 16);
  const b = parseInt(norm.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
}

/**
 * Render broad planet-colored emissive rim glow arcs + canonical color-coded planet medallions
 * on the exterior instrument bezel whenever any spoken/spotlighted planet sits below the horizon!
 */
function renderOffHorizonRimBeacons(beacons, pal, defs, texts, collarMode = "") {
  let g = '<g class="guided-offhorizon-beacons">';
  const seen = new Set();
  const usedLabelDegs = [];
  const isLightPaper = Boolean(pal && pal.halo && isLightHexColor(pal.halo));
  for (const b of beacons) {
    if (!b) continue;
    const deg = toFiniteNumberOrNull(b.clockDeg);
    if (deg === null) continue;
    const bodyName = String(b.bodyName || b.label || "Planet").trim();
    const dedupeKey = `${bodyName.toLowerCase()}:${Math.round(deg / 4)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const col = b.colorHex || getCanonicalPlanetColor(bodyName, isLightPaper) || pal.cyan;
    const glyph = b.glyph || COLLAR_PLANET_GLYPHS[bodyName] || "\u25CE";
    const role = b.role === "natal" ? "natal" : "live";
    const startA = normDeg(deg - 16);
    const endA = normDeg(deg + 16);

    // Broad layered emissive paint arc along the instrument's circular border
    g += `<path d="${describeArc(CX, CY, COLLAR_DISC_R + 5.0, startA, endA, 1)}" fill="none" stroke="${col}" stroke-width="8.5" stroke-linecap="round" opacity="0.22"/>`;
    g += `<path d="${describeArc(CX, CY, COLLAR_DISC_R + 3.6, normDeg(deg - 12), normDeg(deg + 12), 1)}" fill="none" stroke="${col}" stroke-width="3.4" stroke-linecap="round" opacity="0.54"/>`;
    g += `<path d="${describeArc(CX, CY, COLLAR_DISC_R + 2.0, normDeg(deg - 8), normDeg(deg + 8), 1)}" fill="none" stroke="${col}" stroke-width="1.5" stroke-linecap="round" opacity="0.96"/>`;

    // Inward directional needle pointing cleanly to the planet's ecliptic bearing
    g += renderInwardNeedle(deg, {
      rTip: COLLAR_DISC_R + 0.5,
      rBase: COLLAR_DISC_R + 9.5,
      halfWidth: 3.6,
      fill: col,
      stroke: pal.halo,
    });

    // Place the planet medallion neatly INSIDE the rim when collarMode draws outer triad/sign text right at COLLAR_DISC_R+21,
    // preventing medallion-over-text collisions (`FLAG-S02`)!
    const insideRim = collarMode === "element_triad" || collarMode === "dual_layer";
    const medR = insideRim ? (COLLAR_DISC_R - 17.5) : (COLLAR_DISC_R + 19.5);
    const symPt = polar(CX, CY, medR, deg);
    g += renderPlanetMedallionSvg(bodyName, {
      role,
      size: 20,
      cx: symPt.x,
      cy: symPt.y,
      isLightPaper,
      focused: true,
      inline: true,
    });

    // Curved rim track caption: NEVER double-print "MC MC" (`glyph.toUpperCase() === bodyName.toUpperCase()`)
    // and de-conflict against previously placed beacon labels + 6-o'clock safe zone!
    const signStr = b.sign ? ` · ${String(b.sign).toUpperCase()}` : "";
    const prefix = glyph.trim().toUpperCase() === bodyName.toUpperCase()
      ? bodyName.toUpperCase()
      : `${glyph} ${bodyName.toUpperCase()}`;
    let lblDeg = avoidBottomWhisperZone(toFiniteNumberOrNull(b.labelClockDeg) ?? normDeg(deg + (deg > 180 ? 28 : -28)), 1);
    for (let pass = 0; pass < 6; pass++) {
      let bumped = false;
      for (const prev of usedLabelDegs) {
        const diff = shortestAngDiff(prev, lblDeg);
        if (Math.abs(diff) < 34) {
          lblDeg = avoidBottomWhisperZone(normDeg(prev + (diff >= 0 ? 34 : -34)), 1);
          bumped = true;
        }
      }
      if (!bumped) break;
    }
    usedLabelDegs.push(lblDeg);
    const lbl = addCurvedRimLabel(uid("offhz-lbl"), R_LABEL_OUTER + 5, lblDeg, `${prefix}${signStr} · BELOW HORIZON`, {
      fontSize: 8.8,
      letterSpacing: 0.78,
      fill: col,
      haloColor: pal.halo,
      opacity: 0.95,
    });
    defs.push(lbl.defPath);
    texts.push(lbl.textEl);
  }
  g += "</g>";
  return g;
}

// ---------------------------------------------------------------------------
// 2. Unified In-Circle Mechanical Portals (`viewBox="0 0 400 400"`)
// ---------------------------------------------------------------------------
function renderPlanetaryPacePortal(ctx = {}) {
  const pal = getCollarPalette(ctx.presetId);
  const P_CX = 200;
  const P_CY = 200;
  const bgId = uid("pace-bg");
  const sunGlowId = uid("pace-sun");
  const labelStroke = `paint-order="stroke" stroke="${pal.halo}" stroke-width="4.0" stroke-linejoin="round"`;

  // Continuous time driver: prefer explicit `tSec`, else derive from `phaseFrac`
  const tSec = toFiniteNumberOrNull(ctx.tSec)
    ?? num(ctx.phaseFrac, 0.25) * 18.0;

  const focus = String(ctx.activeFocus || ctx.focus || "both").toLowerCase();
  const focusMoon = focus === "moon";
  const focusOuter = focus === "outer";

  // Calibrated outer 5° / 30° brass rim ticks
  let ticks = "";
  for (let deg = 0; deg < 360; deg += 5) {
    const isMajor = deg % 30 === 0;
    const p0 = polar(P_CX, P_CY, isMajor ? 183 : 187.5, deg);
    const p1 = polar(P_CX, P_CY, 192, deg);
    ticks += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${pal.brass}" stroke-width="${isMajor ? "1.05" : "0.55"}" opacity="${isMajor ? "0.68" : "0.32"}"/>`;
  }

  // Heliocentric angular positions (clock degrees, counter-clockwise orbital motion in top-down North view)
  const degMerc = normDeg(38 - tSec * 98);    // 88d: zips rapidly
  const degVen = normDeg(142 - tSec * 40);    // 225d: brisk
  const degEarth = normDeg(224 - tSec * 22);  // 1yr: steady baseline
  const degMoon = normDeg(40 - tSec * 235);   // ~13.2°/d: whips around Earth!
  const degJup = normDeg(318 - tSec * 4.2);   // 12yr: stately glide
  const degSat = normDeg(62 - tSec * 1.85);   // 29yr: monumental slow sweep

  const rMerc = 38;
  const rVen = 62;
  const rEarth = 93;
  const rMoon = 17.5;
  const rJup = 132;
  const rSat = 164;

  const pMerc = polar(P_CX, P_CY, rMerc, degMerc);
  const pVen = polar(P_CX, P_CY, rVen, degVen);
  const pEarth = polar(P_CX, P_CY, rEarth, degEarth);
  const pMoon = polar(pEarth.x, pEarth.y, rMoon, degMoon);
  const pJup = polar(P_CX, P_CY, rJup, degJup);
  const pSat = polar(P_CX, P_CY, rSat, degSat);

  // Subtle velocity wake arcs (trails behind CCW motion => extending +angle clockwise)
  const wakeMerc = describeArc(P_CX, P_CY, rMerc, degMerc, degMerc + 48, 1);
  const wakeEarth = describeArc(P_CX, P_CY, rEarth, degEarth, degEarth + 22, 1);
  const wakeMoon = describeArc(pEarth.x, pEarth.y, rMoon, degMoon, degMoon + 95, 1);
  const wakeJup = describeArc(P_CX, P_CY, rJup, degJup, degJup + 12, 1);
  const wakeSat = describeArc(P_CX, P_CY, rSat, degSat, degSat + 7, 1);

  // Smart clamped label positions (>= 12px EB Garamond, never clipping circle)
  const mercLblX = clamp(pMerc.x + (pMerc.x >= P_CX ? 12 : -12), 78, 322);
  const mercLblY = clamp(pMerc.y + (pMerc.y >= P_CY ? 16 : -11), 62, 328);
  const moonLblX = clamp(pEarth.x + (pEarth.x >= P_CX ? 26 : -26), 76, 324);
  const moonLblY = clamp(pEarth.y + (pEarth.y >= P_CY ? 28 : -24), 56, 326);
  const jupLblX = clamp(pJup.x + (pJup.x >= P_CX ? -8 : 8), 72, 328);
  const jupLblY = clamp(pJup.y + (pJup.y >= P_CY ? 18 : -13), 56, 324);
  const satLblX = clamp(pSat.x + (pSat.x >= P_CX ? -14 : 14), 76, 324);
  const satLblY = clamp(pSat.y + (pSat.y >= P_CY ? 18 : -14), 52, 322);

  // Subtle baroque 8-ray solar starburst at center
  let sunRays = "";
  for (let i = 0; i < 8; i++) {
    const a = i * 45;
    const rLen = i % 2 === 0 ? 17 : 13.5;
    const tip = polar(P_CX, P_CY, rLen, a);
    sunRays += `<line x1="${P_CX}" y1="${P_CY}" x2="${fmt(tip.x)}" y2="${fmt(tip.y)}" stroke="${pal.goldBright}" stroke-width="${i % 2 === 0 ? "1.1" : "0.75"}" opacity="0.82"/>`;
  }

  return `<svg class="guided-orrery-svg" viewBox="0 0 400 400" role="img" aria-label="Copperplate Solar System and Lunar Pace Orrery showing fast Moon and Mercury versus slow Jupiter and Saturn">
  <defs>
    <radialGradient id="${bgId}" cx="50%" cy="50%" r="52%">
      <stop offset="0%" stop-color="${pal.plateInner}"/>
      <stop offset="72%" stop-color="${pal.plateMid}"/>
      <stop offset="100%" stop-color="${pal.plateOuter}"/>
    </radialGradient>
    <radialGradient id="${sunGlowId}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff6d6" stop-opacity="0.96"/>
      <stop offset="45%" stop-color="${pal.goldBright}" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="${pal.brass}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Copperplate Substrate & Double Brass Rim (centered on 200,200 outer plate!) -->
  <circle cx="200" cy="200" r="199" fill="url(#${bgId})"/>
  <circle cx="200" cy="200" r="196.5" fill="none" stroke="${pal.brass}" stroke-width="1.4" opacity="0.88"/>
  <circle cx="200" cy="200" r="191.5" fill="none" stroke="${pal.brass}" stroke-width="0.65" opacity="0.46"/>
  ${ticks}

  <!-- Concentric Engraved Orbital Tracks -->
  <circle cx="${P_CX}" cy="${P_CY}" r="${rMerc}" fill="none" stroke="${pal.cyan}" stroke-width="0.85" stroke-dasharray="2.5 2.5" opacity="${focusOuter ? "0.35" : "0.66"}"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${rVen}" fill="none" stroke="${pal.brass}" stroke-width="0.7" stroke-dasharray="3 3" opacity="0.38"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${rEarth}" fill="none" stroke="${pal.cyan}" stroke-width="${focusMoon ? "1.35" : "1.0"}" stroke-dasharray="4 3" opacity="${focusMoon ? "0.92" : "0.68"}"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${rJup}" fill="none" stroke="${pal.goldBright}" stroke-width="${focusOuter ? "1.45" : "1.0"}" stroke-dasharray="5 3.5" opacity="${focusOuter ? "0.92" : "0.64"}"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${rSat}" fill="none" stroke="${pal.ivory}" stroke-width="${focusOuter ? "1.4" : "0.95"}" stroke-dasharray="6 4" opacity="${focusOuter ? "0.88" : "0.56"}"/>

  <!-- Velocity Wake Arcs -->
  <path d="${wakeMerc}" fill="none" stroke="${pal.cyan}" stroke-width="1.6" stroke-linecap="round" opacity="0.62"/>
  <path d="${wakeEarth}" fill="none" stroke="${pal.cyan}" stroke-width="1.5" stroke-linecap="round" opacity="0.52"/>
  <path d="${wakeJup}" fill="none" stroke="${pal.goldBright}" stroke-width="2.0" stroke-linecap="round" opacity="0.7"/>
  <path d="${wakeSat}" fill="none" stroke="${pal.ivory}" stroke-width="1.8" stroke-linecap="round" opacity="0.62"/>

  <!-- Heliocentric Sun at Exact Center -->
  <circle cx="${P_CX}" cy="${P_CY}" r="24" fill="url(#${sunGlowId})"/>
  ${sunRays}
  ${renderPlanetMedallionSvg("Sun", { role: "neutral", size: 18, cx: P_CX, cy: P_CY, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", inline: true })}

  <!-- Mercury (88d) -->
  ${renderPlanetMedallionSvg("Mercury", { role: "live", size: 14, cx: pMerc.x, cy: pMerc.y, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", inline: true })}

  <!-- Venus (225d) -->
  ${renderPlanetMedallionSvg("Venus", { role: "live", size: 14, cx: pVen.x, cy: pVen.y, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", inline: true })}

  <!-- Earth (1y) + Rapidly Orbiting Moon Sub-Track (~13°/day) -->
  <circle cx="${fmt(pEarth.x)}" cy="${fmt(pEarth.y)}" r="${rMoon}" fill="${focusMoon ? pal.cyan : "none"}" fill-opacity="${focusMoon ? "0.10" : "0"}" stroke="${pal.cyan}" stroke-width="${focusMoon ? "1.25" : "0.95"}" stroke-dasharray="2.4 2.0" opacity="0.9"/>
  <path d="${wakeMoon}" fill="none" stroke="${pal.cyan}" stroke-width="1.9" stroke-linecap="round" opacity="0.92"/>
  <circle cx="${fmt(pEarth.x)}" cy="${fmt(pEarth.y)}" r="4.6" fill="#59b8e6" stroke="#ffffff" stroke-width="0.95"/>
  ${renderPlanetMedallionSvg("Moon", { role: "live", size: focusMoon ? 17 : 14, cx: pMoon.x, cy: pMoon.y, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", focused: focusMoon, inline: true })}

  <!-- Jupiter (12y) -->
  ${renderPlanetMedallionSvg("Jupiter", { role: "live", size: focusOuter ? 21 : 17, cx: pJup.x, cy: pJup.y, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", focused: focusOuter, inline: true })}

  <!-- Saturn (29y) -->
  ${renderPlanetMedallionSvg("Saturn", { role: "live", size: focusOuter ? 21 : 17, cx: pSat.x, cy: pSat.y, isLightPaper: ctx.presetId === "ARCHIVAL_SUN", focused: focusOuter, inline: true })}

  <!-- Crisp >= 12px EB Garamond Telemetry Labels -->
  <text x="${fmt(mercLblX)}" y="${fmt(mercLblY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.0" font-weight="600" fill="${pal.cyan}" ${labelStroke}>MERCURY · 88d</text>
  <text x="${fmt(moonLblX)}" y="${fmt(moonLblY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.4" font-weight="600" fill="${pal.cyan}" ${labelStroke}>MOON · 13°/d</text>
  <text x="${fmt(jupLblX)}" y="${fmt(jupLblY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.4" font-weight="600" fill="${pal.goldBright}" ${labelStroke}>JUPITER · 12y</text>
  <text x="${fmt(satLblX)}" y="${fmt(satLblY)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.4" font-weight="600" fill="${pal.ivory}" ${labelStroke}>SATURN · 29y</text>

  <!-- Engraved Plate Footer -->
  <text x="${P_CX}" y="353" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.8" font-weight="600" letter-spacing="1.2" fill="${focusMoon ? pal.cyan : pal.goldBright}" ${labelStroke}>${focusMoon ? "FAST MOON · 6–24 HR WEATHER" : focusOuter ? "SLOW GIANTS · MONTHS TO YEARS" : "ORBITAL PACE · INNER VS. OUTER"}</text>
  <text x="${P_CX}" y="370" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.0" font-style="italic" fill="${pal.ivory}" opacity="0.88" ${labelStroke}>Heliocentric Scale · Live Relative Speed</text>
</svg>`;
}

function renderAspectHingePortal(ctx = {}) {
  const pal = getCollarPalette(ctx.presetId);
  const bgId = uid("hinge-bg");
  const labelStroke = `paint-order="stroke" stroke="${pal.halo}" stroke-width="4.2" stroke-linejoin="round"`;

  // =========================================================================
  // MODULE 1 (101) PROGRESSIVE, ZERO-INVERSION GEOCENTRIC SKY COMPASS
  // Center = EARTH (YOU STAND HERE) | 12 o'clock Gold Hand = ◆ BIRTH SUN
  // Clockwise Blue Hand = ◎ LIVE JUPITER (glides smoothly without ever flipping!)
  // =========================================================================
  if (ctx.storyStage) {
    const stage = String(ctx.storyStage).toLowerCase();
    const P_CX = 200;
    const P_CY = 182;
    const R_RIM = 110;
    const sweepFrac = clamp(num(ctx.sweepFrac ?? ctx.phaseFrac, 1), 0, 1);
    // Smooth quadratic ease-in-out so Live Jupiter starts gliding visibly right away!
    const easeF = sweepFrac < 0.5 ? 2 * sweepFrac * sweepFrac : 1 - Math.pow(-2 * sweepFrac + 2, 2) / 2;

    const isConj = stage === "conjunction";
    const isSextile = stage === "sextile";
    const isSquare = stage === "square";
    const isOpp = stage === "opposition";
    const isTrine = stage === "trine";

    const fromAng = num(
      ctx.fromAngleDeg,
      isConj ? 28 : isSextile ? 14 : stage === "blue_arm" ? 14 : stage === "arc_chords" ? 35 : isSquare ? 120 : isOpp ? 90 : 108
    );
    const toAng = num(
      ctx.angleDeg,
      isConj ? 0 : isSextile ? 60 : stage === "blue_arm" ? 35 : isSquare ? 90 : isOpp ? 180 : 120
    );
    const curAng = ["blue_arm", "arc_chords", "conjunction", "sextile", "trine", "square", "opposition"].includes(stage)
      ? (fromAng + (toAng - fromAng) * easeF)
      : toAng;

    const showEarth = stage !== "intro";
    const showGoldArm = ["gold_arm", "blue_arm", "arc_chords", "conjunction", "sextile", "trine", "square", "opposition"].includes(stage);
    const showBlueArm = ["blue_arm", "arc_chords", "conjunction", "sextile", "trine", "square", "opposition"].includes(stage);
    const showArc = ["arc_chords", "conjunction", "sextile", "trine", "square", "opposition"].includes(stage);
    const showChordNotches = stage === "arc_chords";

    const wedgeAccent = isSquare || isOpp ? pal.cinnabar : isConj ? pal.goldBright : pal.cyan;
    const goldLbl = String(ctx.goldLabel || "◆ YOUR BIRTH SUN");
    const blueLbl = String(ctx.blueLabel || "◎ LIVE JUPITER · GROWTH");

    // Gold Hand permanently anchored at 12 o'clock (0°) — NEVER flips or inverts!
    const pSun = polar(P_CX, P_CY, R_RIM, 0);
    const pJup = polar(P_CX, P_CY, R_RIM, curAng);

    // Calibrated 360° brass wheel ticks
    let ticks = "";
    for (let deg = 0; deg < 360; deg += 5) {
      const isMajor = deg % 30 === 0;
      const p0 = polar(P_CX, P_CY, R_RIM, deg);
      const p1 = polar(P_CX, P_CY, isMajor ? R_RIM + 9 : R_RIM + 4.5, deg);
      ticks += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isMajor ? pal.goldBright : pal.brass}" stroke-width="${isMajor ? "1.0" : "0.5"}" opacity="${isMajor ? "0.72" : "0.32"}"/>`;
    }

    // Subtle right-semicircle harmonic chord preview notches during Step 5 Beat 4
    let chordNotches = "";
    if (showChordNotches) {
      for (const [d, lbl, lblDeg] of [[90, "90° (1/4)", 88], [120, "120° (1/3)", 111], [180, "180° (1/2)", 180]]) {
        const pt = polar(P_CX, P_CY, R_RIM, d);
        const ptLbl = polar(P_CX, P_CY, R_RIM + 18, lblDeg);
        const hit = curAng >= d - 3;
        chordNotches += `<circle cx="${fmt(pt.x)}" cy="${fmt(pt.y)}" r="${hit ? "4.0" : "3.2"}" fill="${hit ? pal.cyan : pal.goldBright}" opacity="${hit ? "1" : "0.88"}"/>`;
        if (d !== 180) {
          chordNotches += `<text x="${fmt(ptLbl.x + 5)}" y="${fmt(ptLbl.y + 3)}" text-anchor="start" font-family="${FONT_SERIF}" font-size="9.2" fill="${hit ? pal.cyan : pal.goldBright}" opacity="0.95">${lbl}</text>`;
        }
      }
    }

    // Shaded Aspect Wedge + Protractor Arc + Right-Angle Square + Equilateral Ghost
    let arcGeom = "";
    if (showArc && curAng > 2) {
      const sectorPath = `M ${P_CX} ${P_CY} L ${fmt(pSun.x)} ${fmt(pSun.y)} A ${R_RIM} ${R_RIM} 0 ${curAng > 180 ? 1 : 0} 1 ${fmt(pJup.x)} ${fmt(pJup.y)} Z`;
      const rimArc = describeArc(P_CX, P_CY, R_RIM, 0, curAng, 1);
      const innerArc = describeArc(P_CX, P_CY, 42, 0, curAng, 1);
      arcGeom += `<path d="${sectorPath}" fill="${wedgeAccent}" fill-opacity="0.14"/>`;
      arcGeom += `<path d="${rimArc}" fill="none" stroke="${wedgeAccent}" stroke-width="2.8" stroke-linecap="round"/>`;
      arcGeom += `<path d="${innerArc}" fill="none" stroke="${pal.goldBright}" stroke-width="1.35" opacity="0.92"/>`;

      // Right-angle corner mark ∟ on 90° Square
      if (isSquare && Math.abs(curAng - 90) < 12) {
        const s = 21;
        arcGeom += `<polyline points="${P_CX},${P_CY - s} ${P_CX + s},${P_CY - s} ${P_CX + s},${P_CY}" fill="none" stroke="${pal.goldBright}" stroke-width="1.5"/>`;
      }
      // Subtle equilateral triangle ghost on 120° Trine showing 1/3 of circle
      if (isTrine && Math.abs(curAng - 120) < 12) {
        const p3 = polar(P_CX, P_CY, R_RIM, 240);
        arcGeom += `<polygon points="${fmt(pSun.x)},${fmt(pSun.y)} ${fmt(pJup.x)},${fmt(pJup.y)} ${fmt(p3.x)},${fmt(p3.y)}" fill="none" stroke="${pal.goldBright}" stroke-width="0.9" stroke-dasharray="4 4" opacity="0.45"/>`;
      }
      // Mirror chord on 180° Opposition
      if (isOpp && curAng > 160) {
        arcGeom += `<line x1="${fmt(pSun.x)}" y1="${fmt(pSun.y)}" x2="${fmt(pJup.x)}" y2="${fmt(pJup.y)}" stroke="${pal.cinnabar}" stroke-width="1.4" stroke-dasharray="5 3" opacity="0.72"/>`;
      }
    } else if (isConj && curAng <= 6) {
      arcGeom += `<circle cx="${fmt(pSun.x)}" cy="${fmt(pSun.y)}" r="20" fill="${pal.goldBright}" fill-opacity="0.18" stroke="${pal.cyan}" stroke-width="1.2" stroke-dasharray="3 2.5"/>`;
    }

    // Gold Hand (◆ Birth Planet at 12 o'clock) & Blue Hand (◎ Live Planet)
    const goldPillW = Math.max(158, Math.min(204, Math.round(goldLbl.length * 6.3 + 22)));
    const goldArmGeom = showGoldArm ? `
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pSun.x)}" y2="${fmt(pSun.y)}" stroke="${pal.goldBright}" stroke-width="2.2"/>
      <!-- Gold Diamond Marker matching Step 1! -->
      <circle cx="${fmt(pSun.x)}" cy="${fmt(pSun.y)}" r="12" fill="${pal.goldBright}" fill-opacity="0.22"/>
      <polygon points="${fmt(pSun.x)},${fmt(pSun.y - 8)} ${fmt(pSun.x + 8)},${fmt(pSun.y)} ${fmt(pSun.x)},${fmt(pSun.y + 8)} ${fmt(pSun.x - 8)},${fmt(pSun.y)}" fill="${pal.goldBright}" stroke="#fff8de" stroke-width="1.15"/>
      <!-- Pinned Top Label -->
      <rect x="${fmt(pSun.x - goldPillW * 0.5)}" y="${fmt(pSun.y - 34)}" width="${goldPillW}" height="20" rx="3" fill="${pal.halo}" fill-opacity="0.90" stroke="${pal.goldBright}" stroke-width="0.9"/>
      <text x="${fmt(pSun.x)}" y="${fmt(pSun.y - 20.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.4" font-weight="600" letter-spacing="0.45" fill="${pal.goldBright}">${esc(goldLbl)}</text>
    ` : "";

    // Smart non-colliding pill placement for ◎ LIVE PLANET (generous box padding, 100% inside bezel!)
    const jupPillW = Math.max(148, Math.min(182, Math.round(blueLbl.length * 6.1 + 22)));
    let jupPillX = pJup.x;
    let jupPillY = pJup.y;
    if (isConj || curAng < 20) {
      // 0° Conjunction: place blue pill cleanly to right of 12 o'clock stack, well below top gold pill!
      jupPillX = P_CX + 86;
      jupPillY = pSun.y + 26;
    } else if (curAng < 72) {
      jupPillX = clamp(pJup.x + 18, 248, 304);
      jupPillY = clamp(pJup.y + 34, 124, 260);
    } else if (curAng < 105) {
      jupPillX = clamp(pJup.x - 16, 110, 292);
      jupPillY = pJup.y + 26;
    } else if (curAng < 155) {
      jupPillX = clamp(pJup.x - 18, 110, 282);
      jupPillY = pJup.y + 26;
    } else {
      // 180° bottom: clean pill to the right of bottom node, 100% clear of bezel & footer!
      jupPillX = P_CX + 89;
      jupPillY = pJup.y - 8;
    }

    const blueArmGeom = showBlueArm ? `
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pJup.x)}" y2="${fmt(pJup.y)}" stroke="${pal.cyan}" stroke-width="2.2"/>
      <!-- Glowing Blue Ring Marker matching Step 1! -->
      <circle cx="${fmt(pJup.x)}" cy="${fmt(pJup.y)}" r="13" fill="${pal.cyan}" fill-opacity="0.22"/>
      <circle cx="${fmt(pJup.x)}" cy="${fmt(pJup.y)}" r="8.5" fill="none" stroke="${pal.cyan}" stroke-width="1.6"/>
      <circle cx="${fmt(pJup.x)}" cy="${fmt(pJup.y)}" r="3.6" fill="#ffffff" stroke="${pal.cyan}" stroke-width="1.0"/>
      <!-- Pinned Live Planet Label -->
      <rect x="${fmt(jupPillX - jupPillW * 0.5)}" y="${fmt(jupPillY - 10)}" width="${jupPillW}" height="20" rx="3" fill="${pal.halo}" fill-opacity="0.90" stroke="${pal.cyan}" stroke-width="0.9"/>
      <text x="${fmt(jupPillX)}" y="${fmt(jupPillY + 3.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.2" font-weight="600" letter-spacing="0.4" fill="${pal.cyan}">${esc(blueLbl)}</text>
    ` : "";

    // Interior Angle Callout Badge cleanly placed along the bisector (guaranteed non-overlapping at all angles!)
    let angleBadgeGeom = "";
    if (showArc) {
      const bisDeg = isConj ? 36 : curAng * 0.5;
      const bPt = isConj
        ? { x: P_CX + 78, y: P_CY - 22 }
        : curAng < 48
          ? { x: P_CX + 46, y: P_CY - 18 }
          : curAng < 75
            ? polar(P_CX, P_CY, 54, bisDeg)
            : polar(P_CX, P_CY, 64, bisDeg);
      const degStr = `${Math.round(curAng)}°`;
      const tagStr = stage === "arc_chords" ? `${degStr} · ASPECT`
        : isConj ? `${degStr} CONJUNCTION`
        : isSextile ? "60° SEXTILE"
        : isTrine ? "120° TRINE"
        : isSquare ? "90° SQUARE"
        : isOpp ? "180° OPPOSITION"
        : degStr;
      const bW = Math.max(92, Math.round(tagStr.length * 6.4 + 18));
      angleBadgeGeom = `
        <rect x="${fmt(bPt.x - bW * 0.5)}" y="${fmt(bPt.y - 10)}" width="${bW}" height="20" rx="3" fill="${pal.halo}" fill-opacity="0.90" stroke="${wedgeAccent}" stroke-width="0.85"/>
        <text x="${fmt(bPt.x)}" y="${fmt(bPt.y + 3.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.6" font-weight="600" letter-spacing="0.55" fill="${wedgeAccent}">${esc(tagStr)}</text>
      `;
    }

    // Center Earth Pivot + Unmistakable Label ("EARTH · YOU STAND HERE")
    const earthLabelX = showBlueArm && isOpp ? P_CX - 76 : P_CX - 72;
    const earthLabelY = P_CY;
    const earthGeom = `
      <circle cx="${P_CX}" cy="${P_CY}" r="${showEarth ? "16" : "12"}" fill="${pal.cyan}" fill-opacity="${showEarth ? "0.20" : "0.08"}"/>
      <circle cx="${P_CX}" cy="${P_CY}" r="10" fill="${pal.plateMid}" stroke="${showEarth ? pal.cyan : pal.brass}" stroke-width="1.5"/>
      <line x1="${P_CX - 10}" y1="${P_CY}" x2="${P_CX + 10}" y2="${P_CY}" stroke="${showEarth ? pal.cyan : pal.brass}" stroke-width="1.0" opacity="0.9"/>
      <line x1="${P_CX}" y1="${P_CY - 10}" x2="${P_CX}" y2="${P_CY + 10}" stroke="${showEarth ? pal.cyan : pal.brass}" stroke-width="1.0" opacity="0.9"/>
      <circle cx="${P_CX}" cy="${P_CY}" r="2.2" fill="${pal.goldBright}"/>
      ${showEarth ? `
        <line x1="${P_CX - 12}" y1="${P_CY}" x2="${earthLabelX + 46}" y2="${earthLabelY}" stroke="${pal.ivory}" stroke-width="0.8" stroke-dasharray="2 2" opacity="0.75"/>
        <rect x="${earthLabelX - 58}" y="${earthLabelY - 14}" width="104" height="28" rx="3" fill="${pal.halo}" fill-opacity="0.9" stroke="${pal.ivory}" stroke-width="0.85" stroke-opacity="0.75"/>
        <text x="${earthLabelX - 6}" y="${earthLabelY - 2}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.6" font-weight="600" letter-spacing="0.75" fill="${pal.ivory}">EARTH</text>
        <text x="${earthLabelX - 6}" y="${earthLabelY + 9.5}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="8.6" font-style="italic" fill="${pal.goldBright}">You stand here</text>
      ` : ""}
    `;

    const footTitle = ctx.footTitle || ctx.formulaText || (
      stage === "intro" ? "ASPECT · LIVE PLANET MEETS BIRTH SPOT"
        : stage === "earth" ? "CENTER PIVOT · EARTH (YOUR VIEW)"
        : stage === "gold_arm" ? "GOLD HAND · YOUR BIRTH SUN"
        : stage === "blue_arm" ? "BLUE HAND · TONIGHT'S LIVE JUPITER"
        : stage === "arc_chords" ? "LIVE JUPITER GLIDING · 3 KEY CHORDS"
        : isConj ? "0° CONJUNCTION · SAME DEGREE SPOTLIGHT"
        : isSextile ? "60° SEXTILE · FRIENDLY GREEN LIGHT (1/6)"
        : isTrine ? "120° TRINE · EASY TAILWIND (1/3)"
        : isSquare ? "90° SQUARE · ACTION SPARK (1/4)"
        : isOpp ? "180° OPPOSITION · BALANCE (1/2)"
        : "SKY COMPASS · GEOCENTRIC ASPECT"
    );
    const footSub = ctx.footSub || (
      stage === "intro" ? "Showing whether two planets team up or tug"
        : stage === "earth" ? "Every sky angle is measured from your view on Earth"
        : stage === "gold_arm" ? "Frozen gold diamond locked at 12 o'clock on your birth sky"
        : stage === "blue_arm" ? "Moving blue ring bringing growth & momentum"
        : stage === "arc_chords" ? "Watch Jupiter glide across the key harmonic angles"
        : isConj ? "Two planets stack together into one focused beam"
        : isSextile ? "An easy doorway open whenever you step through"
        : isTrine ? "Confidence flows and doors open easily"
        : isSquare ? "Restless corner tension pushing you to act"
        : isOpp ? "Tug-of-war balancing ambition and limits"
        : "Measured from Earth at exact center"
    );

    return `<svg class="guided-orrery-svg" viewBox="0 0 400 400" role="img" aria-label="101 Geocentric Sky Compass centered on Earth (${esc(footTitle)})">
  <defs>
    <radialGradient id="${bgId}" cx="50%" cy="50%" r="52%">
      <stop offset="0%" stop-color="${pal.plateInner}"/>
      <stop offset="72%" stop-color="${pal.plateMid}"/>
      <stop offset="100%" stop-color="${pal.plateOuter}"/>
    </radialGradient>
  </defs>
  <circle cx="200" cy="200" r="199" fill="url(#${bgId})"/>
  <circle cx="200" cy="200" r="196.5" fill="none" stroke="${pal.brass}" stroke-width="1.4" opacity="0.88"/>
  <circle cx="200" cy="200" r="191.5" fill="none" stroke="${pal.brass}" stroke-width="0.65" opacity="0.46"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${R_RIM}" fill="none" stroke="${pal.brass}" stroke-width="1.3" opacity="0.80"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${R_RIM - 5.5}" fill="none" stroke="${pal.brass}" stroke-width="0.5" stroke-dasharray="2 3" opacity="0.40"/>
  ${ticks}
  ${chordNotches}
  ${arcGeom}
  ${goldArmGeom}
  ${blueArmGeom}
  ${angleBadgeGeom}
  ${earthGeom}
  <text x="200" y="336" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.6" font-weight="600" letter-spacing="0.6" fill="${isSquare || isOpp ? pal.cinnabar : pal.goldBright}" ${labelStroke}>${esc(footTitle)}</text>
  <text x="200" y="352" text-anchor="middle" font-family="${FONT_SERIF}" font-size="9.8" font-style="italic" fill="${pal.ivory}" opacity="0.92" ${labelStroke}>${esc(footSub)}</text>
</svg>`;
  }

  const P_CX = 200;
  const P_CY = 184;
  const R_RIM = 128;

  const targetAng = clamp(num(ctx.angleDeg, 60), 0, 180);
  const sweepFrac = clamp(num(ctx.sweepFrac ?? ctx.phaseFrac, 1), 0, 1);
  const easeF = easeInOutCubic(sweepFrac);
  const startDeg = normDeg(ctx.startAngleDeg ?? 315);

  const isConjunction = targetAng < 1;
  const isTension = Math.round(targetAng) === 90 || Math.round(targetAng) === 180;
  const accent = isTension ? pal.cinnabar : pal.cyan;

  // For 0° Conjunction, smoothly converge planets from ±14° separation into exact unison!
  const angA = isConjunction ? normDeg(startDeg - (1 - easeF) * 16) : startDeg;
  const curSpan = isConjunction ? (1 - easeF) * 32 : targetAng * easeF;
  const angB = isConjunction ? normDeg(startDeg + (1 - easeF) * 16) : normDeg(startDeg + curSpan);

  const pA = polar(P_CX, P_CY, R_RIM, angA);
  const pB = polar(P_CX, P_CY, R_RIM, angB);

  // Calibrated 360° brass ecliptic rim ticks + cardinal degree numerals (raised P_CY=184, R_RIM=128 clears footer cleanly!)
  let ticks = "";
  for (let deg = 0; deg < 360; deg += 5) {
    const isMajor = deg % 30 === 0;
    const p0 = polar(P_CX, P_CY, R_RIM, deg);
    const p1 = polar(P_CX, P_CY, isMajor ? R_RIM + 11 : R_RIM + 5.5, deg);
    ticks += `<line x1="${fmt(p0.x)}" y1="${fmt(p0.y)}" x2="${fmt(p1.x)}" y2="${fmt(p1.y)}" stroke="${isMajor ? pal.goldBright : pal.brass}" stroke-width="${isMajor ? "1.1" : "0.55"}" opacity="${isMajor ? "0.78" : "0.36"}"/>`;
  }

  let degNums = "";
  for (const d of [0, 60, 90, 120, 180, 240, 270, 300]) {
    if (isConjunction && d === 0) continue; // Keep 0° glowing unison ring 100% clear of rim numerals
    const screenDeg = normDeg(startDeg + d);
    if (screenDeg >= 150 && screenDeg <= 210) continue; // Keep bottom caption clearance band 100% unobstructed
    const pt = polar(P_CX, P_CY, R_RIM + 21, screenDeg);
    degNums += `<text x="${fmt(pt.x)}" y="${fmt(pt.y + 3.5)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="10.0" fill="${pal.goldMuted}" opacity="0.82">${d}°</text>`;
  }

  // Geometric sector, protractor arc, caliper arms, and chord
  let hingeGeom = "";
  if (isConjunction) {
    const pMerged = polar(P_CX, P_CY, R_RIM, startDeg);
    const unisonGlow = clamp(easeF, 0, 1);
    hingeGeom += `
      <!-- Converging Caliper Arms into Unified Radial Sightline -->
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pA.x)}" y2="${fmt(pA.y)}" stroke="${pal.goldBright}" stroke-width="1.6" opacity="0.88"/>
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pB.x)}" y2="${fmt(pB.y)}" stroke="${pal.cyan}" stroke-width="1.6" opacity="0.88"/>
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pMerged.x)}" y2="${fmt(pMerged.y)}" stroke="${pal.goldBright}" stroke-width="${fmt(1.2 + unisonGlow * 2.2)}" stroke-dasharray="5 3" opacity="${fmt(0.35 + unisonGlow * 0.65)}"/>
      <circle cx="${fmt(pMerged.x)}" cy="${fmt(pMerged.y)}" r="${fmt(10 + unisonGlow * 10)}" fill="${pal.goldBright}" fill-opacity="${fmt(0.08 + unisonGlow * 0.18)}" stroke="${pal.goldBright}" stroke-width="1.2" opacity="${fmt(unisonGlow)}"/>
    `;
  } else {
    const sectorPath = curSpan > 0.5
      ? `M ${P_CX} ${P_CY} L ${fmt(pA.x)} ${fmt(pA.y)} A ${R_RIM} ${R_RIM} 0 ${curSpan > 180 ? 1 : 0} 1 ${fmt(pB.x)} ${fmt(pB.y)} Z`
      : "";
    const rimArc = curSpan > 0.5 ? describeArc(P_CX, P_CY, R_RIM, angA, angA + curSpan, 1) : "";
    const innerArc = curSpan > 0.5 ? describeArc(P_CX, P_CY, 54, angA, angA + curSpan, 1) : "";

    // Crisp right-angle brass square symbol at 90°
    let rightAngleMark = "";
    if (Math.round(targetAng) === 90 && curSpan > 82) {
      const rSq = 28;
      const qA = polar(P_CX, P_CY, rSq, angA);
      const qB = polar(P_CX, P_CY, rSq, angB);
      const qMid = { x: qA.x + (qB.x - P_CX), y: qA.y + (qB.y - P_CY) };
      rightAngleMark = `<polyline points="${fmt(qA.x)},${fmt(qA.y)} ${fmt(qMid.x)},${fmt(qMid.y)} ${fmt(qB.x)},${fmt(qB.y)}" fill="none" stroke="${pal.goldBright}" stroke-width="1.45"/>`;
    }

    const chordEl = Math.round(targetAng) >= 90 && curSpan > 20
      ? `<line x1="${fmt(pA.x)}" y1="${fmt(pA.y)}" x2="${fmt(pB.x)}" y2="${fmt(pB.y)}" stroke="${accent}" stroke-width="1.35" stroke-dasharray="4.5 3" opacity="0.82"/>`
      : "";

    hingeGeom += `
      ${sectorPath ? `<path d="${sectorPath}" fill="${accent}" fill-opacity="0.14"/>` : ""}
      ${rimArc ? `<path d="${rimArc}" fill="none" stroke="${accent}" stroke-width="3.0" stroke-linecap="round"/>` : ""}
      ${innerArc ? `<path d="${innerArc}" fill="none" stroke="${pal.goldBright}" stroke-width="1.45" opacity="0.92"/>` : ""}
      ${rightAngleMark}
      ${chordEl}
      <!-- Machined Brass Caliper Arms From Earth Center -->
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pA.x)}" y2="${fmt(pA.y)}" stroke="${pal.goldBright}" stroke-width="2.1"/>
      <line x1="${P_CX}" y1="${P_CY}" x2="${fmt(pB.x)}" y2="${fmt(pB.y)}" stroke="${accent}" stroke-width="2.1"/>
    `;
  }

  // Angle badge placed cleanly along the interior bisector (animates honestly 32° -> 0° during Conjunction convergence!)
  const bisectorDeg = isConjunction ? startDeg : normDeg(angA + curSpan * 0.5);
  const badgePt = polar(P_CX, P_CY, isConjunction ? 74 : 70, bisectorDeg);
  const degReadout = `${Math.round(curSpan)}°`;

  const titleTxt = ctx.formulaText || aspectFormulaLabel(targetAng, ctx.aspectName);
  const subtitleTxt = isConjunction
    ? "Two Planets · One Sightline From Earth"
    : Math.round(targetAng) === 60
      ? "Measured From Earth · 1/6 of the Wheel"
      : Math.round(targetAng) === 90
        ? "Right-Angle Tension · 1/4 of the Wheel"
        : Math.round(targetAng) === 120
          ? "Equilateral Harmony · 1/3 of the Wheel"
          : Math.round(targetAng) === 180
            ? "Full Diameter Polarity Across Earth"
            : "True Geocentric Angle From Earth";

  return `<svg class="guided-orrery-svg" viewBox="0 0 400 400" role="img" aria-label="Geocentric Aspect Hinge mechanical diagram centered on Earth (${esc(titleTxt)})">
  <defs>
    <radialGradient id="${bgId}" cx="50%" cy="50%" r="52%">
      <stop offset="0%" stop-color="${pal.plateInner}"/>
      <stop offset="72%" stop-color="${pal.plateMid}"/>
      <stop offset="100%" stop-color="${pal.plateOuter}"/>
    </radialGradient>
  </defs>

  <!-- Copperplate Substrate & Double Brass Rim (centered on 200,200 outer plate!) -->
  <circle cx="200" cy="200" r="199" fill="url(#${bgId})"/>
  <circle cx="200" cy="200" r="196.5" fill="none" stroke="${pal.brass}" stroke-width="1.4" opacity="0.88"/>
  <circle cx="200" cy="200" r="191.5" fill="none" stroke="${pal.brass}" stroke-width="0.65" opacity="0.46"/>

  <!-- Calibrated 360° Brass Ecliptic Track -->
  <circle cx="${P_CX}" cy="${P_CY}" r="${R_RIM}" fill="none" stroke="${pal.brass}" stroke-width="1.35" opacity="0.82"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="${R_RIM - 6}" fill="none" stroke="${pal.brass}" stroke-width="0.55" stroke-dasharray="2 3" opacity="0.42"/>
  ${ticks}
  ${degNums}

  <!-- Caliper Arms, Protractor Arc & Aspect Geometry -->
  ${hingeGeom}

  <!-- Luminous Rim Planets -->
  <circle cx="${fmt(pA.x)}" cy="${fmt(pA.y)}" r="11" fill="${pal.goldBright}" fill-opacity="0.24"/>
  <circle cx="${fmt(pA.x)}" cy="${fmt(pA.y)}" r="5.6" fill="${pal.goldBright}" stroke="#fff8de" stroke-width="1.15"/>
  <circle cx="${fmt(pB.x)}" cy="${fmt(pB.y)}" r="11" fill="${accent}" fill-opacity="0.26"/>
  <circle cx="${fmt(pB.x)}" cy="${fmt(pB.y)}" r="5.6" fill="${accent}" stroke="#ffffff" stroke-width="1.15"/>

  <!-- Interior Caliper Angle Readout -->
  <text x="${fmt(badgePt.x)}" y="${fmt(badgePt.y + 4)}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="14.0" font-weight="600" fill="${isConjunction ? pal.goldBright : accent}" ${labelStroke}>${degReadout}</text>

  <!-- Engraved Geocentric Earth Hinge at Exact Center (Pure Vector ⊕ Emblem) -->
  <circle cx="${P_CX}" cy="${P_CY}" r="15.5" fill="${pal.cyan}" fill-opacity="0.16"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="10.2" fill="${pal.plateMid}" stroke="${pal.cyan}" stroke-width="1.5"/>
  <line x1="${P_CX - 10.2}" y1="${P_CY}" x2="${P_CX + 10.2}" y2="${P_CY}" stroke="${pal.cyan}" stroke-width="1.05" opacity="0.9"/>
  <line x1="${P_CX}" y1="${P_CY - 10.2}" x2="${P_CX}" y2="${P_CY + 10.2}" stroke="${pal.cyan}" stroke-width="1.05" opacity="0.9"/>
  <circle cx="${P_CX}" cy="${P_CY}" r="2.2" fill="${pal.goldBright}"/>
  <text x="${P_CX}" y="${P_CY + 27}" text-anchor="middle" font-family="${FONT_SERIF}" font-size="12.2" font-weight="600" letter-spacing="1.1" fill="${pal.ivory}" ${labelStroke}>EARTH · VANTAGE POINT</text>

  <!-- Engraved Formula & Mechanic Caption -->
  <text x="200" y="348" text-anchor="middle" font-family="${FONT_SERIF}" font-size="13.0" font-weight="600" letter-spacing="1.0" fill="${isConjunction ? pal.goldBright : accent}" ${labelStroke}>${esc(titleTxt)}</text>
  <text x="200" y="364" text-anchor="middle" font-family="${FONT_SERIF}" font-size="11.0" font-style="italic" fill="${pal.ivory}" opacity="0.92" ${labelStroke}>${esc(subtitleTxt)}</text>
</svg>`;
}

/**
 * Primary Export: Unified In-Circle Mechanical Portal Renderer (`viewBox="0 0 400 400"`).
 * Supports `"planetary_pace"`, `"aspect_hinge"`, and `"retrograde"`.
 */
export function renderInCircleMechanicalPortal(kind, ctx = {}) {
  const k = String(kind || "").toLowerCase();
  switch (k) {
    case "planetary_pace":
    case "planetary_pace_orrery":
      return renderPlanetaryPacePortal(ctx);
    case "aspect_hinge":
    case "aspect_hinge_orrery":
      return renderAspectHingePortal(ctx);
    case "retrograde":
    case "retrograde_orrery":
      return renderInCircleRetrogradeOrrery(
        ctx.u ?? ctx.phaseFrac ?? 0.5,
        {
          stepMode: ctx.stepMode || ctx.phase || "overtake",
          presetId: ctx.presetId,
          planetName: ctx.planetName || "Jupiter",
          signName: ctx.signName || "Cancer",
          isInferiorPlanet: Boolean(ctx.isInferiorPlanet),
        }
      );
    default:
      return "";
  }
}
