/**
 * Map of the Heavens — Dynamic 1850 Cartographic Frame & Typography Layout Specs
 * ==============================================================================
 * Pure-math, zero-DOM module (runs identically in Node tests and WebGL browser).
 *
 * Enforces hard cartographic gates from `prints/ARTWORK_PRESENTATION_GATE.md`,
 * `prints/CARTOGRAPHIC_LABELING.md`, and `scripts/celestial_layout_engine.py`:
 *   - Equal-inset mitered double neatline: 17.5 mm outer (0.90 mm stroke),
 *     20.3 mm inner (0.35 mm stroke) — 0.000 mm asymmetry across all 4 sides.
 *   - Double circular horizon rim: r = 0.1710 m inner (0.65 mm), r = 0.1738 m outer (0.45 mm).
 *   - 72 horizon azimuth ticks (5° minor, 15° major) + 20 outer 15° italic numerals.
 *   - Exact mirror-symmetrical arched rim header around 90° (`0.000°` error).
 *   - 4 curved horizon cardinals (NORTH/EAST/SOUTH/WEST HORIZON).
 *   - Bottom-left `STARS VISIBLE` 5-row legend with live counts & 3D star glyph anchors.
 *   - Bottom-right 5-line colophon with genuine U+02BB ʻokina (`MAUI, HAWAIʻI`).
 *   - Exact 3D beveled strip geometry builders (mitered rectangles, circular rings,
 *     radial ticks, Zenith crosshair reticle) with per-vertex `entityIndex`.
 */

import {
  SHEET,
  STAR_TIERS,
  ENTITY_SLOTS,
  MAUI_BENCHMARK,
} from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";

// ---------------------------------------------------------------------------
// Exact EB Garamond (OFL) Glyph Advance Tables (em units, parsed from hmtx/cmap
// of prints/assets/fonts/EBGaramond.ttf & EBGaramond-Italic.ttf; U+02BB verified)
// ---------------------------------------------------------------------------
export const EB_GARAMOND_ADV_REGULAR = Object.freeze({
  A: 0.692, B: 0.587, C: 0.710, D: 0.754, E: 0.564, F: 0.512, G: 0.729,
  H: 0.810, I: 0.340, J: 0.340, K: 0.681, L: 0.584, M: 0.901, N: 0.792,
  O: 0.763, P: 0.552, Q: 0.763, R: 0.713, S: 0.465, T: 0.670, U: 0.738,
  V: 0.672, W: 0.916, X: 0.707, Y: 0.578, Z: 0.603,
  a: 0.399, b: 0.515, c: 0.407, d: 0.506, e: 0.390, f: 0.318, g: 0.435,
  h: 0.515, i: 0.245, j: 0.226, k: 0.469, l: 0.240, m: 0.778, n: 0.528,
  o: 0.495, p: 0.519, q: 0.522, r: 0.334, s: 0.323, t: 0.314, u: 0.527,
  v: 0.438, w: 0.685, x: 0.430, y: 0.438, z: 0.377,
  0: 0.480, 1: 0.480, 2: 0.480, 3: 0.480, 4: 0.480,
  5: 0.480, 6: 0.480, 7: 0.480, 8: 0.480, 9: 0.480,
  " ": 0.200, ".": 0.230, ",": 0.230, "-": 0.274, ":": 0.230,
  "\u00b7": 0.200, "\u00b0": 0.290, "\u2032": 0.178, "'": 0.200,
  "\"": 0.330, "(": 0.315, ")": 0.315, "%": 0.650, "\u02bb": 0.200,
  "\u00d6": 0.763, "\u00f6": 0.495, "\u00c4": 0.692, "\u00dc": 0.738,
  "\u2609": 0.86, "\u263d": 0.78, "\u263f": 0.76, "\u2640": 0.76,
  "\u2642": 0.80, "\u2643": 0.82, "\u2644": 0.78, "\u2645": 0.82,
  "\u2646": 0.82, "\u2647": 0.82, "\u260a": 0.82, "\u260b": 0.82,
  "\u211e": 0.84, "\u25c6": 0.82,
  "\u2648": 0.84, "\u2649": 0.84, "\u264a": 0.84, "\u264b": 0.84,
  "\u264c": 0.84, "\u264d": 0.86, "\u264e": 0.86, "\u264f": 0.86,
  "\u2650": 0.84, "\u2651": 0.86, "\u2652": 0.86, "\u2653": 0.84,
});

export const EB_GARAMOND_ADV_ITALIC = Object.freeze({
  A: 0.658, B: 0.572, C: 0.631, D: 0.752, E: 0.576, F: 0.509, G: 0.687,
  H: 0.751, I: 0.362, J: 0.293, K: 0.699, L: 0.583, M: 0.991, N: 0.771,
  O: 0.694, P: 0.566, Q: 0.694, R: 0.687, S: 0.467, T: 0.622, U: 0.700,
  V: 0.683, W: 1.067, X: 0.633, Y: 0.575, Z: 0.635,
  a: 0.491, b: 0.449, c: 0.313, d: 0.516, e: 0.341, f: 0.321, g: 0.415,
  h: 0.488, i: 0.294, j: 0.259, k: 0.455, l: 0.286, m: 0.789, n: 0.527,
  o: 0.380, p: 0.439, q: 0.473, r: 0.379, s: 0.276, t: 0.292, u: 0.509,
  v: 0.410, w: 0.623, x: 0.438, y: 0.405, z: 0.407,
  0: 0.480, 1: 0.480, 2: 0.480, 3: 0.480, 4: 0.480,
  5: 0.480, 6: 0.480, 7: 0.480, 8: 0.480, 9: 0.480,
  " ": 0.200, ".": 0.215, ",": 0.215, "-": 0.268, ":": 0.215,
  "\u00b7": 0.201, "\u00b0": 0.290, "\u2032": 0.140, "'": 0.200,
  "\"": 0.330, "(": 0.308, ")": 0.309, "%": 0.644, "\u02bb": 0.200,
  "\u00d6": 0.694, "\u00f6": 0.380, "\u00c4": 0.658, "\u00dc": 0.700,
  "\u2609": 0.84, "\u263d": 0.76, "\u263f": 0.74, "\u2640": 0.74,
  "\u2642": 0.78, "\u2643": 0.80, "\u2644": 0.76, "\u2645": 0.82,
  "\u2646": 0.82, "\u2647": 0.82, "\u260a": 0.82, "\u260b": 0.82,
  "\u211e": 0.82, "\u25c6": 0.80,
  "\u2648": 0.82, "\u2649": 0.82, "\u264a": 0.82, "\u264b": 0.82,
  "\u264c": 0.82, "\u264d": 0.84, "\u264e": 0.84, "\u264f": 0.84,
  "\u2650": 0.82, "\u2651": 0.84, "\u2652": 0.84, "\u2653": 0.82,
});

export function charAdvancesM(text, sizeMm, style = "regular") {
  const table = style === "italic" ? EB_GARAMOND_ADV_ITALIC : EB_GARAMOND_ADV_REGULAR;
  const emM = sizeMm * 0.001;
  const out = new Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const advEm = table[ch] !== undefined ? table[ch] : (ch === ch.toUpperCase() ? 0.65 : 0.45);
    out[i] = advEm * emM;
  }
  return out;
}

export function measureTextM(text, sizeMm, style = "regular", trackingEm = 0.0) {
  const capHM = sizeMm * 0.001 * 0.72;
  if (!text || text.length === 0) {
    return { widthM: 0.0, heightM: capHM };
  }
  const advs = charAdvancesM(text, sizeMm, style);
  let rawW = 0.0;
  for (let i = 0; i < advs.length; i++) rawW += advs[i];
  const widthM = rawW + Math.max(0, text.length - 1) * (trackingEm * sizeMm * 0.001);
  return { widthM, heightM: capHM };
}

// ---------------------------------------------------------------------------
// Formatting Helpers (Date Header, DMS Coords, LST HMS, Okina Preservation)
// ---------------------------------------------------------------------------
const MONTH_NAMES = Object.freeze([
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
]);

function ordinalSuffix(day) {
  const d = Math.abs(Math.trunc(day));
  const mod100 = d % 100;
  if (mod100 >= 11 && mod100 <= 13) return "TH";
  switch (d % 10) {
    case 1: return "ST";
    case 2: return "ND";
    case 3: return "RD";
    default: return "TH";
  }
}

/**
 * Formats dateStr ("2026-12-13"), timeStr ("21:11:15"), tzLabel ("HST")
 * into "DECEMBER 13TH, 2026  ·  21:11 HST".
 */
export function formatDateHeader(dateStr, timeStr, tzLabel = "UTC") {
  const rawDate = String(dateStr ?? "").trim();
  if (rawDate === "\u2014" || rawDate === "-") {
    return "\u2014";
  }
  const dParts = String(dateStr || MAUI_BENCHMARK.dateStr).split("-").map(Number);
  const year = dParts[0] || 2026;
  const monthIdx = Math.max(0, Math.min(11, (dParts[1] || 12) - 1));
  const day = dParts[2] || 13;
  const tParts = String(timeStr || MAUI_BENCHMARK.timeStr).split(":");
  const hh = String(tParts[0] || "21").padStart(2, "0");
  const mm = String(tParts[1] || "11").padStart(2, "0");
  const tz = String(tzLabel || "HST").toUpperCase();
  return `${MONTH_NAMES[monthIdx]} ${day}${ordinalSuffix(day)}, ${year}  \u00b7  ${hh}:${mm} ${tz}`;
}

export function formatDmsCoords(latDeg, lonDeg) {
  const latAbs = Math.abs(latDeg);
  let latD = Math.floor(latAbs);
  let latM = Math.round((latAbs - latD) * 60.0);
  if (latM === 60) { latD += 1; latM = 0; }

  const lonAbs = Math.abs(lonDeg);
  let lonD = Math.floor(lonAbs);
  let lonM = Math.round((lonAbs - lonD) * 60.0);
  if (lonM === 60) { lonD += 1; lonM = 0; }

  const ns = latDeg >= 0 ? "N" : "S";
  const ew = lonDeg >= 0 ? "E" : "W";
  return `${latD}\u00b0 ${String(latM).padStart(2, "0")}' ${ns}  \u00b7  ${lonD}\u00b0 ${String(lonM).padStart(2, "0")}' ${ew}`;
}

export function formatLstHms(lstDeg) {
  const validLst = toFiniteNumberOrNull(lstDeg);
  if (validLst === null) return "--h --m";
  const norm = ((validLst % 360) + 360) % 360;
  let totalMin = Math.round((norm / 15.0) * 60.0) % (24 * 60);
  if (totalMin < 0) totalMin += 24 * 60;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
}

function wrapAngle180(deg) {
  let a = deg % 360.0;
  if (a <= -180.0) a += 360.0;
  if (a > 180.0) a -= 360.0;
  return a;
}

function round6(v) {
  return Math.round(v * 1e6) / 1e6;
}

function round4(v) {
  return Math.round(v * 1e4) / 1e4;
}

function round3(v) {
  return Math.round(v * 1e3) / 1e3;
}

// ---------------------------------------------------------------------------
// Exact Symmetrical Curved-Arc Text Specification Solver
// ---------------------------------------------------------------------------
export function buildArcTextSpec({
  id = "",
  text,
  centerXM = SHEET.discCxM,
  centerYM = SHEET.discCyM,
  radiusM,
  midAngleDeg,
  sizeMm,
  tracking = 0.16,
  clockwise = true,
  fontStyle = "regular",
  opacity = 1.0,
  targetSpanDeg = null,
  entityIndex = ENTITY_SLOTS.BACKGROUND,
}) {
  let effectiveSizeMm = sizeMm;
  let advs = charAdvancesM(text, effectiveSizeMm, fontStyle);
  let rawLenM = 0.0;
  for (let i = 0; i < advs.length; i++) rawLenM += advs[i];

  let trackM = 0.0;
  let solvedTracking = tracking;

  if (targetSpanDeg !== null && targetSpanDeg !== undefined && text.length > 1) {
    const targetLenM = radiusM * (targetSpanDeg * Math.PI / 180.0);
    if (rawLenM > targetLenM && rawLenM > 1e-9) {
      // Scale sizeMm slightly if an unusually long location name exceeds the arc span,
      // guaranteeing exact 0.000° mirror symmetry without collapsing kerning.
      const scale = (targetLenM * 0.96) / rawLenM;
      effectiveSizeMm = sizeMm * scale;
      advs = charAdvancesM(text, effectiveSizeMm, fontStyle);
      rawLenM = 0.0;
      for (let i = 0; i < advs.length; i++) rawLenM += advs[i];
    }
    trackM = Math.max(0.0, (targetLenM - rawLenM) / (text.length - 1));
    solvedTracking = trackM / (effectiveSizeMm * 0.001);
  } else {
    trackM = (effectiveSizeMm * 0.001) * tracking;
  }

  const totalLenM = rawLenM + trackM * Math.max(0, text.length - 1);
  const halfSpanDeg = ((totalLenM / 2.0) / radiusM) * (180.0 / Math.PI);

  const startAngleDeg = clockwise ? (midAngleDeg + halfSpanDeg) : (midAngleDeg - halfSpanDeg);
  const endAngleDeg = clockwise ? (midAngleDeg - halfSpanDeg) : (midAngleDeg + halfSpanDeg);

  const chars = [];
  let cursor = -totalLenM / 2.0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const adv = advs[i];
    const sCenter = cursor + adv / 2.0;
    cursor += adv + trackM;
    const dTheta = (sCenter / radiusM) * (180.0 / Math.PI);
    const theta = clockwise ? (midAngleDeg - dTheta) : (midAngleDeg + dTheta);
    const ang = wrapAngle180(clockwise ? (theta - 90.0) : (theta + 90.0));
    const rad = theta * Math.PI / 180.0;
    const xM = centerXM + radiusM * Math.cos(rad);
    const yM = centerYM + radiusM * Math.sin(rad);
    if (ch !== " ") {
      chars.push({
        char: ch,
        xM: round6(xM),
        yM: round6(yM),
        angleDeg: round3(ang),
        thetaDeg: round3(theta),
        advM: round6(adv),
      });
    }
  }

  return {
    id,
    text,
    centerXM: round6(centerXM),
    centerYM: round6(centerYM),
    radiusM: round6(radiusM),
    midAngleDeg: round3(midAngleDeg),
    startAngleDeg: round3(startAngleDeg),
    endAngleDeg: round3(endAngleDeg),
    spanDeg: round3(halfSpanDeg * 2.0),
    clockwise,
    sizeMm: round3(effectiveSizeMm),
    tracking: round4(solvedTracking),
    fontStyle,
    opacity: round3(opacity),
    entityIndex,
    chars,
  };
}

// ---------------------------------------------------------------------------
// 72 Horizon Azimuth Ticks & 20 Outer 15° Italic Numerals
// ---------------------------------------------------------------------------
export function buildHorizonTicksAndNumerals() {
  const ticks = [];
  const numerals = [];
  const cx = SHEET.discCxM;
  const cy = SHEET.discCyM;
  const rInner = SHEET.discRM;
  const rOuter = SHEET.discOuterRimRM;

  for (let az = 0; az < 360; az += 5) {
    const theta = (90.0 + az) % 360.0;
    const rad = theta * Math.PI / 180.0;
    const major = (az % 15 === 0);
    const r0 = rInner;
    const r1 = major ? rOuter : (rInner + 0.0017);
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    ticks.push({
      azDeg: az,
      thetaDeg: round3(theta),
      major,
      x0M: round6(cx + r0 * cosT),
      y0M: round6(cy + r0 * sinT),
      x1M: round6(cx + r1 * cosT),
      y1M: round6(cy + r1 * sinT),
      strokeMm: major ? 0.40 : 0.22,
    });

    if (major && az !== 0 && az !== 90 && az !== 180 && az !== 270) {
      const rNum = rOuter + 0.0036;
      const xM = cx + rNum * cosT;
      const yM = cy + rNum * sinT;
      const rawAng = (theta >= 195.0 && theta <= 345.0) ? (theta + 90.0) : (theta - 90.0);
      const ang = wrapAngle180(rawAng);
      numerals.push({
        id: `horizon_az_${az}`,
        category: "horizon_deg",
        text: `${az}\u00b0`,
        xM: round6(xM),
        yM: round6(yM),
        u: round4((xM - cx) / rInner),
        v: round4((yM - cy) / rInner),
        angleDeg: round3(ang),
        sizeMm: 3.00,
        tracking: 0.04,
        align: "CENTER",
        fontStyle: "italic",
        opacity: 0.85,
        opacityTarget: 0.85,
        entityIndex: ENTITY_SLOTS.BACKGROUND,
        isFrameLabel: true,
      });
    }
  }
  return { ticks, numerals };
}

// ---------------------------------------------------------------------------
// Complete 16 x 20 in Sheet Frame Specification Builder
// ---------------------------------------------------------------------------
export function buildSheetFrame(options = {}) {
  const locationName = options.locationName || MAUI_BENCHMARK.locationName;
  const titleLocation = (options.titleLocation || MAUI_BENCHMARK.titleLocation).toUpperCase();
  const latRaw = toFiniteNumberOrNull(options.latDeg);
  const lonRaw = toFiniteNumberOrNull(options.lonDeg);
  const lstRaw = toFiniteNumberOrNull(options.lstDeg);
  const latDeg = latRaw !== null ? latRaw : MAUI_BENCHMARK.latDeg;
  const lonDeg = lonRaw !== null ? lonRaw : MAUI_BENCHMARK.lonDeg;
  const dateStr = options.dateStr || MAUI_BENCHMARK.dateStr;
  const timeStr = options.timeStr || MAUI_BENCHMARK.timeStr;
  const tzLabel = options.tzLabel || MAUI_BENCHMARK.tzLabel;
  const lstDeg = lstRaw !== null ? lstRaw : MAUI_BENCHMARK.expected.lstDeg;
  const starCounts = options.starCounts || MAUI_BENCHMARK.expected.starCounts;

  const halfW = SHEET.widthM / 2.0;
  const halfH = SHEET.heightM / 2.0;
  const outIn = SHEET.neatlineOuterInsetM;
  const inIn = SHEET.neatlineInnerInsetM;

  const outer = {
    xmin: round6(-halfW + outIn),
    xmax: round6(+halfW - outIn),
    ymin: round6(-halfH + outIn),
    ymax: round6(+halfH - outIn),
    insetM: outIn,
    strokeMm: SHEET.neatlineOuterStrokeMm,
  };
  const inner = {
    xmin: round6(-halfW + inIn),
    xmax: round6(+halfW - inIn),
    ymin: round6(-halfH + inIn),
    ymax: round6(+halfH - inIn),
    insetM: inIn,
    strokeMm: SHEET.neatlineInnerStrokeMm,
  };

  // Measure exact 4-side inset asymmetry in mm (must be 0.000 mm)
  const outerInsetsMm = [
    (outer.xmin - (-halfW)) * 1000.0,
    (halfW - outer.xmax) * 1000.0,
    (outer.ymin - (-halfH)) * 1000.0,
    (halfH - outer.ymax) * 1000.0,
  ];
  const innerInsetsMm = [
    (inner.xmin - (-halfW)) * 1000.0,
    (halfW - inner.xmax) * 1000.0,
    (inner.ymin - (-halfH)) * 1000.0,
    (halfH - inner.ymax) * 1000.0,
  ];
  const outerAsymMm = Math.max(...outerInsetsMm) - Math.min(...outerInsetsMm);
  const innerAsymMm = Math.max(...innerInsetsMm) - Math.min(...innerInsetsMm);
  const insetAsymmetryMm = round6(Math.max(outerAsymMm, innerAsymMm));

  const { ticks: horizonTicks, numerals: horizonNumerals } = buildHorizonTicksAndNumerals();

  // Exact mirror-symmetrical arched rim headers around 90°:
  // Left spans [138.0°, 97.0°] (mid 117.5°, span 41.0°),
  // Right spans [83.0°, 42.0°] (mid 62.5°, span 41.0°).
  const customLeft = String(options.customLeftTitle || "").trim();
  const customRightPrefix = String(options.customRightPrefix || "").trim();
  const leftTitleText = customLeft ? customLeft.toUpperCase() : `CELESTIAL SKY OVER ${titleLocation}`;
  const baseRightText = formatDateHeader(dateStr, timeStr, tzLabel);
  const rightTitleText = customRightPrefix ? `${customRightPrefix.toUpperCase()}  \u00b7  ${baseRightText}` : baseRightText;

  const rTitle = SHEET.discOuterRimRM + 0.0147;
  const rHorizCard = SHEET.discOuterRimRM + 0.0036;
  const rHorizSouth = SHEET.discOuterRimRM + 0.0044;

  const archedTitle = [
    buildArcTextSpec({
      id: "title_left",
      text: leftTitleText,
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rTitle,
      midAngleDeg: 117.5,
      sizeMm: 6.20,
      clockwise: true,
      fontStyle: "regular",
      opacity: 1.0,
      targetSpanDeg: 41.0,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
    buildArcTextSpec({
      id: "title_right",
      text: rightTitleText,
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rTitle,
      midAngleDeg: 62.5,
      sizeMm: 6.20,
      clockwise: true,
      fontStyle: "regular",
      opacity: 1.0,
      targetSpanDeg: 41.0,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
  ];

  // Mirror symmetry check around 90° (both inner gap & outer extent)
  const innerGapErr = Math.abs((archedTitle[0].endAngleDeg - 90.0) - (90.0 - archedTitle[1].startAngleDeg));
  const outerSpanErr = Math.abs((archedTitle[0].startAngleDeg - 90.0) - (90.0 - archedTitle[1].endAngleDeg));
  const mirrorSymmetryErrDeg = round6(Math.max(innerGapErr, outerSpanErr));

  const horizonLabels = [
    buildArcTextSpec({
      id: "horizon_north",
      text: "NORTH HORIZON",
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rHorizCard,
      midAngleDeg: 90.0,
      sizeMm: 3.05,
      tracking: 0.20,
      clockwise: true,
      fontStyle: "regular",
      opacity: 0.88,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
    buildArcTextSpec({
      id: "horizon_south",
      text: "SOUTH HORIZON",
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rHorizSouth,
      midAngleDeg: 270.0,
      sizeMm: 3.05,
      tracking: 0.20,
      clockwise: false,
      fontStyle: "regular",
      opacity: 0.88,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
    buildArcTextSpec({
      id: "horizon_east",
      text: "EAST HORIZON",
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rHorizCard,
      midAngleDeg: 180.0,
      sizeMm: 3.05,
      tracking: 0.20,
      clockwise: true,
      fontStyle: "regular",
      opacity: 0.88,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
    buildArcTextSpec({
      id: "horizon_west",
      text: "WEST HORIZON",
      centerXM: SHEET.discCxM,
      centerYM: SHEET.discCyM,
      radiusM: rHorizCard,
      midAngleDeg: 0.0,
      sizeMm: 3.05,
      tracking: 0.20,
      clockwise: true,
      fontStyle: "regular",
      opacity: 0.88,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    }),
  ];

  // Bottom-left STARS VISIBLE 5-row magnitude legend
  const lx0 = -0.1710;
  const lyTop = -0.1650;
  const rows = STAR_TIERS.map((spec, idx) => {
    const tier = spec.tier;
    const rawCount = starCounts[tier] ?? starCounts[String(tier)] ?? 0;
    const count = Math.max(0, Math.round(toFiniteNumberOrNull(rawCount) ?? 0));
    const rowYM = round6(lyTop - 0.0225 - idx * 0.0096);
    return {
      magTier: tier,
      count,
      countStr: String(count),
      connector: tier === 1 ? "of the" : "",
      ordinal: spec.ordinal,
      rowYM,
      countXM: round6(lx0 + 0.0110),
      connectorXM: round6(lx0 + 0.0155),
      ordinalXM: round6(lx0 + 0.0390),
      glyphXM: round6(lx0 + 0.0525),
      glyphSpec: spec,
    };
  });

  const legend = {
    title: "STARS VISIBLE",
    titleXM: round6(lx0),
    titleYM: round6(lyTop),
    titleSizeMm: 5.60,
    titleTracking: 0.14,
    colNoText: "No.",
    colNoXM: round6(lx0 + 0.0010),
    colMagText: "MAG.",
    colMagXM: round6(lx0 + 0.0525),
    headerYM: round6(lyTop - 0.0115),
    headerSizeMm: 3.55,
    rowCountSizeMm: 4.05,
    rowConnectorSizeMm: 3.55,
    rowOrdinalSizeMm: 3.95,
    rows,
    bboxM: {
      xmin: round6(lx0),
      xmax: round6(lx0 + 0.0580),
      ymin: round6(rows[rows.length - 1].rowYM - 0.0040),
      ymax: round6(lyTop + 0.0040),
    },
  };

  const legendStarAnchors = rows.map((r) => ({
    tier: r.magTier,
    xM: r.glyphXM,
    yM: r.rowYM,
    spec: r.glyphSpec,
  }));

  // Bottom-right 5-line colophon (preserving genuine U+02BB ʻokina)
  // Strictly constrained within maxColophonW = 0.059 m (left edge >= +0.112 m, >= 7.5 mm clear
  // of right Natal vertical divider rule at x = +0.1045 m for EVERY city name!)
  const year = String(dateStr || "2026-12-13").slice(0, 4) || "2026";
  const tParts = String(timeStr || "21:11:15").split(":");
  const hhmm = `${String(tParts[0] || "21").padStart(2, "0")}:${String(tParts[1] || "11").padStart(2, "0")}`;
  const coordsStr = formatDmsCoords(latDeg, lonDeg);
  const lstStr = formatLstHms(lstDeg);
  const rx1 = +0.1710;
  const maxColophonW = 0.0590;

  function fitColophonLine(text, desiredSizeMm, fontStyle, desiredTracking, minSizeMm = 3.00, minTracking = 0.04) {
    let tracking = desiredTracking;
    let sizeMm = desiredSizeMm;
    let m = measureTextM(text, sizeMm, fontStyle, tracking);
    if (m.widthM <= maxColophonW) return { sizeMm, tracking };
    tracking = Math.min(desiredTracking, minTracking);
    m = measureTextM(text, sizeMm, fontStyle, tracking);
    if (m.widthM <= maxColophonW) return { sizeMm, tracking };
    sizeMm = round3(Math.max(minSizeMm, desiredSizeMm * (maxColophonW / m.widthM)));
    return { sizeMm, tracking };
  }

  const locFit = fitColophonLine(locationName, 5.60, "regular", 0.14, 3.60, 0.08);
  const coordsFit = fitColophonLine(coordsStr, 4.00, "regular", 0.05, 3.00, 0.03);
  const timeText = `${hhmm} ${tzLabel}  \u00b7  LST ${lstStr}`;
  const timeFit = fitColophonLine(timeText, 3.85, "italic", 0.04, 3.00, 0.02);
  const projFit = fitColophonLine("STEREOGRAPHIC PROJECTION", 3.35, "regular", 0.09, 3.00, 0.05);
  const catText = `HYG v4.1  \u00b7  PREC. ${year}`;
  const catFit = fitColophonLine(catText, 3.35, "regular", 0.08, 3.00, 0.04);

  const colophon = [
    { id: "colophon_loc",    text: locationName,               xM: rx1, yM: round6(lyTop),          align: "RIGHT", sizeMm: locFit.sizeMm,    fontStyle: "regular", tracking: locFit.tracking,    opacity: 1.00, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "colophon_coords", text: coordsStr,                  xM: rx1, yM: round6(lyTop - 0.0120), align: "RIGHT", sizeMm: coordsFit.sizeMm, fontStyle: "regular", tracking: coordsFit.tracking, opacity: 0.96, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "colophon_time",   text: timeText,                   xM: rx1, yM: round6(lyTop - 0.0220), align: "RIGHT", sizeMm: timeFit.sizeMm,   fontStyle: "italic",  tracking: timeFit.tracking,   opacity: 0.92, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "colophon_proj",   text: "STEREOGRAPHIC PROJECTION", xM: rx1, yM: round6(lyTop - 0.0320), align: "RIGHT", sizeMm: projFit.sizeMm,   fontStyle: "regular", tracking: projFit.tracking,   opacity: 0.86, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "colophon_cat",    text: catText,                    xM: rx1, yM: round6(lyTop - 0.0410), align: "RIGHT", sizeMm: catFit.sizeMm,    fontStyle: "regular", tracking: catFit.tracking,    opacity: 0.86, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
  ];

  // Collect flat text items for legend so text-atlas can render them uniformly
  const legendLabels = [
    { id: "legend_title", text: legend.title, xM: legend.titleXM, yM: legend.titleYM, angleDeg: 0, align: "LEFT", sizeMm: legend.titleSizeMm, fontStyle: "regular", tracking: legend.titleTracking, opacity: 1.0, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "legend_col_no", text: legend.colNoText, xM: legend.colNoXM, yM: legend.headerYM, angleDeg: 0, align: "LEFT", sizeMm: legend.headerSizeMm, fontStyle: "italic", tracking: 0.04, opacity: 0.85, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
    { id: "legend_col_mag", text: legend.colMagText, xM: legend.colMagXM, yM: legend.headerYM, angleDeg: 0, align: "CENTER", sizeMm: legend.headerSizeMm, fontStyle: "regular", tracking: 0.10, opacity: 0.85, entityIndex: ENTITY_SLOTS.BACKGROUND, isFrameLabel: true },
  ];
  for (const r of rows) {
    legendLabels.push({
      id: `legend_cnt_${r.magTier}`,
      text: r.countStr,
      xM: r.countXM,
      yM: r.rowYM,
      angleDeg: 0,
      align: "RIGHT",
      sizeMm: legend.rowCountSizeMm,
      fontStyle: "regular",
      tracking: 0.03,
      opacity: 0.96,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
      isFrameLabel: true,
    });
    if (r.connector) {
      legendLabels.push({
        id: `legend_conn_${r.magTier}`,
        text: r.connector,
        xM: r.connectorXM,
        yM: r.rowYM,
        angleDeg: 0,
        align: "LEFT",
        sizeMm: legend.rowConnectorSizeMm,
        fontStyle: "italic",
        tracking: 0.03,
        opacity: 0.86,
        entityIndex: ENTITY_SLOTS.BACKGROUND,
        isFrameLabel: true,
      });
    }
    legendLabels.push({
      id: `legend_ord_${r.magTier}`,
      text: r.ordinal,
      xM: r.ordinalXM,
      yM: r.rowYM,
      angleDeg: 0,
      align: "RIGHT",
      sizeMm: legend.rowOrdinalSizeMm,
      fontStyle: "italic",
      tracking: 0.03,
      opacity: 0.94,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
      isFrameLabel: true,
    });
  }

  // Bottom-center engraved NATAL CHART cartouche — centered strictly on x = 0.000 m symmetry axis
  // Enforces prints/ARTWORK_PRESENTATION_GATE.md print type floor (>= 10 pt / 3.53 mm primary
  // triad, >= 8.5 pt / 3.00 mm secondary metadata) inside 196 mm with ZERO redundancy!
  const natalLabels = [];
  if (options.natalSummary && typeof options.natalSummary === "object") {
    const ns = options.natalSummary;
    const cxNatal = 0.0;

    function clampNatalSizeMm(text, desiredSizeMm, style, tracking, maxWidthM = 0.196, minSizeMm = 3.00) {
      const m = measureTextM(text, desiredSizeMm, style, tracking);
      if (m.widthM <= maxWidthM || m.widthM <= 1e-6) return desiredSizeMm;
      return round3(Math.max(minSizeMm, desiredSizeMm * (maxWidthM / m.widthM)));
    }

    const headerText = ns.header ? String(ns.header) : "";
    const birthText = ns.birthLine ? String(ns.birthLine) : "";
    const bigThreeText = ns.bigThreeLine
      ? String(ns.bigThreeLine)
      : (ns.triadLine ? String(ns.triadLine) : "");
    const planetsText = ns.planetsLine
      ? String(ns.planetsLine)
      : (ns.personalLine ? String(ns.personalLine) : "");
    const outerText = ns.outerLine ? String(ns.outerLine) : "";
    const housesText = ns.housesLine
      ? String(ns.housesLine)
      : (ns.elementLine ? String(ns.elementLine) : "");

    const hasExtended = Boolean(outerText || housesText);

    if (headerText) {
      const sizeMm = clampNatalSizeMm(headerText, 4.15, "regular", 0.16, 0.052, 3.40);
      natalLabels.push({
        id: "natal_plate_title",
        text: headerText,
        xM: cxNatal,
        yM: round6(-0.1695),
        angleDeg: 0,
        align: "CENTER",
        sizeMm,
        fontStyle: "regular",
        tracking: 0.16,
        opacity: 0.98,
        entityIndex: ENTITY_SLOTS.BACKGROUND,
        isFrameLabel: true,
      });
    }

    const bodySpecs = [];
    if (birthText) {
      bodySpecs.push({
        id: "natal_plate_birth",
        text: birthText,
        yM: hasExtended ? -0.1790 : -0.1815,
        sizeMm: hasExtended ? 3.10 : 3.35,
        fontStyle: "italic",
        tracking: 0.025,
        opacity: 0.92,
        minSizeMm: 3.00,
      });
    }
    if (bigThreeText) {
      bodySpecs.push({
        id: "natal_plate_big3",
        text: bigThreeText,
        yM: hasExtended ? -0.1900 : -0.1950,
        sizeMm: 3.55,
        fontStyle: "regular",
        tracking: 0.025,
        opacity: 0.98,
        minSizeMm: 3.53,
      });
    }
    if (planetsText) {
      bodySpecs.push({
        id: "natal_plate_planets",
        text: planetsText,
        yM: hasExtended ? -0.2005 : -0.2085,
        sizeMm: hasExtended ? 3.02 : 3.20,
        fontStyle: "regular",
        tracking: 0.02,
        opacity: 0.94,
        minSizeMm: 3.00,
      });
    }
    if (outerText) {
      bodySpecs.push({
        id: "natal_plate_outer",
        text: outerText,
        yM: -0.2110,
        sizeMm: 3.02,
        fontStyle: "regular",
        tracking: 0.02,
        opacity: 0.92,
        minSizeMm: 3.00,
      });
    }
    if (housesText) {
      bodySpecs.push({
        id: "natal_plate_houses",
        text: housesText,
        yM: -0.2215,
        sizeMm: 3.00,
        fontStyle: "italic",
        tracking: 0.02,
        opacity: 0.88,
        minSizeMm: 3.00,
      });
    }

    for (const spec of bodySpecs) {
      const clampedSize = clampNatalSizeMm(spec.text, spec.sizeMm, spec.fontStyle, spec.tracking, 0.196, spec.minSizeMm);
      natalLabels.push({
        id: spec.id,
        text: spec.text,
        xM: cxNatal,
        yM: round6(spec.yM),
        angleDeg: 0,
        align: "CENTER",
        sizeMm: clampedSize,
        fontStyle: spec.fontStyle,
        tracking: spec.tracking,
        opacity: spec.opacity,
        entityIndex: ENTITY_SLOTS.BACKGROUND,
        isFrameLabel: true,
      });
    }
  }

  const zenithMarker = {
    xM: round6(SHEET.discCxM),
    yM: round6(SHEET.discCyM),
    u: 0.0,
    v: 0.0,
    radiusMm: 1.45,
    entityIndex: ENTITY_SLOTS.ZENITH,
  };

  return {
    sheet: { widthM: SHEET.widthM, heightM: SHEET.heightM, aspect: SHEET.aspect },
    neatline: {
      outer,
      inner,
      insetAsymmetryMm,
    },
    disc: {
      cxM: SHEET.discCxM,
      cyM: SHEET.discCyM,
      rM: SHEET.discRM,
      innerRimRM: SHEET.discRM,
      outerRimRM: SHEET.discOuterRimRM,
      innerRimStrokeMm: SHEET.discInnerRimStrokeMm,
      outerRimStrokeMm: SHEET.discOuterRimStrokeMm,
    },
    horizonTicks,
    horizonNumerals,
    archedTitle,
    mirrorSymmetryErrDeg,
    horizonLabels,
    legend,
    legendLabels,
    legendStarAnchors,
    natalLabels,
    colophon,
    zenithMarker,
  };
}

/**
 * Law 1 honest sheet-frame builder: never stamps MAUI_BENCHMARK onto missing
 * `skyState` fields; neutralizes absent fields (including `title_right.chars`)
 * cleanly to "—" until verified sky data arrives.
 */
export function buildHonestSheetFrameSpec(skyState = null) {
  const ts = skyState?.timeState || {};
  const explicitLoc = skyState?.locationName ?? skyState?.metadata?.location ?? null;
  const explicitTitleLoc = skyState?.titleLocation ?? explicitLoc ?? null;
  const explicitLat = toFiniteNumberOrNull(skyState?.latDeg ?? skyState?.metadata?.lat_deg);
  const explicitLon = toFiniteNumberOrNull(skyState?.lonDeg ?? skyState?.metadata?.lon_deg);
  const explicitDate = skyState?.dateStr ?? ts.dateStr ?? skyState?.metadata?.datetime_local?.slice(0, 10) ?? null;
  const explicitTime = skyState?.timeStr ?? ts.timeStr ?? skyState?.metadata?.datetime_local?.slice(11, 19) ?? null;
  const explicitTz = skyState?.tzLabel ?? ts.tzLabel ?? null;
  const explicitLst = toFiniteNumberOrNull(skyState?.lstDeg ?? ts.lstDeg ?? skyState?.metadata?.lst_deg);
  const explicitStarCounts = skyState?.starCounts ?? skyState?.metadata?.stars_visible_counts ?? null;

  const spec = buildSheetFrame({
    locationName: explicitLoc || "\u2014",
    titleLocation: explicitTitleLoc || "\u2014",
    latDeg: explicitLat ?? 0,
    lonDeg: explicitLon ?? 0,
    dateStr: explicitDate || "\u2014",
    timeStr: explicitTime || "\u2014",
    tzLabel: explicitTz || "\u2014",
    lstDeg: explicitLst ?? 0,
    starCounts: explicitStarCounts || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    natalSummary: skyState?.natalSummary ?? null,
    customLeftTitle: skyState?.customLeftTitle ?? (explicitTitleLoc ? null : "\u2014"),
    customRightPrefix: skyState?.customRightPrefix ?? null,
  });

  if (Array.isArray(spec.archedTitle) && !explicitDate) {
    for (let i = 0; i < spec.archedTitle.length; i += 1) {
      const item = spec.archedTitle[i];
      if (item && item.id === "title_right") {
        spec.archedTitle[i] = buildArcTextSpec({
          id: item.id,
          text: "\u2014",
          centerXM: item.centerXM,
          centerYM: item.centerYM,
          radiusM: item.radiusM,
          midAngleDeg: item.midAngleDeg,
          sizeMm: item.sizeMm,
          tracking: item.tracking,
          clockwise: item.clockwise,
          fontStyle: item.fontStyle,
          opacity: item.opacity,
          targetSpanDeg: null,
          entityIndex: item.entityIndex,
        });
      }
    }
  }
  if (Array.isArray(spec.colophon)) {
    for (const item of spec.colophon) {
      if (!item) continue;
      if (item.id === "colophon_coords" && (explicitLat === null || explicitLon === null)) {
        item.text = "\u2014";
      } else if (item.id === "colophon_time" && (!explicitTime || explicitLst === null)) {
        item.text = explicitTime && explicitTz
          ? `${String(explicitTime).slice(0, 5)} ${String(explicitTz).toUpperCase()}  \u00b7  LST \u2014`
          : "\u2014";
      } else if (item.id === "colophon_cat" && !explicitDate) {
        item.text = "HYG v4.1";
      }
    }
  }
  if (Array.isArray(spec.legendLabels) && !explicitStarCounts) {
    for (const item of spec.legendLabels) {
      if (item && typeof item.id === "string" && item.id.startsWith("legend_cnt_")) {
        item.text = "\u2014";
      }
    }
  }
  return spec;
}

// ---------------------------------------------------------------------------
// Pure 3D Beveled Strip Geometry Builders (Zero Three.js Dependency!)
// Produce flat typed arrays { positions, normals, uvs, entityIndices, indices }
// ready for direct upload into Three.js BufferGeometry.
// ---------------------------------------------------------------------------

/**
 * Push a beveled 4-ring extruded closed loop (outer-base, outer-top, inner-top, inner-base)
 * catching raking specular light along both chamfers and top ridge!
 */
function buildClosedBeveledLoopData(outerPts, innerPts, heightM, bevelM, entityIndex) {
  const n = outerPts.length;
  const bev = Math.min(bevelM, heightM * 0.48);
  // 4 profile stations per loop vertex:
  // 0: outer bottom (z = 0)
  // 1: outer bevel top (interpolated inward by bevRatio, z = heightM)
  // 2: inner bevel top (interpolated outward by bevRatio, z = heightM)
  // 3: inner bottom (z = 0)
  // We split vertices per face strip (3 strips: outer slope, top flat, inner slope) for crisp faceted bevel normals!
  const positions = [];
  const normals = [];
  const uvs = [];
  const entityIndices = [];
  const indices = [];

  // Compute beveled top rings by offsetting between outer and inner points
  const topOuter = new Array(n);
  const topInner = new Array(n);
  for (let i = 0; i < n; i++) {
    const ox = outerPts[i][0];
    const oy = outerPts[i][1];
    const ix = innerPts[i][0];
    const iy = innerPts[i][1];
    const dx = ix - ox;
    const dy = iy - oy;
    const dist = Math.hypot(dx, dy) || 1e-6;
    const frac = Math.min(0.28, bev / dist);
    topOuter[i] = [ox + dx * frac, oy + dy * frac];
    topInner[i] = [ix - dx * frac, iy - dy * frac];
  }

  function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, u1) {
    const base = positions.length / 3;
    let ux = bx - ax, uy = by - ay, uz = bz - az;
    let vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1.0;
    nx /= nl; ny /= nl; nz /= nl;

    // Guarantee strictly upward-facing CCW winding (nz > 0) for every bevel chamfer & top plateau
    if (nz < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      positions.push(ax, ay, az, dx, dy, dz, cx, cy, cz, bx, by, bz);
      uvs.push(u0, 0, u0, 1, u1, 1, u1, 0);
    } else {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
    }
    for (let k = 0; k < 4; k++) {
      normals.push(nx, ny, nz);
      entityIndices.push(entityIndex);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  let accLen = 0.0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const segLen = Math.hypot(outerPts[j][0] - outerPts[i][0], outerPts[j][1] - outerPts[i][1]);
    const u0 = accLen;
    const u1 = accLen + segLen;
    accLen = u1;

    // Outer chamfer slope (z: 0 -> heightM)
    pushQuad(
      outerPts[i][0], outerPts[i][1], 0,
      outerPts[j][0], outerPts[j][1], 0,
      topOuter[j][0], topOuter[j][1], heightM,
      topOuter[i][0], topOuter[i][1], heightM,
      u0, u1,
    );
    // Top flat plateau (z = heightM)
    pushQuad(
      topOuter[i][0], topOuter[i][1], heightM,
      topOuter[j][0], topOuter[j][1], heightM,
      topInner[j][0], topInner[j][1], heightM,
      topInner[i][0], topInner[i][1], heightM,
      u0, u1,
    );
    // Inner chamfer slope (z: heightM -> 0)
    pushQuad(
      topInner[i][0], topInner[i][1], heightM,
      topInner[j][0], topInner[j][1], heightM,
      innerPts[j][0], innerPts[j][1], 0,
      innerPts[i][0], innerPts[i][1], 0,
      u0, u1,
    );
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    entityIndices: new Float32Array(entityIndices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Exact 4-corner mitered 3D beveled rectangular frame strip (neatline).
 */
export function buildMiteredRectStripData(
  xmin, xmax, ymin, ymax,
  strokeM,
  heightM = 0.000100,
  bevelM = 0.000040,
  entityIndex = ENTITY_SLOTS.BACKGROUND,
) {
  const hw = strokeM * 0.5;
  // CCW outer loop, CCW inner loop
  const outerPts = [
    [xmin - hw, ymin - hw],
    [xmax + hw, ymin - hw],
    [xmax + hw, ymax + hw],
    [xmin - hw, ymax + hw],
  ];
  const innerPts = [
    [xmin + hw, ymin + hw],
    [xmax - hw, ymin + hw],
    [xmax - hw, ymax - hw],
    [xmin + hw, ymax - hw],
  ];
  return buildClosedBeveledLoopData(outerPts, innerPts, heightM, bevelM, entityIndex);
}

/**
 * Exact 3D beveled circular ring (inner/outer horizon rims, Zenith center ring).
 */
export function buildCircularRingStripData(
  cxM, cyM, radiusM,
  strokeM,
  heightM = 0.000100,
  bevelM = 0.000035,
  segments = 256,
  entityIndex = ENTITY_SLOTS.BACKGROUND,
) {
  const hw = strokeM * 0.5;
  const rOut = radiusM + hw;
  const rIn = Math.max(1e-5, radiusM - hw);
  const outerPts = new Array(segments);
  const innerPts = new Array(segments);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2.0;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    outerPts[i] = [cxM + rOut * ca, cyM + rOut * sa];
    innerPts[i] = [cxM + rIn * ca, cyM + rIn * sa];
  }
  return buildClosedBeveledLoopData(outerPts, innerPts, heightM, bevelM, entityIndex);
}

/**
 * 3D beveled rectangular segment strips (horizon azimuth ticks, Zenith crosshair bars).
 * `segments`: array of `{ x0M, y0M, x1M, y1M, strokeM, entityIndex? }`.
 */
export function buildLineSegmentStripData(
  segments,
  heightM = 0.000090,
  bevelM = 0.000028,
  defaultEntityIndex = ENTITY_SLOTS.BACKGROUND,
) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const entityIndices = [];
  const indices = [];

  function pushQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, eIdx) {
    const base = positions.length / 3;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = dx - ax, vy = dy - ay, vz = dz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1.0;
    nx /= nl; ny /= nl; nz /= nl;
    if (nz < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      positions.push(ax, ay, az, dx, dy, dz, cx, cy, cz, bx, by, bz);
    } else {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    }
    for (let k = 0; k < 4; k++) {
      normals.push(nx, ny, nz);
      entityIndices.push(eIdx);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const dx = seg.x1M - seg.x0M;
    const dy = seg.y1M - seg.y0M;
    const len = Math.hypot(dx, dy);
    if (len < 1e-8) continue;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const hw = (seg.strokeM ?? (seg.strokeMm * 0.001)) * 0.5;
    const topHw = hw * 0.62;
    const eIdx = seg.entityIndex !== undefined ? seg.entityIndex : defaultEntityIndex;

    const l0x = seg.x0M + nx * hw, l0y = seg.y0M + ny * hw;
    const l1x = seg.x1M + nx * hw, l1y = seg.y1M + ny * hw;
    const r0x = seg.x0M - nx * hw, r0y = seg.y0M - ny * hw;
    const r1x = seg.x1M - nx * hw, r1y = seg.y1M - ny * hw;

    const tl0x = seg.x0M + nx * topHw, tl0y = seg.y0M + ny * topHw;
    const tl1x = seg.x1M + nx * topHw, tl1y = seg.y1M + ny * topHw;
    const tr0x = seg.x0M - nx * topHw, tr0y = seg.y0M - ny * topHw;
    const tr1x = seg.x1M - nx * topHw, tr1y = seg.y1M - ny * topHw;

    // CCW outward & upward (nz > 0) left chamfer, top plateau, and right chamfer
    pushQuad(l0x, l0y, 0, tl0x, tl0y, heightM, tl1x, tl1y, heightM, l1x, l1y, 0, eIdx);
    pushQuad(tl0x, tl0y, heightM, tr0x, tr0y, heightM, tr1x, tr1y, heightM, tl1x, tl1y, heightM, eIdx);
    pushQuad(tr0x, tr0y, heightM, r0x, r0y, 0, r1x, r1y, 0, tr1x, tr1y, heightM, eIdx);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    entityIndices: new Float32Array(entityIndices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Merge multiple raw geometry buffers `{ positions, normals, uvs, entityIndices, indices }` into one draw call!
 */
export function mergeRawGeometries(parts) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || p.positions.length === 0) continue;
    totalVerts += p.positions.length / 3;
    totalIdx += p.indices.length;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const entityIndices = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || p.positions.length === 0) continue;
    const nv = p.positions.length / 3;
    positions.set(p.positions, vOff * 3);
    normals.set(p.normals, vOff * 3);
    uvs.set(p.uvs, vOff * 2);
    entityIndices.set(p.entityIndices, vOff);
    for (let k = 0; k < p.indices.length; k++) {
      indices[iOff + k] = p.indices[k] + vOff;
    }
    vOff += nv;
    iOff += p.indices.length;
  }

  return { positions, normals, uvs, entityIndices, indices };
}

/**
 * Build the complete 3D beveled frame mesh data (double neatline, double circular
 * horizon rim, 72 horizon ticks, and Zenith crosshair reticle).
 */
export function buildCompleteFrameGeometryData(frameSpec) {
  const nl = frameSpec.neatline;
  const disc = frameSpec.disc;
  const zm = frameSpec.zenithMarker;

  const outerFrame = buildMiteredRectStripData(
    nl.outer.xmin, nl.outer.xmax, nl.outer.ymin, nl.outer.ymax,
    nl.outer.strokeMm * 0.001, 0.000100, 0.000032, ENTITY_SLOTS.BACKGROUND,
  );
  const innerFrame = buildMiteredRectStripData(
    nl.inner.xmin, nl.inner.xmax, nl.inner.ymin, nl.inner.ymax,
    nl.inner.strokeMm * 0.001, 0.000084, 0.000022, ENTITY_SLOTS.BACKGROUND,
  );

  // Clean classic double circular horizon rim (inner + outer) — zero cluttered extra corner arrows/rosettes
  const innerRim = buildCircularRingStripData(
    disc.cxM, disc.cyM, disc.innerRimRM,
    disc.innerRimStrokeMm * 0.001, 0.000100, 0.000035, 256, ENTITY_SLOTS.BACKGROUND,
  );
  const outerRim = buildCircularRingStripData(
    disc.cxM, disc.cyM, disc.outerRimRM,
    disc.outerRimStrokeMm * 0.001, 0.000084, 0.000030, 256, ENTITY_SLOTS.BACKGROUND,
  );
  const ticks = buildLineSegmentStripData(
    frameSpec.horizonTicks.map((t) => ({
      x0M: t.x0M, y0M: t.y0M, x1M: t.x1M, y1M: t.y1M,
      strokeM: t.strokeMm * 0.001,
      entityIndex: ENTITY_SLOTS.BACKGROUND,
    })),
    0.000084, 0.000025, ENTITY_SLOTS.BACKGROUND,
  );

  // Engraved Natal Chart / Ephemeris Cartouche Framing Rules (with crisp breathing room below South Horizon!)
  const natalRuleSegs = [
    // Top flanking hairlines at y = -0.1695 with widened 58 mm gap framing `EPHEMERIS` / `NATAL CHART`
    { x0M: -0.0990, y0M: -0.1695, x1M: -0.0290, y1M: -0.1695, strokeM: 0.00032 },
    { x0M: +0.0290, y0M: -0.1695, x1M: +0.0990, y1M: -0.1695, strokeM: 0.00032 },
    // Delicate end serifs on top flanking rules
    { x0M: -0.0990, y0M: -0.1706, x1M: -0.0990, y1M: -0.1684, strokeM: 0.00026 },
    { x0M: +0.0990, y0M: -0.1706, x1M: +0.0990, y1M: -0.1684, strokeM: 0.00026 },
    // Bottom closing hairline at y = -0.2282 with delicate end serifs
    { x0M: -0.0990, y0M: -0.2282, x1M: +0.0990, y1M: -0.2282, strokeM: 0.00032 },
    { x0M: -0.0990, y0M: -0.2293, x1M: -0.0990, y1M: -0.2271, strokeM: 0.00026 },
    { x0M: +0.0990, y0M: -0.2293, x1M: +0.0990, y1M: -0.2271, strokeM: 0.00026 },
    // Subtle vertical framing rules at x = ±0.1045 separating STARS VISIBLE | EPHEMERIS | Colophon
    { x0M: -0.1045, y0M: -0.2255, x1M: -0.1045, y1M: -0.1730, strokeM: 0.00026 },
    { x0M: +0.1045, y0M: -0.2255, x1M: +0.1045, y1M: -0.1730, strokeM: 0.00026 },
  ];
  // Inner diamond finials flanking header at x = ±0.0290, y = -0.1695
  for (const sx of [-1, 1]) {
    const fx = sx * 0.0290;
    const fy = -0.1695;
    const fd = 0.0010;
    natalRuleSegs.push(
      { x0M: fx - fd, y0M: fy, x1M: fx, y1M: fy + fd, strokeM: 0.00024 },
      { x0M: fx, y0M: fy + fd, x1M: fx + fd, y1M: fy, strokeM: 0.00024 },
      { x0M: fx + fd, y0M: fy, x1M: fx, y1M: fy - fd, strokeM: 0.00024 },
      { x0M: fx, y0M: fy - fd, x1M: fx - fd, y1M: fy, strokeM: 0.00024 },
    );
  }
  const natalRulesMerged = buildLineSegmentStripData(
    natalRuleSegs,
    0.000076,
    0.000020,
    ENTITY_SLOTS.BACKGROUND,
  );

  // Zenith crosshair reticle (tagged ENTITY_SLOTS.ZENITH so isolating Zenith highlights it!)
  const zr = zm.radiusMm * 0.001;
  const zenithBars = buildLineSegmentStripData([
    { x0M: zm.xM - zr, y0M: zm.yM, x1M: zm.xM + zr, y1M: zm.yM, strokeM: 0.00022, entityIndex: ENTITY_SLOTS.ZENITH },
    { x0M: zm.xM, y0M: zm.yM - zr, x1M: zm.xM, y1M: zm.yM + zr, strokeM: 0.00022, entityIndex: ENTITY_SLOTS.ZENITH },
  ], 0.000090, 0.000020, ENTITY_SLOTS.ZENITH);
  const zenithRing = buildCircularRingStripData(
    zm.xM, zm.yM, zr * 0.45, 0.00020, 0.000090, 0.000020, 32, ENTITY_SLOTS.ZENITH,
  );

  const neatlineParts = [outerFrame, innerFrame];
  const horizonParts = [innerRim, outerRim, ticks];

  return {
    frameMerged: mergeRawGeometries([...neatlineParts, ...horizonParts]),
    neatlineMerged: mergeRawGeometries(neatlineParts),
    horizonRimMerged: mergeRawGeometries(horizonParts),
    natalRulesMerged,
    zenithMerged: mergeRawGeometries([zenithBars, zenithRing]),
  };
}

// ---------------------------------------------------------------------------
// Locked Outer Instrument Collar & Exterior Aperture Mask (Stage Zoom Mode)
// Pure-math, zero-DOM, zero-Three.js dependency.
// ---------------------------------------------------------------------------

/**
 * Build a flat CCW annular mask ring strictly outside `innerRM` out to `outerRM`,
 * centered at local `(0, 0)`, with upward `(0, 0, 1)` normals.
 */
function buildFlatAnnulusData(
  innerRM,
  outerRM,
  segments = 256,
  entityIndex = ENTITY_SLOTS.BACKGROUND,
) {
  const segs = Math.max(32, Math.round(segments));
  const vertCount = segs * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const entityIndices = new Float32Array(vertCount);
  const indices = new Uint32Array(segs * 6);

  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const a = t * Math.PI * 2.0;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const vIn = i * 2;
    const vOut = vIn + 1;

    positions[vIn * 3 + 0] = innerRM * ca;
    positions[vIn * 3 + 1] = innerRM * sa;
    positions[vIn * 3 + 2] = 0.0;
    normals[vIn * 3 + 0] = 0.0;
    normals[vIn * 3 + 1] = 0.0;
    normals[vIn * 3 + 2] = 1.0;
    uvs[vIn * 2 + 0] = t;
    uvs[vIn * 2 + 1] = 0.0;
    entityIndices[vIn] = entityIndex;

    positions[vOut * 3 + 0] = outerRM * ca;
    positions[vOut * 3 + 1] = outerRM * sa;
    positions[vOut * 3 + 2] = 0.0;
    normals[vOut * 3 + 0] = 0.0;
    normals[vOut * 3 + 1] = 0.0;
    normals[vOut * 3 + 2] = 1.0;
    uvs[vOut * 2 + 0] = t;
    uvs[vOut * 2 + 1] = 1.0;
    entityIndices[vOut] = entityIndex;

    const j = (i + 1) % segs;
    const nIn = j * 2;
    const nOut = nIn + 1;
    const idxOff = i * 6;
    // CCW upward (+Z) winding
    indices[idxOff + 0] = vIn;
    indices[idxOff + 1] = vOut;
    indices[idxOff + 2] = nOut;
    indices[idxOff + 3] = vIn;
    indices[idxOff + 4] = nOut;
    indices[idxOff + 5] = nIn;
  }

  return { positions, normals, uvs, entityIndices, indices };
}

/**
 * Compute deterministic locked-aperture collar tracking state for any zoom, pan,
 * and compass bearing. Strictly obeys Law 2 via `toFiniteNumberOrNull`.
 */
export function computeCollarTrackingState({
  zoom = 1.0,
  panX = 0.0,
  panY = 0.0,
  compassBearingDeg = null,
  discRM = SHEET.discRM,
} = {}) {
  const rawZoom = toFiniteNumberOrNull(zoom);
  const effectiveZoom = Math.max(0.5, Math.min(10.0, rawZoom !== null ? rawZoom : 1.0));
  const collarScale = 1.0 / effectiveZoom;
  const isZoomed = effectiveZoom > 1.002;

  const safeDiscRaw = toFiniteNumberOrNull(discRM);
  const safeDiscRM = safeDiscRaw !== null && safeDiscRaw > 0 ? safeDiscRaw : SHEET.discRM;

  const safePanX = toFiniteNumberOrNull(panX) ?? 0.0;
  const safePanY = toFiniteNumberOrNull(panY) ?? 0.0;
  const panDistanceM = Math.hypot(safePanX, safePanY);
  const panFrac = Math.min(1.0, panDistanceM / Math.max(1e-6, safeDiscRM));
  const hasPanBearing = panDistanceM > 1e-4;

  const rawBearing = toFiniteNumberOrNull(compassBearingDeg);
  const normBearingDeg = rawBearing !== null ? (((rawBearing % 360) + 360) % 360) : null;
  const bearingRad = normBearingDeg !== null ? (normBearingDeg * Math.PI) / 180.0 : 0.0;

  // Rotate screen-space pan (safePanX, safePanY) by compass bearing into world-space XY
  // matching `engine.js` orthoCam basis: right = (cosB, +sinB), up = (-sinB, cosB).
  const cosB = Math.cos(bearingRad);
  const sinB = Math.sin(bearingRad);
  const worldPanX = safePanX * cosB - safePanY * sinB;
  const worldPanY = safePanX * sinB + safePanY * cosB;

  // Disc azimuth convention matches `buildHorizonTicksAndNumerals`:
  // theta = (90 + az) % 360 -> 0° N (+Y), 90° E (-X), 180° S (-Y), 270° W (+X)
  const panBearingRad = hasPanBearing ? Math.atan2(worldPanY, worldPanX) : Math.PI * 0.5;
  const panBearingAzDeg = hasPanBearing
    ? round4((((panBearingRad * 180.0) / Math.PI - 90.0) % 360.0 + 360.0) % 360.0)
    : null;

  const trackingAzimuthDeg = normBearingDeg !== null
    ? normBearingDeg
    : (panBearingAzDeg !== null ? panBearingAzDeg : 0.0);
  const trackingAzimuthRad = (trackingAzimuthDeg * Math.PI) / 180.0;

  // Screen-space apparent rotation of the true-North collar dial (camera up rotates by +bearingRad)
  const hasCompassRotation = normBearingDeg !== null
    && Math.min(normBearingDeg, 360.0 - normBearingDeg) > 0.05;
  const isApertureLocked = isZoomed || hasCompassRotation;
  const dialRotationRad = normBearingDeg !== null ? -bearingRad : 0.0;
  // Counter-rotation applied to the exterior chalkboard aperture mask so it stays 100% stationary
  // on screen while the sky inside the circular instrument rotates under camera roll `bearingRad`.
  const maskCounterRotationRad = hasCompassRotation ? bearingRad : 0.0;

  // World-space XY angle of the subtle vernier bearing index stroke on the outer collar
  const indexStrokeWorldAngleRad = hasPanBearing
    ? panBearingRad
    : (Math.PI * 0.5 + bearingRad);

  const apertureMaskInnerRM = safeDiscRM;
  const apertureMaskOuterRM = Math.max(safeDiscRM * 6.5, 1.15);

  return {
    zoom: effectiveZoom,
    collarScale,
    isZoomed,
    hasCompassRotation,
    isApertureLocked,
    hideWorldHorizonRim: isApertureLocked,
    compassBearingDeg: normBearingDeg,
    trackingAzimuthDeg,
    trackingAzimuthRad,
    dialRotationRad,
    maskCounterRotationRad,
    panDistanceM,
    panFrac,
    hasPanBearing,
    panBearingRad,
    panBearingAzDeg,
    indexStrokeWorldAngleRad,
    apertureMaskInnerRM,
    apertureMaskOuterRM,
  };
}

/**
 * Build pure 3D beveled geometry data for the viewport-locked outer instrument collar
 * centered at local `(0, 0)`:
 *   - Antique double circular horizon rim + subtle outer vernier hair-ring (`rimMerged`)
 *   - Exact 72 azimuth ticks (5° minor, 15° major) + subtle cardinal/30° bearing angle strokes (`ticksMerged`)
 *   - Dynamic vernier pan/bearing index stroke centered along +X (`indexStrokeMerged`)
 *   - Exterior aperture mask ring strictly outside `r = innerRimRM` (`apertureMaskData`)
 */
export function buildLockedApertureCollarData(options = {}) {
  const innerRaw = toFiniteNumberOrNull(options.innerRimRM);
  const outerRaw = toFiniteNumberOrNull(options.outerRimRM);
  const innerStrokeRaw = toFiniteNumberOrNull(options.innerRimStrokeMm);
  const outerStrokeRaw = toFiniteNumberOrNull(options.outerRimStrokeMm);
  const maskOuterRaw = toFiniteNumberOrNull(options.maskOuterRM);
  const segRaw = toFiniteNumberOrNull(options.segments);

  const innerRimRM = innerRaw !== null && innerRaw > 0 ? innerRaw : SHEET.discRM;
  const outerRimRM = outerRaw !== null && outerRaw > innerRimRM ? outerRaw : (innerRimRM + (SHEET.discOuterRimRM - SHEET.discRM));
  const innerRimStrokeMm = innerStrokeRaw !== null && innerStrokeRaw > 0 ? innerStrokeRaw : SHEET.discInnerRimStrokeMm;
  const outerRimStrokeMm = outerStrokeRaw !== null && outerStrokeRaw > 0 ? outerStrokeRaw : SHEET.discOuterRimStrokeMm;
  const maskInnerRM = innerRimRM;
  const maskOuterRM = maskOuterRaw !== null && maskOuterRaw > outerRimRM
    ? maskOuterRaw
    : Math.max(innerRimRM * 6.5, 1.15);
  const segments = segRaw !== null && segRaw >= 32 ? Math.round(segRaw) : 256;
  const entityIndex = options.entityIndex !== undefined ? options.entityIndex : ENTITY_SLOTS.BACKGROUND;

  // 1. Antique double circular horizon rim + fine exterior vernier hairline
  const innerRim = buildCircularRingStripData(
    0.0, 0.0, innerRimRM,
    innerRimStrokeMm * 0.001, 0.000100, 0.000035, segments, entityIndex,
  );
  const outerRim = buildCircularRingStripData(
    0.0, 0.0, outerRimRM,
    outerRimStrokeMm * 0.001, 0.000084, 0.000030, segments, entityIndex,
  );
  const vernierHairRim = buildCircularRingStripData(
    0.0, 0.0, outerRimRM + 0.0016,
    0.00024, 0.000068, 0.000020, segments, entityIndex,
  );
  const rimMerged = mergeRawGeometries([innerRim, outerRim, vernierHairRim]);

  // 2. Exact 72 azimuth ticks (5° minor, 15° major) + subtle cardinal & 30° exterior angle strokes
  const ticks = [];
  const angleStrokes = [];
  const tickSegments = [];

  for (let az = 0; az < 360; az += 5) {
    const theta = (90.0 + az) % 360.0;
    const rad = (theta * Math.PI) / 180.0;
    const major = az % 15 === 0;
    const r0 = innerRimRM;
    const r1 = major ? outerRimRM : (innerRimRM + 0.0017);
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);
    const strokeMm = major ? 0.40 : 0.22;

    const tickRec = {
      azDeg: az,
      thetaDeg: round3(theta),
      major,
      x0M: round6(r0 * cosT),
      y0M: round6(r0 * sinT),
      x1M: round6(r1 * cosT),
      y1M: round6(r1 * sinT),
      strokeMm,
    };
    ticks.push(tickRec);
    tickSegments.push({
      x0M: tickRec.x0M,
      y0M: tickRec.y0M,
      x1M: tickRec.x1M,
      y1M: tickRec.y1M,
      strokeM: strokeMm * 0.001,
      entityIndex,
    });

    // Subtle exterior cardinal (90°) and zodiacal/degree (30°) bearing angle strokes
    // Terminating strictly inside outerRimRM + 0.0020 so cardinal labels at outerRimRM + 0.0040 have crisp clearance.
    if (az % 90 === 0) {
      const rExt0 = outerRimRM;
      const rExt1 = outerRimRM + 0.0020;
      const cardStroke = {
        azDeg: az,
        kind: "cardinal",
        x0M: round6(rExt0 * cosT),
        y0M: round6(rExt0 * sinT),
        x1M: round6(rExt1 * cosT),
        y1M: round6(rExt1 * sinT),
        strokeMm: 0.44,
      };
      angleStrokes.push(cardStroke);
      tickSegments.push({
        x0M: cardStroke.x0M,
        y0M: cardStroke.y0M,
        x1M: cardStroke.x1M,
        y1M: cardStroke.y1M,
        strokeM: 0.00044,
        entityIndex,
      });
      // Delicate paired flanking angle strokes (±1.2°) framing each cardinal
      for (const dDeg of [-1.2, 1.2]) {
        const fRad = ((theta + dDeg) * Math.PI) / 180.0;
        const fc = Math.cos(fRad);
        const fs = Math.sin(fRad);
        tickSegments.push({
          x0M: round6((outerRimRM + 0.0004) * fc),
          y0M: round6((outerRimRM + 0.0004) * fs),
          x1M: round6((outerRimRM + 0.0016) * fc),
          y1M: round6((outerRimRM + 0.0016) * fs),
          strokeM: 0.00022,
          entityIndex,
        });
      }
    } else if (az % 30 === 0) {
      const rExt0 = outerRimRM;
      const rExt1 = outerRimRM + 0.0016;
      const degStroke = {
        azDeg: az,
        kind: "degree30",
        x0M: round6(rExt0 * cosT),
        y0M: round6(rExt0 * sinT),
        x1M: round6(rExt1 * cosT),
        y1M: round6(rExt1 * sinT),
        strokeMm: 0.26,
      };
      angleStrokes.push(degStroke);
      tickSegments.push({
        x0M: degStroke.x0M,
        y0M: degStroke.y0M,
        x1M: degStroke.x1M,
        y1M: degStroke.y1M,
        strokeM: 0.00026,
        entityIndex,
      });
    }
  }

  const ticksMerged = buildLineSegmentStripData(tickSegments, 0.000084, 0.000025, entityIndex);

  // 3. Dynamic vernier pan/bearing index stroke centered along +X (angle = 0)
  // Terminates at outerRimRM + 0.0020 so it never collides with locked horizon cardinals/numerals.
  const idxSegs = [
    {
      x0M: outerRimRM + 0.0003,
      y0M: 0.0,
      x1M: outerRimRM + 0.0020,
      y1M: 0.0,
      strokeM: 0.00042,
      entityIndex,
    },
  ];
  for (const dDeg of [-1.8, 1.8]) {
    const fRad = (dDeg * Math.PI) / 180.0;
    const fc = Math.cos(fRad);
    const fs = Math.sin(fRad);
    idxSegs.push({
      x0M: round6((outerRimRM + 0.0003) * fc),
      y0M: round6((outerRimRM + 0.0003) * fs),
      x1M: round6((outerRimRM + 0.0016) * fc),
      y1M: round6((outerRimRM + 0.0016) * fs),
      strokeM: 0.00022,
      entityIndex,
    });
  }
  const indexStrokeMerged = buildLineSegmentStripData(idxSegs, 0.000094, 0.000026, entityIndex);

  // 4. Exterior aperture mask ring strictly outside `r = maskInnerRM`
  const apertureMaskData = buildFlatAnnulusData(maskInnerRM, maskOuterRM, segments, entityIndex);

  return {
    innerRimRM,
    outerRimRM,
    maskInnerRM,
    maskOuterRM,
    tickCount: ticks.length,
    ticks,
    angleStrokes,
    rimMerged,
    ticksMerged,
    indexStrokeMerged,
    collarMerged: mergeRawGeometries([rimMerged, ticksMerged]),
    apertureMaskData,
  };
}
