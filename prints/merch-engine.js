/**
 * Pathfindr — Unified Celestial Merch Engine (`prints/merch-engine.js`)
 * =====================================================================
 * Deterministic, print-calibrated artwork compositor shared across:
 *   - Homepage live keepsake studio (`/`)
 *   - Celestial Shop configurator & checkout (`/prints/`)
 *   - Offline 300 DPI supplier verification & QA pipelines
 *
 * Design & Production Invariants:
 *   1. Single Canonical Plate Aesthetic: Wall Prints & 5×7 Tarot Fronts share
 *      the exact same engraved celestial sky globe + live Ephemeris Natalis,
 *      natively laid out for each physical aspect ratio with ZERO side-clipping.
 *   2. Print-Legibility Boldness Pass: Enlarged sky globe, thickened engraved
 *      linework & double rims, and boosted outer typography + Ephemeris sizes
 *      so small-format prints (4×6 / 5×7 tarot cards) and DTG shirts print crisp.
 *   3. Ornate Personalized Tarot Back: 5×7 22k gold-foil esoteric border with
 *      corner rosettes, 72-tick vernier sanctum, personalized 4×4 Magic Square,
 *      and lower Ephemeris Natalis ledger.
 *   4. Borderless Heavyweight Tee Back (V6+): Extracts ONLY the circular sky
 *      globe (ZERO card box!), scales it big across the shoulder blades, crowns
 *      it with curved coordinates & date/time, and places a borderless open-rule
 *      EPHEMERIS NATALIS directly underneath linking to the front Magic Square.
 *   5. Exact `SHEET` Geometry Extraction: Uses canonical `heavens/src/contracts.js`
 *      disc coordinates so theme switches across all 8 presets NEVER crop or clip.
 */

import { SHEET } from "../heavens/src/contracts.js";
import { toFiniteNumberOrNull } from "../heavens/src/ephemeris/compass-engine.js";
import { PLATE_THEMES, DEFAULT_PLATE_THEME } from "./catalog-ssot.mjs";

export const MERCH_ENGINE_VERSION = "2.1.0";

// Vercel serverless JSON body limit is 4.5 MB; keep total serialized checkout payloads <= 3.8 MB.
export const MAX_CHECKOUT_PAYLOAD_BYTES = 3_800_000;

// Exact physical aspect-matched upload masters for Prodigi posters (ZERO fillPrintArea border crop!)
export const POSTER_UPLOAD_SPECS = Object.freeze({
  "8x10": Object.freeze({ size: "8x10", width: 2400, height: 3000, aspectRatio: 8 / 10, dpi: 300 }),
  "12x16": Object.freeze({ size: "12x16", width: 2700, height: 3600, aspectRatio: 12 / 16, dpi: 225 }),
  "16x20": Object.freeze({ size: "16x20", width: 2880, height: 3600, aspectRatio: 16 / 20, dpi: 180 }),
  "18x24": Object.freeze({ size: "18x24", width: 2700, height: 3600, aspectRatio: 18 / 24, dpi: 150 }),
  "24x36": Object.freeze({ size: "24x36", width: 2600, height: 3900, aspectRatio: 24 / 36, dpi: 108 }),
});

export function getPosterUploadDimensions(sizeId) {
  const key = String(sizeId || "16x20").trim().toLowerCase();
  return POSTER_UPLOAD_SPECS[key] || POSTER_UPLOAD_SPECS["16x20"];
}

// Exact supplier print specs (dimensions in inches & 300 DPI pixel masters)
export const MERCH_SPECS = Object.freeze({
  tarot_5x7: Object.freeze({
    id: "tarot_5x7",
    supplier: "qpmn",
    widthIn: 5.0,
    heightIn: 7.0,
    widthMm: 127.0,
    heightMm: 177.8,
    thicknessMm: 0.45,
    cornerRadiusMm: 3.0,
    dpi: 300,
    masterW: 1500,
    masterH: 2100,
    previewW: 750,
    previewH: 1050,
    // Small-format legibility multipliers (chunkier ink & larger globe/text for 4×6 & 5×7)
    globeWidthFrac: 0.855,
    strokeBoost: 1.32,
    textBoost: 1.24,
  }),
  poster_8x10: Object.freeze({
    id: "poster_8x10",
    supplier: "prodigi",
    widthIn: 8.0,
    heightIn: 10.0,
    dpi: 300,
    masterW: 2400,
    masterH: 3000,
    previewW: 800,
    previewH: 1000,
    globeWidthFrac: 0.84,
    strokeBoost: 1.18,
    textBoost: 1.14,
  }),
  poster_12x16: Object.freeze({
    id: "poster_12x16",
    supplier: "prodigi",
    widthIn: 12.0,
    heightIn: 16.0,
    dpi: 300,
    masterW: 3600,
    masterH: 4800,
    previewW: 750,
    previewH: 1000,
    globeWidthFrac: 0.85,
    strokeBoost: 1.14,
    textBoost: 1.12,
  }),
  poster_16x20: Object.freeze({
    id: "poster_16x20",
    supplier: "prodigi",
    widthIn: 16.0,
    heightIn: 20.0,
    dpi: 300,
    masterW: 4800,
    masterH: 6000,
    previewW: 800,
    previewH: 1000,
    globeWidthFrac: 0.84,
    strokeBoost: 1.10,
    textBoost: 1.10,
  }),
  poster_18x24: Object.freeze({
    id: "poster_18x24",
    supplier: "prodigi",
    widthIn: 18.0,
    heightIn: 24.0,
    dpi: 300,
    masterW: 5400,
    masterH: 7200,
    previewW: 750,
    previewH: 1000,
    globeWidthFrac: 0.85,
    strokeBoost: 1.08,
    textBoost: 1.08,
  }),
  poster_24x36: Object.freeze({
    id: "poster_24x36",
    supplier: "prodigi",
    widthIn: 24.0,
    heightIn: 36.0,
    dpi: 300,
    masterW: 7200,
    masterH: 10800,
    previewW: 700,
    previewH: 1050,
    globeWidthFrac: 0.86,
    strokeBoost: 1.06,
    textBoost: 1.06,
  }),
  tee_front: Object.freeze({
    id: "tee_front",
    supplier: "printify",
    widthIn: 3.55,
    heightIn: 4.13,
    dpi: 300,
    masterW: 1600,
    masterH: 1860,
    previewW: 520,
    previewH: 604,
    printifyCanvasW: 4500,
    printifyCanvasH: 5400,
  }),
  tee_back: Object.freeze({
    id: "tee_back",
    supplier: "printify",
    // Enlarged shoulder-blade globe + spaced borderless ephemeris underneath (~13.9" x 18.5" on Size L)
    widthIn: 13.90,
    heightIn: 18.50,
    dpi: 300,
    masterW: 2600,
    masterH: 3467,
    previewW: 900,
    previewH: 1200,
    printifyCanvasW: 4500,
    printifyCanvasH: 5400,
    strokeBoost: 1.35,
    textBoost: 1.28,
  }),
});

// Normalized sky disc center & radius inside the canonical 4:5 WebGL plate (`contracts.js` SHEET)
export const PLATE_DISC_NORM = Object.freeze({
  cx: 0.5 + SHEET.discCxM / SHEET.widthM,                   // 0.50000
  cy: 0.5 - SHEET.discCyM / SHEET.heightM,                  // 0.44685
  innerR: SHEET.discRM / SHEET.widthM,                      // 0.40600 (relative to plate width)
  outerR: SHEET.discOuterRimRM / SHEET.widthM,              // 0.41289 (relative to plate width)
  // Slightly beyond outer rim to include horizon tick numerals cleanly when needed
  withTicksR: (SHEET.discOuterRimRM + 0.0085) / SHEET.widthM, // 0.43381
});

const MONTH_UPPER = Object.freeze([
  "JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE",
  "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER",
]);

const MONTH_SHORT = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

const SIGN_ELEMENTS = Object.freeze({
  Aries: "Fire", Leo: "Fire", Sagittarius: "Fire",
  Taurus: "Earth", Virgo: "Earth", Capricorn: "Earth",
  Gemini: "Air", Libra: "Air", Aquarius: "Air",
  Cancer: "Water", Scorpio: "Water", Pisces: "Water",
});

const ROMAN_HOUSES = Object.freeze([
  "", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII",
]);

function asTextGlyph(g) {
  if (!g) return "";
  return String(g)
    .replace(/\uFE0F/g, "")
    .replace(/([\u2600-\u27BF])/g, "$1\uFE0E");
}

function toRomanNumeral(num) {
  const n = Math.trunc(Number(num));
  if (!Number.isFinite(n) || n <= 0 || n >= 4000) return String(num || "");
  const map = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
    [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
    [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let rem = n;
  let out = "";
  for (const [v, s] of map) {
    while (rem >= v) {
      out += s;
      rem -= v;
    }
  }
  return out;
}

export function formatRomanEpochDate(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return "EPHEMERIS NATALIS";
  const mo = toRomanNumeral(parseInt(m[2], 10));
  const dy = toRomanNumeral(parseInt(m[3], 10));
  const yr = toRomanNumeral(parseInt(m[1], 10));
  return `${yr} · ${mo} · ${dy}`;
}

export function formatDateTimeLine(dateStr, timeStr, tzLabel, useExactTime) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  const datePart = m
    ? `${MONTH_UPPER[Math.max(0, Math.min(11, parseInt(m[2], 10) - 1))]} ${parseInt(m[3], 10)}, ${m[1]}`
    : String(dateStr || "").toUpperCase();
  if (useExactTime && timeStr) {
    const hm = String(timeStr).slice(0, 5);
    return `${datePart}  ·  ${hm} ${String(tzLabel || "UTC").toUpperCase()}`;
  }
  return datePart;
}

export function formatDmsCoordPair(latDeg, lonDeg) {
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lat === null || lon === null) return "";
  const fmt = (v, pos, neg) => {
    const hemi = v >= 0 ? pos : neg;
    const abs = Math.abs(v);
    const d = Math.floor(abs);
    const min = Math.round((abs - d) * 60);
    const dd = min === 60 ? d + 1 : d;
    const mm = min === 60 ? 0 : min;
    return `${dd}° ${String(mm).padStart(2, "0")}′ ${hemi}`;
  };
  return `${fmt(lat, "N", "S")}  ·  ${fmt(lon, "E", "W")}`;
}

export function formatLstLabel(lstDeg) {
  const deg = toFiniteNumberOrNull(lstDeg);
  if (deg === null) return "";
  const totalMin = Math.round((((deg % 360) + 360) % 360) * 4);
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  return `LST ${String(hh).padStart(2, "0")}H ${String(mm).padStart(2, "0")}M`;
}

/**
 * Build a unified, Law 1–3 compliant Ephemeris & Magic Square data model
 * shared identically by the Plate Center Ephemeris, Tarot Front/Back,
 * Wall Print, Tee Front Magic Square, and Tee Back Borderless Ephemeris.
 */
export function buildUnifiedMerchModel({
  birthChart = null,
  skyState = null,
  skyMode = "birth",
  printTier = "spotlight", // "clean" | "spotlight" | "work"
  dateStr = "",
  timeStr = "12:00",
  useExactTime = false,
  timeUnknown = undefined,
  location = {},
  customName = "",
  customTitle = "",
  presetId = DEFAULT_PLATE_THEME,
} = {}) {
  const normalizedSkyMode = ["tonight", "birth", "preselected", "custom"].includes(String(skyMode || "").toLowerCase())
    ? String(skyMode).toLowerCase()
    : "birth";
  const ephemerisTitle = normalizedSkyMode === "tonight"
    ? "EPHEMERIS NOCTIS"
    : normalizedSkyMode === "birth"
      ? "EPHEMERIS NATALIS"
      : "EPHEMERIS CAELI";
  const isTimeUnknown = Boolean(timeUnknown ?? birthChart?.timeUnknown ?? !useExactTime);
  const exactTimeActive = Boolean(useExactTime) && !isTimeUnknown;

  const cityRaw = String(location?.label || location?.locationName || "Maui, Hawaiʻi").trim();
  const cityShort = String(location?.titleLocation || cityRaw.split(",")[0] || "MAUI").trim().toUpperCase();
  const tzLabel = String(skyState?.tzLabel || location?.tzLabel || "UTC").toUpperCase();
  const cleanTitle = String(customTitle || "").trim();
  const cleanName = String(customName || "").trim();

  // Never say "THE NIGHT..." — always "THE CELESTIAL SKY OVER <CITY>" unless user provides custom title
  const plateCrown = cleanTitle
    ? cleanTitle.toUpperCase()
    : cleanName
      ? `${cleanName.toUpperCase()}  ·  THE CELESTIAL SKY OVER ${cityShort}`
      : `THE CELESTIAL SKY OVER ${cityRaw.toUpperCase()}`;

  const dateTimeLine = formatDateTimeLine(dateStr, timeStr, tzLabel, exactTimeActive);
  const coordsLine = formatDmsCoordPair(location?.latDeg, location?.lonDeg);
  const lstLine = exactTimeActive ? formatLstLabel(skyState?.timeState?.lstDeg ?? skyState?.lstDeg) : "";
  const romanEpoch = formatRomanEpochDate(dateStr);

  // Build 12 canonical natal cells (Sun, Moon, Asc/South Node, North Node, Mercury..Pluto)
  const cells = [];
  const hasSsotTally = Boolean(
    birthChart?.elementTally &&
    typeof birthChart.elementTally === "object" &&
    ["Fire", "Air", "Earth", "Water"].some((el) => toFiniteNumberOrNull(birthChart.elementTally[el]) !== null)
  );
  const tally = { Fire: 0, Air: 0, Earth: 0, Water: 0 };
  if (hasSsotTally) {
    for (const el of ["Fire", "Air", "Earth", "Water"]) {
      const v = toFiniteNumberOrNull(birthChart.elementTally[el]);
      tally[el] = v !== null ? Math.round(v) : 0;
    }
  }

  const fmtDegMin = (obj) => {
    if (!obj) return "";
    if (obj.degFormatted) return String(obj.degFormatted);
    const degVal = toFiniteNumberOrNull(obj.degInSign);
    if (degVal === null) return "";
    // Match astrology.js / truth-engine.js SSOT floor semantics (never rolls 14°59.7′ to 14°00′)
    const clamped = Math.max(0, degVal);
    const d = Math.floor(clamped);
    const m = Math.min(59, Math.floor((clamped - d) * 60));
    return `${String(d).padStart(2, "0")}°${String(m).padStart(2, "0")}′`;
  };

  const pushCell = ({ body, glyph, signName, signGlyph, degLabel, houseNum = null, isRetrograde = false, isBig = false }) => {
    if (!hasSsotTally && body !== "North Node" && body !== "South Node" && signName && SIGN_ELEMENTS[signName]) {
      tally[SIGN_ELEMENTS[signName]] += 1;
    }
    const hNum = toFiniteNumberOrNull(houseNum);
    cells.push({
      body,
      glyph: asTextGlyph(glyph),
      signName: signName || "",
      signGlyph: asTextGlyph(signGlyph),
      degLabel: degLabel || "",
      house: hNum !== null && hNum >= 1 && hNum <= 12 ? ROMAN_HOUSES[Math.trunc(hNum)] : "",
      isRetrograde: Boolean(isRetrograde),
      isBig: Boolean(isBig),
    });
  };

  if (birthChart) {
    const placements = Array.isArray(birthChart.placements) ? birthChart.placements : [];
    const byName = new Map(placements.map((p) => [p.name, p]));

    const sunP = byName.get("Sun");
    if (birthChart.sunSign || sunP) {
      pushCell({
        body: "Sun",
        glyph: "☉",
        signName: birthChart.sunSign?.name || sunP?.sign,
        signGlyph: birthChart.sunSign?.glyph || sunP?.glyph,
        degLabel: fmtDegMin(birthChart.sunSign || sunP),
        houseNum: exactTimeActive ? sunP?.house : null,
        isBig: true,
      });
    }
    const moonP = byName.get("Moon");
    if (birthChart.moonSign || moonP) {
      pushCell({
        body: "Moon",
        glyph: "☽",
        signName: birthChart.moonSign?.name || moonP?.sign,
        signGlyph: birthChart.moonSign?.glyph || moonP?.glyph,
        degLabel: fmtDegMin(birthChart.moonSign || moonP),
        houseNum: exactTimeActive ? moonP?.house : null,
        isBig: true,
      });
    }
    // Slot 3: Ascendant ONLY when exact birth time is provided (Law 3); otherwise True South Node
    if (exactTimeActive && birthChart.risingSign) {
      pushCell({
        body: "Ascendant",
        glyph: "ASC",
        signName: birthChart.risingSign.name,
        signGlyph: birthChart.risingSign.glyph,
        degLabel: fmtDegMin(birthChart.risingSign),
        houseNum: 1,
        isBig: true,
      });
    } else if (birthChart.southNodeSign) {
      pushCell({
        body: "South Node",
        glyph: "☋",
        signName: birthChart.southNodeSign.name,
        signGlyph: birthChart.southNodeSign.glyph,
        degLabel: fmtDegMin(birthChart.southNodeSign),
        isBig: true,
      });
    }
    if (birthChart.northNodeSign) {
      pushCell({
        body: "North Node",
        glyph: "☊",
        signName: birthChart.northNodeSign.name,
        signGlyph: birthChart.northNodeSign.glyph,
        degLabel: fmtDegMin(birthChart.northNodeSign),
        houseNum: exactTimeActive ? birthChart.northNodeSign.house : null,
        isBig: true,
      });
    }

    for (const bodyName of ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
      const p = byName.get(bodyName);
      if (!p) continue;
      pushCell({
        body: bodyName,
        glyph: p.symbol || "✦",
        signName: p.sign,
        signGlyph: p.glyph,
        degLabel: fmtDegMin(p),
        houseNum: exactTimeActive ? p.house : null,
        isRetrograde: p.isRetrograde,
      });
    }

    // Fallback element tally includes Midheaven on exact-time charts to match astrology.js SSOT (12 exact / 10 Noon)
    if (!hasSsotTally && exactTimeActive && birthChart.mcSign?.name && SIGN_ELEMENTS[birthChart.mcSign.name]) {
      tally[SIGN_ELEMENTS[birthChart.mcSign.name]] += 1;
    }
  }

  const normalizedPrintTier = ["clean", "spotlight", "work"].includes(String(printTier || "").toLowerCase())
    ? String(printTier).toLowerCase()
    : "spotlight";
  const visiblePlanetsUv = [];
  const uvByPlanetName = new Map();
  if (Array.isArray(skyState?.planets)) {
    for (const pl of skyState.planets) {
      const u = toFiniteNumberOrNull(pl?.u);
      const v = toFiniteNumberOrNull(pl?.v);
      if (u === null || v === null || !pl?.visible) continue;
      if (pl.name === "Sun" && skyState.showSun === false) continue;
      if (Math.hypot(u, v) > 0.995) continue;
      const rec = {
        name: pl.name,
        symbol: asTextGlyph(pl.symbol || ""),
        u,
        v,
        altDeg: toFiniteNumberOrNull(pl.altDeg) ?? 0,
      };
      visiblePlanetsUv.push(rec);
      uvByPlanetName.set(pl.name, rec);
    }
  }
  const workAspects = [];
  if (Array.isArray(birthChart?.natalAspects)) {
    for (const asp of birthChart.natalAspects) {
      const a = uvByPlanetName.get(asp.bodyA);
      const b = uvByPlanetName.get(asp.bodyB);
      if (!a || !b) continue;
      workAspects.push({
        bodyA: asp.bodyA,
        bodyB: asp.bodyB,
        aspect: asp.aspect || asp.name || "Aspect",
        symbol: asp.aspectSymbol || asp.symbol || "✦",
        orbDeg: toFiniteNumberOrNull(asp.orbDeg) ?? 0,
        u1: a.u,
        v1: a.v,
        u2: b.u,
        v2: b.v,
      });
    }
  }

  return {
    presetId,
    skyMode: normalizedSkyMode,
    printTier: normalizedPrintTier,
    ephemerisTitle,
    theme: PLATE_THEMES[presetId] || PLATE_THEMES[DEFAULT_PLATE_THEME],
    customName: cleanName,
    customTitle: cleanTitle,
    plateCrown,
    cityRaw,
    cityShort,
    dateStr,
    timeStr,
    tzLabel,
    useExactTime: exactTimeActive,
    timeUnknown: isTimeUnknown,
    dateTimeLine,
    coordsLine,
    lstLine,
    romanEpoch,
    sunSign: birthChart?.sunSign?.name || "SOL",
    sunGlyph: asTextGlyph(birthChart?.sunSign?.glyph || "☉"),
    moonSign: birthChart?.moonSign?.name || "",
    moonGlyph: asTextGlyph(birthChart?.moonSign?.glyph || "☽"),
    risingSign: exactTimeActive && birthChart?.risingSign ? birthChart.risingSign.name : "",
    risingGlyph: exactTimeActive && birthChart?.risingSign ? asTextGlyph(birthChart.risingSign.glyph || "") : "",
    footerLabel: cleanName
      ? `${cleanName.toUpperCase()}  ·  ${cityShort}`
      : `${cityShort}  ·  PATHFINDR`,
    cells: cells.slice(0, 12),
    elementTally: tally,
    visiblePlanetsUv,
    workAspects,
  };
}

// =========================================================================
// Safe Canvas Helpers & Ink-Legibility Primitives
// =========================================================================

function loadImage(src) {
  return new Promise((resolve) => {
    if (!src || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawFourPointStar(ctx, cx, cy, rOuter, rInner, fillStyle) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function drawDiamond(ctx, cx, cy, r, fillStyle) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

/**
 * Draw "The Work" Pathfindr Brass Celestial Compass, Cardinal Reticles, Planetary
 * Compass Medallions & Live Ptolemaic Aspect/Conjunction Geometry directly onto any sky disc
 * (shared across Live Store Preview, Tarot Front, T-Shirt Back, and Archival Prints).
 */
export function drawTheWorkCompassOverlay(ctx, discCx, discCy, discRadius, model, { hi, main, rule, showOutsideRim = true, innerScale = 0.9833 } = {}) {
  if (!model || model.printTier !== "work") return;
  const r = discRadius;
  const s = r / 420;

  ctx.save();

  // 1. Engraved Outer Brass Compass Bezel & 360° Degree Scale
  if (showOutsideRim) {
    ctx.strokeStyle = main;
    ctx.lineWidth = Math.max(1.2, 2.0 * s);
    ctx.beginPath();
    ctx.arc(discCx, discCy, r * 1.028, 0, Math.PI * 2);
    ctx.stroke();

    for (let deg = 0; deg < 360; deg += 5) {
      const rad = ((deg - 90) * Math.PI) / 180;
      const isCardinal = deg % 90 === 0;
      const isMajor = deg % 30 === 0;
      const r0 = r * (isCardinal ? 0.955 : isMajor ? 0.972 : 0.985);
      const r1 = r * (isCardinal ? 1.044 : isMajor ? 1.028 : 1.012);
      ctx.strokeStyle = isCardinal ? hi : isMajor ? main : rule;
      ctx.lineWidth = Math.max(0.9, (isCardinal ? 2.8 : isMajor ? 1.8 : 0.95) * s);
      ctx.beginPath();
      ctx.moveTo(discCx + Math.cos(rad) * r0, discCy + Math.sin(rad) * r0);
      ctx.lineTo(discCx + Math.cos(rad) * r1, discCy + Math.sin(rad) * r1);
      ctx.stroke();
    }

    // Cardinal N / E / S / W Compass Rose Pointers + Diamonds
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      drawDiamond(ctx, discCx + dx * r * 1.048, discCy + dy * r * 1.048, 5.2 * s, hi);
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(discCx, discCy, r * 0.992, 0, Math.PI * 2);
  ctx.clip();

  // 2. Fine Engraved Compass Meridian & Altitude Concentric Rings (subtle, museum-crisp)
  ctx.save();
  ctx.strokeStyle = rule;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = Math.max(0.75, 1.15 * s);
  ctx.setLineDash([6 * s, 8 * s]);
  ctx.beginPath();
  ctx.moveTo(discCx, discCy - r * 0.96);
  ctx.lineTo(discCx, discCy + r * 0.96);
  ctx.moveTo(discCx - r * 0.96, discCy);
  ctx.lineTo(discCx + r * 0.96, discCy);
  ctx.stroke();
  ctx.setLineDash([3 * s, 9 * s]);
  ctx.beginPath();
  ctx.arc(discCx, discCy, r * 0.50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Engraved Zenith Brass Compass Rose Reticle
  ctx.strokeStyle = main;
  ctx.lineWidth = Math.max(1.0, 1.55 * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, 19 * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = hi;
  ctx.lineWidth = Math.max(0.9, 1.3 * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, 10 * s, 0, Math.PI * 2);
  ctx.moveTo(discCx - 34 * s, discCy);
  ctx.lineTo(discCx - 12 * s, discCy);
  ctx.moveTo(discCx + 12 * s, discCy);
  ctx.lineTo(discCx + 34 * s, discCy);
  ctx.moveTo(discCx, discCy - 34 * s);
  ctx.lineTo(discCx, discCy - 12 * s);
  ctx.moveTo(discCx, discCy + 12 * s);
  ctx.lineTo(discCx, discCy + 34 * s);
  ctx.stroke();
  drawFourPointStar(ctx, discCx, discCy, 6.2 * s, 2.0 * s, hi);

  // 4. Live Ptolemaic Aspect & Conjunction Geometry Arcs from reading engine
  const toDiscPx = (u, v) => [discCx + u * r * innerScale, discCy - v * r * innerScale];
  const aspects = Array.isArray(model.workAspects) ? model.workAspects.slice(0, 10) : [];
  for (const asp of aspects) {
    const [x1, y1] = toDiscPx(asp.u1, asp.v1);
    const [x2, y2] = toDiscPx(asp.u2, asp.v2);
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const isConj = /conjunct/i.test(asp.aspect || "");
    const isHard = /square|oppos/i.test(asp.aspect || "");

    if (isConj || dist < 28 * s) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const cr = Math.max(22 * s, dist * 0.72 + 14 * s);
      ctx.strokeStyle = hi;
      ctx.lineWidth = Math.max(1.4, 2.3 * s);
      ctx.beginPath();
      ctx.arc(mx, my, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = main;
      ctx.lineWidth = Math.max(0.9, 1.35 * s);
      ctx.setLineDash([5 * s, 4 * s]);
      ctx.beginPath();
      ctx.arc(mx, my, cr + 9 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Gentle geodesic curve toward zenith for luminous brass aspect arc readability
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const cpx = mx + (discCx - mx) * 0.22;
      const cpy = my + (discCy - my) * 0.22;
      ctx.strokeStyle = isHard ? hi : main;
      ctx.lineWidth = Math.max(1.2, (isHard ? 2.1 : 1.75) * s);
      ctx.setLineDash(isHard ? [9 * s, 5 * s] : []);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(cpx, cpy, x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Engraved midpoint aspect glyph medallion (☌ △ □ ☍ ⚹)
      const qx = 0.25 * x1 + 0.5 * cpx + 0.25 * x2;
      const qy = 0.25 * y1 + 0.5 * cpy + 0.25 * y2;
      ctx.strokeStyle = hi;
      ctx.lineWidth = Math.max(1.0, 1.4 * s);
      ctx.beginPath();
      ctx.arc(qx, qy, 10.5 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = hi;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 ${Math.round(13.5 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(asp.symbol || "✦", qx, qy + 0.5 * s);
    }
  }

  // 5. Signature Brass Dividers Compass Arc between primary visible luminaries/planets
  const planets = Array.isArray(model.visiblePlanetsUv) ? model.visiblePlanetsUv : [];
  if (planets.length >= 2) {
    const pA = planets[0];
    const pB = planets[1];
    const [ax, ay] = toDiscPx(pA.u, pA.v);
    const [bx, by] = toDiscPx(pB.u, pB.v);
    const spanPx = Math.hypot(bx - ax, by - ay);
    if (spanPx > 32 * s) {
      // Compass divider legs converging gently toward a brass pivot point above midpoint
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      const nx = -(by - ay) / spanPx;
      const ny = (bx - ax) / spanPx;
      // Pick normal side closer to zenith center so dividers stay cleanly inside the sky disc
      const d1 = Math.hypot(mx + nx * 40 - discCx, my + ny * 40 - discCy);
      const d2 = Math.hypot(mx - nx * 40 - discCx, my - ny * 40 - discCy);
      const sign = d1 <= d2 ? 1 : -1;
      const legH = Math.min(r * 0.42, Math.max(46 * s, spanPx * 0.44));
      const pivX = mx + nx * sign * legH;
      const pivY = my + ny * sign * legH;

      ctx.save();
      ctx.strokeStyle = hi;
      ctx.lineWidth = Math.max(1.1, 1.8 * s);
      ctx.beginPath();
      ctx.moveTo(pivX, pivY);
      ctx.lineTo(ax, ay);
      ctx.moveTo(pivX, pivY);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Brass pivot ring + measuring arc across the divider legs
      ctx.beginPath();
      ctx.arc(pivX, pivY, 5.5 * s, 0, Math.PI * 2);
      ctx.stroke();

      const angA = Math.atan2(ay - pivY, ax - pivX);
      const angB = Math.atan2(by - pivY, bx - pivX);
      let dAng = angB - angA;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      const arcRad = Math.hypot(ax - pivX, ay - pivY) * 0.56;
      ctx.strokeStyle = main;
      ctx.lineWidth = Math.max(1.0, 1.5 * s);
      ctx.beginPath();
      ctx.arc(pivX, pivY, arcRad, angA, angA + dAng, dAng < 0);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Double Concentric Brass Compass Reticles around Every Visible Planet (matches live app!)
  for (const pl of planets) {
    const [px, py] = toDiscPx(pl.u, pl.v);
    ctx.strokeStyle = hi;
    ctx.lineWidth = Math.max(1.15, 1.85 * s);
    ctx.beginPath();
    ctx.arc(px, py, 14.5 * s, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = main;
    ctx.lineWidth = Math.max(0.85, 1.15 * s);
    ctx.setLineDash([3.5 * s, 3.5 * s]);
    ctx.beginPath();
    ctx.arc(px, py, 21.5 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 subtle crosshair ticks on planetary compass ring
    ctx.strokeStyle = hi;
    ctx.lineWidth = Math.max(0.85, 1.2 * s);
    for (const [tx, ty] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + tx * 11.5 * s, py + ty * 11.5 * s);
      ctx.lineTo(px + tx * 19.5 * s, py + ty * 19.5 * s);
      ctx.stroke();
    }
  }

  ctx.restore();
  ctx.restore();
}

// =========================================================================
// CANONICAL ZODIAC CONSTELLATION VECTOR ENGRAVINGS (1850 ASA SMITH SANCTUM)
// =========================================================================
let _zodiacSanctumData = null;
let _zodiacSanctumPromise = null;

export function preloadZodiacSanctumVectors(url = "/prints/data/zodiac-sanctum-vectors.json") {
  if (_zodiacSanctumData) return Promise.resolve(_zodiacSanctumData);
  if (_zodiacSanctumPromise) return _zodiacSanctumPromise;
  if (typeof fetch !== "function") return Promise.resolve(null);
  _zodiacSanctumPromise = fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .then((doc) => {
      if (doc && doc.signs) _zodiacSanctumData = doc.signs;
      return _zodiacSanctumData;
    })
    .catch(() => null);
  return _zodiacSanctumPromise;
}

export function getLoadedZodiacSanctumVectors() {
  return _zodiacSanctumData;
}

function drawTierStar(ctx, cx, cy, tier, rOuter, fillStyle) {
  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  if (tier === 1) {
    for (let i = 0; i < 16; i++) {
      const ang = -Math.PI * 0.5 + (i * Math.PI) / 8;
      const r = i % 2 === 0 ? (((i >> 1) % 2 === 0) ? rOuter : rOuter * 0.72) : rOuter * 0.30;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else if (tier === 2) {
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.5 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? rOuter : rOuter * 0.29;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else if (tier === 3) {
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI * 0.5 + (i * Math.PI) / 4;
      const r = i % 2 === 0 ? rOuter : rOuter * 0.28;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  } else {
    ctx.arc(cx, cy, Math.max(2.5, rOuter * 0.55), 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawConstellationSanctum(ctx, signName, cx, cy, radius, { hi, main, rule }) {
  const map = _zodiacSanctumData;
  const key = String(signName || "Cancer").trim();
  const entry = map && (map[key] || map[Object.keys(map).find((k) => k.toLowerCase() === key.toLowerCase())]);

  if (!entry || !Array.isArray(entry.strokes) || entry.strokes.length === 0) {
    drawFourPointStar(ctx, cx, cy, radius * 0.42, radius * 0.11, hi);
    drawFourPointStar(ctx, cx, cy, radius * 0.22, radius * 0.06, main);
    return;
  }

  const artScale = radius * 0.78;
  const toX = (nx) => cx + nx * artScale;
  const toY = (ny) => cy + ny * artScale;
  const tierR = { 1: 26, 2: 20, 3: 14.5, 4: 9.5, 5: 6.0 };

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.94, 0, Math.PI * 2);
  ctx.clip();

  // 1. Copperplate constellation figure strokes (secondary hatching first, primary contours on top)
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 1 ? main : rule;
    ctx.lineWidth = pass === 1 ? 5.2 : 3.4;
    ctx.beginPath();
    for (const st of entry.strokes) {
      if ((st.p ? 1 : 0) !== pass || !st.pts || st.pts.length < 2) continue;
      ctx.moveTo(toX(st.pts[0][0]), toY(st.pts[0][1]));
      for (let i = 1; i < st.pts.length; i++) {
        ctx.lineTo(toX(st.pts[i][0]), toY(st.pts[i][1]));
      }
    }
    ctx.stroke();
  }

  // 2. Clean knockout halo behind Tier 1-3 stars so engraving lines never cut across bright stars
  const stars = Array.isArray(entry.stars) ? entry.stars : [];
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const st of stars) {
    const [nx, ny, tier] = st;
    if (tier <= 3) {
      const r = (tierR[tier] || 14) * 0.78;
      ctx.beginPath();
      ctx.arc(toX(nx), toY(ny), r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Defining 5-tier constellation stars
  const sortedStars = [...stars].sort((a, b) => (b[3] || 5) - (a[3] || 5));
  for (const st of sortedStars) {
    const [nx, ny, tier, mag] = st;
    let r = tierR[tier] || 7;
    if (tier === 2) r *= mag < 1.75 ? 1.08 : 0.94;
    drawTierStar(ctx, toX(nx), toY(ny), tier, r, tier <= 2 ? hi : main);
  }

  ctx.restore();
}

function drawCurvedArcText(ctx, text, cx, cy, radius, midAngleRad, {
  font,
  fillStyle,
  letterSpacing = 2,
  clockwise = true,
} = {}) {
  const str = String(text || "");
  if (!str) return;
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = fillStyle;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const widths = [];
  let totalW = 0;
  for (let i = 0; i < str.length; i++) {
    const w = ctx.measureText(str[i]).width;
    widths.push(w);
    totalW += w + (i < str.length - 1 ? letterSpacing : 0);
  }
  const totalAng = totalW / Math.max(1, radius);
  // In standard canvas coords (y down): top of circle is -PI/2.
  // Clockwise along top goes from more-negative angle toward 0 (+angle).
  let cur = clockwise ? (midAngleRad - totalAng / 2) : (midAngleRad + totalAng / 2);

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const half = (widths[i] * 0.5) / radius;
    const ang = clockwise ? (cur + half) : (cur - half);
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(clockwise ? (ang + Math.PI / 2) : (ang - Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    const step = (widths[i] + letterSpacing) / radius;
    cur = clockwise ? (cur + step) : (cur - step);
  }
  ctx.restore();
}

/**
 * Theme-Safe Canonical Plate Cropper (`trimCapturedPlateSafe`):
 * Mirrors the exact orthographic frustum of `heavens/src/render/engine.js`
 * `capturePosterDataUrl` (`fullScreenFraming = true`) so ALL 8 themes
 * (`ASA_SMITH_1850` through `ARCHIVAL_SUN`) crop to the exact physical `SHEET`
 * bounds with sub-pixel accuracy and ZERO cut-off!
 */
export async function trimCapturedPlateSafe(rawDataUrl) {
  if (!rawDataUrl || typeof document === "undefined") return rawDataUrl;
  const img = await loadImage(rawDataUrl);
  if (!img) return rawDataUrl;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return rawDataUrl;

  // Always use canonical desktop poster sheet geometry (matches engine.js capturePosterDataUrl at any DPR)
  const margin = 1.115;
  const baseCyM = -0.010;

  const frustumH = SHEET.heightM * margin;
  const topWorldY = baseCyM + frustumH * 0.5;
  const sheetTopWorldY = SHEET.heightM * 0.5;

  const cw = Math.min(w, Math.max(32, Math.round(w / margin)));
  const ch = Math.min(h, Math.max(32, Math.round(h / margin)));
  const sx = Math.max(0, Math.min(w - cw, Math.round((w - cw) / 2)));
  const syRaw = Math.round(((topWorldY - sheetTopWorldY) / frustumH) * h);
  const sy = Math.max(0, Math.min(h - ch, syRaw));

  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  const octx = out.getContext("2d");
  octx.drawImage(img, sx, sy, cw, ch, 0, 0, cw, ch);
  return out.toDataURL("image/png") || rawDataUrl;
}

export function resolveTeeInkColors(inkColor = null, lightGarment = false) {
  const mode = ["gold", "white", "black"].includes(String(inkColor || "").toLowerCase())
    ? String(inkColor).toLowerCase()
    : (lightGarment ? "black" : "gold");

  if (mode === "white") {
    return {
      mode: "white",
      hi: "#ffffff",
      main: "#f3efe6",
      rule: "#d7d1c5",
      ruleDim: "rgba(215, 209, 197, 0.52)",
      rgbLow: [216, 211, 202],
      rgbHigh: [255, 255, 255],
    };
  }
  if (mode === "black") {
    return {
      mode: "black",
      hi: "#141210",
      main: "#231f1b",
      rule: "#443d35",
      ruleDim: "rgba(68, 61, 53, 0.52)",
      rgbLow: [68, 58, 48],
      rgbHigh: [18, 16, 14],
    };
  }
  // Gold ink: warm antique bronze-gold on light shirts, luminous 22k gold on dark shirts
  if (lightGarment) {
    return {
      mode: "gold",
      hi: "#8f6216",
      main: "#b07d24",
      rule: "#9a6c1d",
      ruleDim: "rgba(154, 108, 29, 0.52)",
      rgbLow: [188, 138, 46],
      rgbHigh: [132, 88, 18],
    };
  }
  return {
    mode: "gold",
    hi: "#fce290",
    main: "#ecc66a",
    rule: "#cca54f",
    ruleDim: "rgba(218, 182, 100, 0.44)",
    rgbLow: [212, 168, 84],
    rgbHigh: [252, 230, 152],
  };
}

/**
 * Extract ONLY the circular sky globe from a trimmed 4:5 canonical plate
 * with optional transparent ink extraction & small-format / DTG boldness thickening.
 */
export function extractSkyDiscCanvas(plateImg, {
  diameter = 960,
  transparentBg = false,
  lightGarment = false,
  inkColor = null,
  boldBoost = 1.0,
  includeOuterTicks = true,
} = {}) {
  const c = document.createElement("canvas");
  c.width = diameter;
  c.height = diameter;
  const ctx = c.getContext("2d", { willReadFrequently: true });

  const pw = plateImg.naturalWidth || plateImg.width;
  const ph = plateImg.naturalHeight || plateImg.height;
  const srcCx = pw * PLATE_DISC_NORM.cx;
  const srcCy = ph * PLATE_DISC_NORM.cy;
  const srcR = pw * (includeOuterTicks ? PLATE_DISC_NORM.withTicksR : PLATE_DISC_NORM.outerR);

  // Clip strictly inside circular sky globe (eliminates rectangular plate neatline & corner legends)
  ctx.save();
  ctx.beginPath();
  ctx.arc(diameter / 2, diameter / 2, diameter / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(
    plateImg,
    srcCx - srcR,
    srcCy - srcR,
    srcR * 2,
    srcR * 2,
    0,
    0,
    diameter,
    diameter
  );
  ctx.restore();

  // Optional crisp linework thickening & transparent cotton-DTG ink keying
  if (transparentBg || boldBoost > 1.04) {
    try {
      const imgData = ctx.getImageData(0, 0, diameter, diameter);
      const d = imgData.data;
      const half = diameter / 2;

      // Sample paper ground brightness inside the disc (18th percentile approx via sparse grid)
      const samples = [];
      for (let y = Math.floor(diameter * 0.15); y < diameter * 0.85; y += 8) {
        for (let x = Math.floor(diameter * 0.15); x < diameter * 0.85; x += 8) {
          const dx = x - half;
          const dy = y - half;
          if (dx * dx + dy * dy > (half * 0.82) ** 2) continue;
          const off = (y * diameter + x) * 4;
          samples.push(d[off] * 0.299 + d[off + 1] * 0.587 + d[off + 2] * 0.114);
        }
      }
      samples.sort((a, b) => a - b);
      const medianLum = samples[Math.floor(samples.length * 0.5)] ?? 35;
      const isLightPlate = medianLum > 140;
      const bgFloor = isLightPlate
        ? (samples[Math.floor(samples.length * 0.82)] ?? 220)
        : (samples[Math.floor(samples.length * 0.18)] ?? 28);

      if (transparentBg) {
        // Compute clean DTG signal alpha matching `scripts/templates/tee/compose_v6.py`
        const sigBuf = new Float32Array(diameter * diameter);
        const rMax = half - 2;
        for (let y = 0; y < diameter; y++) {
          for (let x = 0; x < diameter; x++) {
            const idx = y * diameter + x;
            const dx = x - half;
            const dy = y - half;
            const rr = Math.hypot(dx, dy);
            if (rr >= rMax) {
              sigBuf[idx] = 0;
              continue;
            }
            const edgeFade = Math.min(1, (rMax - rr) / 5);
            const off = idx * 4;
            const lum = d[off] * 0.299 + d[off + 1] * 0.587 + d[off + 2] * 0.114;
            const rawDiff = isLightPlate ? Math.max(0, bgFloor - lum) : Math.max(0, lum - bgFloor);
            const denom = Math.max(90, isLightPlate ? bgFloor - 20 : 230 - bgFloor);
            const sig = Math.min(1, rawDiff / denom);
            sigBuf[idx] = sig < 0.048 ? 0 : Math.min(1, Math.pow(sig, 0.72) * 1.18 * edgeFade);
          }
        }

        // Subtle 1px print-legibility dilation when boldBoost > 1.1 so fine star lines print chunky on DTG
        const finalSig = boldBoost > 1.12 ? new Float32Array(sigBuf.length) : sigBuf;
        if (boldBoost > 1.12) {
          const boostMix = Math.min(0.65, (boldBoost - 1.0) * 1.4);
          for (let y = 1; y < diameter - 1; y++) {
            const row = y * diameter;
            for (let x = 1; x < diameter - 1; x++) {
              const idx = row + x;
              const s0 = sigBuf[idx];
              const sMax = Math.max(
                sigBuf[idx - 1], sigBuf[idx + 1],
                sigBuf[idx - diameter], sigBuf[idx + diameter]
              );
              finalSig[idx] = Math.min(1, Math.max(s0, sMax * boostMix));
            }
          }
        }

        const inkPal = resolveTeeInkColors(inkColor, lightGarment);
        const [r0, g0, b0] = inkPal.rgbLow;
        const [r1, g1, b1] = inkPal.rgbHigh;
        const powExp = inkPal.mode === "black" ? 0.72 : 0.80;
        for (let i = 0; i < finalSig.length; i++) {
          const off = i * 4;
          const a = finalSig[i];
          if (a <= 0.01) {
            d[off + 3] = 0;
            continue;
          }
          const t = Math.pow(a, powExp);
          d[off] = Math.round(r0 * (1 - t) + r1 * t);
          d[off + 1] = Math.round(g0 * (1 - t) + g1 * t);
          d[off + 2] = Math.round(b0 * (1 - t) + b1 * t);
          d[off + 3] = Math.min(255, Math.round(a * 252));
        }
        ctx.putImageData(imgData, 0, 0);
      } else if (boldBoost > 1.08) {
        // Non-transparent print boldness pass for 4×6 / 5×7 cards: gently reinforce thin ink strokes
        const copy = new Uint8ClampedArray(d);
        const wgt = Math.min(0.45, (boldBoost - 1.0) * 1.1);
        for (let y = 1; y < diameter - 1; y++) {
          for (let x = 1; x < diameter - 1; x++) {
            const dx = x - half;
            const dy = y - half;
            if (dx * dx + dy * dy > (half - 3) ** 2) continue;
            const off = (y * diameter + x) * 4;
            const l0 = copy[off] * 0.299 + copy[off + 1] * 0.587 + copy[off + 2] * 0.114;
            // Find strongest ink neighbor (brighter on dark paper, darker on light paper)
            let bestOff = off;
            let bestScore = isLightPlate ? -l0 : l0;
            const neigh = [off - 4, off + 4, off - diameter * 4, off + diameter * 4];
            for (const noff of neigh) {
              const nl = copy[noff] * 0.299 + copy[noff + 1] * 0.587 + copy[noff + 2] * 0.114;
              const sc = isLightPlate ? -nl : nl;
              if (sc > bestScore) {
                bestScore = sc;
                bestOff = noff;
              }
            }
            if (bestOff !== off && Math.abs(bestScore - (isLightPlate ? -l0 : l0)) > 26) {
              d[off] = Math.round(copy[off] * (1 - wgt) + copy[bestOff] * wgt);
              d[off + 1] = Math.round(copy[off + 1] * (1 - wgt) + copy[bestOff + 1] * wgt);
              d[off + 2] = Math.round(copy[off + 2] * (1 - wgt) + copy[bestOff + 2] * wgt);
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }
    } catch {
      // Safe fallback if canvas readback is restricted
    }
  }

  return c;
}

/**
 * Draw the shared crisp 4×4 Arcane Magic Square (Front Tee & Tarot Card Back).
 * Upgraded with V5 esoteric copperplate detailing: 72-tick vernier compass ring,
 * corner stars, grid intersection diamonds, houses, retrogrades, and Sun Sanctum.
 */
export function renderEsotericMagicSquareCanvas(model, {
  lightGround = false,
  inkColor = null,
  width = 1200,
  height = 1395,
  includeHeaderFooter = true,
  ornateVernier = true,
  themeColors = null,
} = {}) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");

  const inkPal = resolveTeeInkColors(inkColor, lightGround);
  const hi = themeColors?.hi || inkPal.hi;
  const main = themeColors?.main || inkPal.main;
  const rule = themeColors?.rule || inkPal.rule;
  const ruleDim = themeColors?.ruleDim || inkPal.ruleDim;

  const s = width / 1600;
  ctx.scale(s, s);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const gyOffset = includeHeaderFooter ? 258 : 112;
  const gx0 = 128;
  const gy0 = gyOffset;
  const cell = 336;
  const gSize = cell * 4;
  const sx0 = gx0 + cell;
  const sy0 = gy0 + cell;
  const sSize = cell * 2;
  const scx = sx0 + sSize / 2;
  const scy = sy0 + sSize / 2;

  if (includeHeaderFooter) {
    // Roman Epoch Crown (chunkier for DTG readability)
    const epoch = String(model?.romanEpoch || "EPHEMERIS NATALIS").toUpperCase();
    ctx.fillStyle = hi;
    ctx.font = '500 68px "EB Garamond", Georgia, serif';
    ctx.fillText(epoch, 800, 118);

    ctx.strokeStyle = rule;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(200, 180);
    ctx.lineTo(736, 180);
    ctx.moveTo(864, 180);
    ctx.lineTo(1400, 180);
    ctx.stroke();
    drawFourPointStar(ctx, 800, 180, 20, 6.5, hi);
  }

  // Outer double frame + 4 corner celestial stars
  ctx.strokeStyle = main;
  ctx.lineWidth = 7.4;
  ctx.strokeRect(100, gy0 - 28, 1400, 1400);
  ctx.strokeStyle = rule;
  ctx.lineWidth = 4.4;
  ctx.strokeRect(gx0, gy0, gSize, gSize);

  for (const [cx, cy] of [
    [100, gy0 - 28], [1500, gy0 - 28],
    [100, gy0 - 28 + 1400], [1500, gy0 - 28 + 1400],
  ]) {
    drawFourPointStar(ctx, cx, cy, 24, 7.5, hi);
  }

  // 4×4 outer ring lines around central 2×2 sanctum
  ctx.strokeStyle = rule;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(gx0, gy0 + cell); ctx.lineTo(gx0 + gSize, gy0 + cell);
  ctx.moveTo(gx0, gy0 + cell * 3); ctx.lineTo(gx0 + gSize, gy0 + cell * 3);
  ctx.moveTo(gx0, gy0 + cell * 2); ctx.lineTo(sx0, gy0 + cell * 2);
  ctx.moveTo(sx0 + sSize, gy0 + cell * 2); ctx.lineTo(gx0 + gSize, gy0 + cell * 2);
  ctx.moveTo(gx0 + cell, gy0); ctx.lineTo(gx0 + cell, gy0 + gSize);
  ctx.moveTo(gx0 + cell * 3, gy0); ctx.lineTo(gx0 + cell * 3, gy0 + gSize);
  ctx.moveTo(gx0 + cell * 2, gy0); ctx.lineTo(gx0 + cell * 2, sy0);
  ctx.moveTo(gx0 + cell * 2, sy0 + sSize); ctx.lineTo(gx0 + cell * 2, gy0 + gSize);
  ctx.stroke();

  // Subtle esoteric diamonds at every inner intersection
  for (const [ix, iy] of [
    [gx0 + cell, gy0 + cell], [gx0 + cell * 2, gy0 + cell], [gx0 + cell * 3, gy0 + cell],
    [gx0 + cell, gy0 + cell * 2], [gx0 + cell * 3, gy0 + cell * 2],
    [gx0 + cell, gy0 + cell * 3], [gx0 + cell * 2, gy0 + cell * 3], [gx0 + cell * 3, gy0 + cell * 3],
  ]) {
    drawDiamond(ctx, ix, iy, 8.5, hi);
  }

  // Central 2×2 Sanctum with ornate 72-tick vernier compass ring & Hermetic corner rays
  ctx.strokeStyle = ruleDim;
  ctx.lineWidth = 3.4;
  ctx.strokeRect(sx0 + 16, sy0 + 16, sSize - 32, sSize - 32);

  if (ornateVernier) {
    const rOuter = sSize * 0.445;
    const rInner = sSize * 0.408;
    ctx.strokeStyle = rule;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(scx, scy, rOuter, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ruleDim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(scx, scy, rInner, 0, Math.PI * 2);
    ctx.stroke();

    // 72-tick vernier ring (every 5°, longer every 30°)
    for (let t = 0; t < 72; t++) {
      const ang = (t * 5 * Math.PI) / 180;
      const isMajor = t % 6 === 0;
      const r0 = isMajor ? rInner - 10 : rInner;
      const r1 = isMajor ? rOuter + 10 : rOuter;
      ctx.strokeStyle = isMajor ? main : ruleDim;
      ctx.lineWidth = isMajor ? 3.4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(scx + Math.cos(ang) * r0, scy + Math.sin(ang) * r0);
      ctx.lineTo(scx + Math.cos(ang) * r1, scy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // Diagonal Hermetic rays from sanctum corners to outer vernier ring
    ctx.strokeStyle = ruleDim;
    ctx.lineWidth = 2.4;
    const corners = [
      [sx0 + 22, sy0 + 22], [sx0 + sSize - 22, sy0 + 22],
      [sx0 + 22, sy0 + sSize - 22], [sx0 + sSize - 22, sy0 + sSize - 22],
    ];
    for (const [cx0, cy0] of corners) {
      const ang = Math.atan2(cy0 - scy, cx0 - scx);
      ctx.beginPath();
      ctx.moveTo(cx0, cy0);
      ctx.lineTo(scx + Math.cos(ang) * (rOuter + 6), scy + Math.sin(ang) * (rOuter + 6));
      ctx.stroke();
    }

    // Cardinal compass diamonds
    for (const [dx, dy] of [[0, -rOuter], [0, rOuter], [-rOuter, 0], [rOuter, 0]]) {
      drawDiamond(ctx, scx + dx, scy + dy, 9, hi);
    }
  } else {
    ctx.beginPath();
    ctx.setLineDash([12, 12]);
    ctx.arc(scx, scy, sSize * 0.41, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Central 2×2 Sanctum — Pure Canonical 1850 Constellation Vector Engraving + Defining Stars
  // (No zodiac text or symbol glyph — clean, mysterious copperplate constellation artwork!)
  drawConstellationSanctum(ctx, model?.sunSign, scx, scy, sSize * 0.405, {
    hi,
    main,
    rule,
  });

  // 12 outer ring placements (top 4, right 2, bottom 4, left 2)
  const slots = [
    [0, 0], [1, 0], [2, 0], [3, 0],
    [3, 1], [3, 2],
    [3, 3], [2, 3], [1, 3], [0, 3],
    [0, 2], [0, 1],
  ];
  const cells = Array.isArray(model?.cells) ? model.cells : [];
  for (let i = 0; i < slots.length; i++) {
    const [col, row] = slots[i];
    const item = cells[i];
    if (!item) continue;
    const x = gx0 + col * cell;
    const y = gy0 + row * cell;
    const cx = x + cell * 0.5;

    // Subtle dashed inner frame for luminaries / angles
    if (i < 3) {
      ctx.save();
      ctx.strokeStyle = ruleDim;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 8]);
      ctx.strokeRect(x + 14, y + 14, cell - 28, cell - 28);
      ctx.restore();
    }

    // House Roman numeral (top-left) & Retrograde mark (top-right)
    if (item.house) {
      ctx.save();
      ctx.textAlign = "left";
      ctx.fillStyle = rule;
      ctx.font = '500 38px "EB Garamond", Georgia, serif';
      ctx.fillText(item.house, x + 26, y + 48);
      ctx.restore();
    }
    if (item.isRetrograde) {
      ctx.save();
      ctx.textAlign = "right";
      ctx.fillStyle = hi;
      ctx.font = '500 38px "EB Garamond", Georgia, serif';
      ctx.fillText("℞", x + cell - 24, y + 48);
      ctx.restore();
    }

    ctx.fillStyle = hi;
    const isTextBody = String(item.glyph || "").length > 1;
    ctx.font = `500 ${isTextBody ? 76 : 92}px "EB Garamond", Georgia, serif`;
    ctx.fillText(`${asTextGlyph(item.glyph)} · ${asTextGlyph(item.signGlyph)}`.trim(), cx, y + 146, cell - 42);

    ctx.fillStyle = main;
    ctx.font = '500 62px "EB Garamond", Georgia, serif';
    ctx.fillText(item.degLabel || "", cx, y + 262);
  }

  if (includeHeaderFooter) {
    ctx.strokeStyle = rule;
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(200, 1684);
    ctx.lineTo(736, 1684);
    ctx.moveTo(864, 1684);
    ctx.lineTo(1400, 1684);
    ctx.stroke();
    drawFourPointStar(ctx, 800, 1684, 20, 6.5, hi);

    const footer = String(model?.footerLabel || "PATHFINDR · MAP OF THE HEAVENS").toUpperCase();
    ctx.fillStyle = main;
    ctx.font = '500 56px "EB Garamond", Georgia, serif';
    ctx.fillText(footer, 800, 1774, 1360);
  }

  return c;
}

/**
 * Draw the Borderless Open-Rule EPHEMERIS NATALIS block (shared by Tee Back & Tarot Back).
 * Zero outer box walls — only crisp horizontal hairlines, centered 4-point star,
 * 3×4 planetary grid, and bottom element tally + colophon!
 */
function drawBorderlessEphemerisBlock(ctx, model, {
  x0,
  x1,
  topY,
  scale = 1.0,
  colors,
  compact = false,
} = {}) {
  const cx = (x0 + x1) / 2;
  const w = x1 - x0;
  const s = scale;

  ctx.save();
  // Top rule with centered 4-point star
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = Math.max(1.5, 3.8 * s);
  ctx.beginPath();
  ctx.moveTo(x0, topY);
  ctx.lineTo(cx - 38 * s, topY);
  ctx.moveTo(cx + 38 * s, topY);
  ctx.lineTo(x1, topY);
  ctx.stroke();
  drawFourPointStar(ctx, cx, topY, 15 * s, 5 * s, colors.hi);

  // Header row: EPHEMERIS NATALIS | Roman Epoch | LST
  const headY = topY + (compact ? 42 : 58) * s;
  ctx.textBaseline = "middle";

  ctx.textAlign = "left";
  ctx.fillStyle = colors.rule;
  ctx.font = `500 ${Math.round((compact ? 24 : 32) * s)}px "EB Garamond", Georgia, serif`;
  ctx.fillText(model?.ephemerisTitle || "EPHEMERIS NATALIS", x0 + 6 * s, headY);

  ctx.textAlign = "center";
  ctx.fillStyle = colors.hi;
  ctx.font = `500 ${Math.round((compact ? 25 : 35) * s)}px "EB Garamond", Georgia, serif`;
  const midEpoch = model.useExactTime && model.timeStr
    ? `${model.romanEpoch} · ${String(model.timeStr).slice(0, 5)} ${model.tzLabel}`
    : model.romanEpoch;
  ctx.fillText(midEpoch, cx, headY, w * 0.46);

  ctx.textAlign = "right";
  ctx.fillStyle = colors.main;
  ctx.font = `500 ${Math.round((compact ? 25 : 34) * s)}px "EB Garamond", Georgia, serif`;
  const rightHeader = model.useExactTime && !model.timeUnknown
    ? (model.lstLine || model.cityShort)
    : "NOON CHART · TIME UNKNOWN";
  ctx.fillText(rightHeader, x1 - 6 * s, headY, w * 0.34);

  // Rule below header
  const subRuleY = headY + (compact ? 28 : 34) * s;
  ctx.strokeStyle = colors.rule;
  ctx.lineWidth = Math.max(1, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(x0, subRuleY);
  ctx.lineTo(x1, subRuleY);
  ctx.stroke();

  // 3 rows × 4 columns planetary placements (dynamic glyph width + clear column gutters, ZERO ASC collisions!)
  const cells = Array.isArray(model.cells) ? model.cells : [];
  const colW = w / 4;
  const rowStep = (compact ? 66 : 108) * s;
  const firstRowY = subRuleY + (compact ? 42 : 66) * s;
  const colGutter = (compact ? 20 : 34) * s;

  for (let r = 0; r < 3; r++) {
    const ry = firstRowY + r * rowStep;
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const item = cells[idx];
      if (!item) continue;
      const cellX = x0 + c * colW + (compact ? 8 : 12) * s;
      const cellRight = x0 + (c + 1) * colW - colGutter;

      // Subtle vertical column separator hairlines so each column's house numeral NEVER bleeds into the next column!
      if (c > 0) {
        ctx.save();
        ctx.strokeStyle = colors.ruleDim;
        ctx.lineWidth = Math.max(0.8, 1.3 * s);
        ctx.beginPath();
        ctx.moveTo(x0 + c * colW - (compact ? 2 : 4) * s, ry - rowStep * 0.30);
        ctx.lineTo(x0 + c * colW - (compact ? 2 : 4) * s, ry + rowStep * 0.30);
        ctx.stroke();
        ctx.restore();
      }

      const isTextBody = String(item.glyph || "").length > 1;
      const glyphStr = `${item.glyph} ${item.signGlyph}`;
      ctx.textAlign = "left";
      ctx.fillStyle = colors.hi;
      ctx.font = `500 ${Math.round((compact ? (isTextBody ? 24 : 30) : (isTextBody ? 36 : 46)) * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(glyphStr, cellX, ry);
      const glyphW = ctx.measureText(glyphStr).width;

      const degX = cellX + Math.max((compact ? 74 : 118) * s, glyphW + (compact ? 10 : 16) * s);
      const degText = `${item.degLabel || ""}${item.isRetrograde ? "℞" : ""}`;
      ctx.fillStyle = colors.main;
      ctx.font = `500 ${Math.round((compact ? 25 : 40) * s)}px "EB Garamond", Georgia, serif`;
      const availDegW = Math.max(40 * s, cellRight - degX - (item.house ? (compact ? 28 : 42) * s : 4 * s));
      ctx.fillText(degText, degX, ry, availDegW);

      if (item.house) {
        ctx.textAlign = "right";
        ctx.fillStyle = colors.rule;
        ctx.font = `500 ${Math.round((compact ? 20 : 28) * s)}px "EB Garamond", Georgia, serif`;
        ctx.fillText(item.house, cellRight, ry);
      }
    }

    // Subtle hairline between rows
    if (r < 2) {
      const divY = ry + rowStep * 0.5;
      ctx.save();
      ctx.strokeStyle = colors.ruleDim;
      ctx.lineWidth = Math.max(1, 1.8 * s);
      if (r === 1) ctx.setLineDash([6 * s, 9 * s]);
      ctx.beginPath();
      ctx.moveTo(x0 + 10 * s, divY);
      ctx.lineTo(x1 - 10 * s, divY);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Bottom rule & Element Tally + Colophon
  const botRuleY = firstRowY + 2 * rowStep + (compact ? 42 : 62) * s;
  ctx.strokeStyle = colors.rule;
  ctx.lineWidth = Math.max(1, 2.4 * s);
  ctx.beginPath();
  ctx.moveTo(x0, botRuleY);
  ctx.lineTo(x1, botRuleY);
  ctx.stroke();

  const footY = botRuleY + (compact ? 38 : 54) * s;
  const t = model.elementTally || { Fire: 0, Air: 0, Earth: 0, Water: 0 };
  ctx.textAlign = "left";
  ctx.fillStyle = colors.hi;
  ctx.font = `500 ${Math.round((compact ? 27 : 42) * s)}px "EB Garamond", Georgia, serif`;
  // Classical alchemical triangles (matches celestial-tokens.js): Fire △, Air ▲, Earth ▼, Water ▽
  ctx.fillText(`△ ${t.Fire}   ▲ ${t.Air}   ▼ ${t.Earth}   ▽ ${t.Water}`, x0 + 8 * s, footY);

  ctx.textAlign = "right";
  ctx.fillStyle = colors.main;
  ctx.font = `500 ${Math.round((compact ? 23 : 34) * s)}px "EB Garamond", Georgia, serif`;
  const rightColophon = model.coordsLine
    ? `${model.coordsLine}  ·  PATHFINDR`
    : `${model.cityShort}  ·  PATHFINDR`;
  ctx.fillText(rightColophon, x1 - 8 * s, footY, w * 0.58);

  const endRuleY = footY + (compact ? 32 : 44) * s;
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = Math.max(1.5, 3.8 * s);
  ctx.beginPath();
  ctx.moveTo(x0, endRuleY);
  ctx.lineTo(x1, endRuleY);
  ctx.stroke();

  ctx.restore();
  return endRuleY;
}

// =========================================================================
// 1. UNIFIED 5×7 TAROT FRONT & WALL PRINT COMPOSITOR (EXACT ASPECT, ZERO CLIPPING!)
// =========================================================================

/**
 * Render the unified canonical Sky Plate Front for EITHER:
 *   - 5×7" Tarot Card (`width=750, height=1050` preview or `1500×2100` master)
 *   - Any Wall Print size (`8x10`, `12x16`, `16x20`, `18x24`, `24x36`)
 *
 * Uses the monumental sky globe (enlarged + thickened for 4×6/5×7 legibility!),
 * arched location crown, live bottom-center Ephemeris Natalis, and double engraved
 * hairline frame — 100% identical design language across print and tarot, fitted
 * natively to the exact physical aspect ratio with ZERO left/right cropping!
 */
export async function renderUnifiedPlateArtwork(trimmedPlateUrl, model, {
  width = 750,
  height = 1050,
  variant = "tarot", // "tarot" | "poster"
  cardRole = null,   // null | "sun" | "moon" | "rising"
  mime = "image/png",
  quality = 0.94,
  maxChars = 0,
} = {}) {
  if (!trimmedPlateUrl || typeof document === "undefined") return trimmedPlateUrl;
  const plateImg = await loadImage(trimmedPlateUrl);
  if (!plateImg) return trimmedPlateUrl;

  const theme = model?.theme || PLATE_THEMES[DEFAULT_PLATE_THEME];
  const isLight = Boolean(theme.isLight);
  const paperHex = theme.paperHex || "#181715";
  const inkHi = isLight ? "#241608" : (theme.inkHex || "#f8e4a8");
  const inkAccent = isLight ? "#4a3112" : (theme.accentHex || "#dfcca2");
  const borderHi = isLight ? "rgba(74, 46, 12, 0.94)" : "rgba(244, 212, 126, 0.92)";
  const borderSoft = isLight ? "rgba(74, 46, 12, 0.56)" : "rgba(232, 198, 118, 0.54)";

  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");

  // Paper ground
  ctx.fillStyle = paperHex;
  ctx.fillRect(0, 0, width, height);

  const s = width / 1000;
  const isTarot = variant === "tarot";
  const mOuter = Math.round((isTarot ? 30 : 36) * s);
  const mInner = Math.round((isTarot ? 44 : 50) * s);

  // Double engraved archival border + corner diamond ticks
  ctx.strokeStyle = borderHi;
  ctx.lineWidth = Math.max(1.8, (isTarot ? 2.8 : 2.2) * s);
  ctx.strokeRect(mOuter, mOuter, width - mOuter * 2, height - mOuter * 2);

  ctx.strokeStyle = borderSoft;
  ctx.lineWidth = Math.max(1.1, (isTarot ? 1.5 : 1.3) * s);
  ctx.strokeRect(mInner, mInner, width - mInner * 2, height - mInner * 2);

  for (const [dx, dy] of [
    [mInner + 14 * s, mInner + 14 * s],
    [width - mInner - 14 * s, mInner + 14 * s],
    [mInner + 14 * s, height - mInner - 14 * s],
    [width - mInner - 14 * s, height - mInner - 14 * s],
  ]) {
    drawDiamond(ctx, dx, dy, 5.5 * s, borderHi);
  }

  // Top Location / Role Crown (bigger, bolder for 4×6 & 5×7 legibility!)
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const crownY = mInner + Math.round((isTarot ? 58 : 50) * s);
  let crownText = model?.plateCrown || "THE CELESTIAL SKY OVER MAUI";
  if (cardRole === "sun") crownText = `I · SOLIS · ${model?.sunSign?.toUpperCase() || "SUN"} SKY`;
  else if (cardRole === "moon") crownText = `II · LUNAE · ${model?.moonSign?.toUpperCase() || "MOON"} SKY`;
  else if (cardRole === "rising") {
    crownText = model?.risingSign
      ? `III · ASCENDENS · ${model.risingSign.toUpperCase()} RISING`
      : `III · EPHEMERIS NATALIS · ${model?.cityShort || "SKY"}`;
  }

  ctx.fillStyle = inkHi;
  ctx.font = `500 ${Math.round((isTarot ? 38 : 30) * s)}px "EB Garamond", Georgia, serif`;
  ctx.fillText(crownText, width / 2, crownY, width - mInner * 2 - 48 * s);

  // Subtle crown divider + star
  const crownDivY = crownY + Math.round(30 * s);
  ctx.strokeStyle = borderSoft;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath();
  ctx.moveTo(width * 0.24, crownDivY);
  ctx.lineTo(width * 0.47, crownDivY);
  ctx.moveTo(width * 0.53, crownDivY);
  ctx.lineTo(width * 0.76, crownDivY);
  ctx.stroke();
  drawFourPointStar(ctx, width / 2, crownDivY, 7 * s, 2.4 * s, borderHi);

  // Monumental Circular Sky Globe (chunkier ink boost for small-format cards!)
  const footerReserve = Math.round((isTarot ? 174 : 256) * s);
  const globeTop = crownDivY + Math.round(24 * s);
  const availH = Math.max(120, height - mInner - footerReserve - globeTop);
  const availW = width - mInner * 2 - Math.round(34 * s);
  const discDiam = Math.round(Math.min(availW, availH));
  const discCx = width / 2;
  const discCy = globeTop + availH * 0.5;

  const discCanvas = extractSkyDiscCanvas(plateImg, {
    diameter: Math.max(680, discDiam),
    transparentBg: false,
    boldBoost: isTarot ? 1.34 : 1.16,
    includeOuterTicks: false,
  });

  ctx.save();
  ctx.beginPath();
  ctx.arc(discCx, discCy, discDiam / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(discCanvas, discCx - discDiam / 2, discCy - discDiam / 2, discDiam, discDiam);
  ctx.restore();

  // Crisp concentric double circular horizon rim flush with the exact extracted sky horizon!
  ctx.strokeStyle = borderHi;
  ctx.lineWidth = Math.max(1.8, (isTarot ? 2.6 : 2.1) * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, discDiam / 2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = borderSoft;
  ctx.lineWidth = Math.max(1.1, 1.3 * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, discDiam / 2 + 8 * s, 0, Math.PI * 2);
  ctx.stroke();

  // "The Work" compass bezel, zenith reticle & real Ptolemaic aspect/conjunction chords
  drawTheWorkCompassOverlay(ctx, discCx, discCy, discDiam / 2, model, {
    hi: inkHi,
    main: borderHi,
    rule: borderSoft,
  });

  // Bottom-Center Footer
  const footStart = height - mInner - footerReserve + Math.round(22 * s);
  ctx.strokeStyle = borderSoft;
  ctx.lineWidth = Math.max(1, 1.3 * s);
  ctx.beginPath();
  ctx.moveTo(width * 0.22, footStart);
  ctx.lineTo(width * 0.47, footStart);
  ctx.moveTo(width * 0.53, footStart);
  ctx.lineTo(width * 0.78, footStart);
  ctx.stroke();
  drawDiamond(ctx, width / 2, footStart, 5.5 * s, borderHi);

  // Date & Time (large & unmistakable — matches the clean foil turntable video!)
  ctx.fillStyle = inkHi;
  ctx.font = `500 ${Math.round((isTarot ? 38 : 31) * s)}px "EB Garamond", Georgia, serif`;
  ctx.fillText(model?.dateTimeLine || "", width / 2, footStart + Math.round(52 * s), width - mInner * 2 - 44 * s);

  if (isTarot) {
    // Clean, iconic 2-line Tarot footer: Date · Time + Coordinates (matching foil video!)
    ctx.fillStyle = inkAccent;
    ctx.font = `400 ${Math.round(27 * s)}px "EB Garamond", Georgia, serif`;
    const coordLine = model?.coordsLine || model?.cityShort || "";
    ctx.fillText(coordLine, width / 2, footStart + Math.round(100 * s), width - mInner * 2 - 44 * s);
  } else {
    // Full museum wall-print ephemeris ledger for large archival prints
    ctx.fillStyle = inkAccent;
    ctx.font = `400 ${Math.round(21 * s)}px "EB Garamond", Georgia, serif`;
    const lstOrNoon = model?.useExactTime && !model?.timeUnknown
      ? model?.lstLine
      : "NOON CHART · TIME UNKNOWN";
    const locMeta = [model?.coordsLine, lstOrNoon].filter(Boolean).join("   ·   ");
    ctx.fillText(locMeta, width / 2, footStart + Math.round(88 * s), width - mInner * 2 - 44 * s);

    const ephY1 = footStart + Math.round(136 * s);
    const triadParts = [];
    if (model?.sunSign) triadParts.push(`${model.sunGlyph} SUN ${model.sunSign.toUpperCase()} ${model.cells?.[0]?.degLabel || ""}`.trim());
    if (model?.moonSign) triadParts.push(`${model.moonGlyph} MOON ${model.moonSign.toUpperCase()} ${model.cells?.[1]?.degLabel || ""}`.trim());
    if (model?.risingSign) triadParts.push(`ASC ${model.risingSign.toUpperCase()} ${model.cells?.[2]?.degLabel || ""}`.trim());

    ctx.fillStyle = inkHi;
    ctx.font = `500 ${Math.round(24 * s)}px "EB Garamond", Georgia, serif`;
    ctx.fillText(triadParts.join("   ·   "), width / 2, ephY1, width - mInner * 2 - 40 * s);

    const personalRow = (model?.cells || [])
      .filter((it) => ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(it.body))
      .map((it) => `${it.glyph} ${it.signGlyph} ${it.degLabel}${it.isRetrograde ? "℞" : ""}`)
      .join("   ·   ");

    if (personalRow) {
      ctx.fillStyle = inkAccent;
      ctx.font = `400 ${Math.round(20 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(personalRow, width / 2, ephY1 + Math.round(38 * s), width - mInner * 2 - 40 * s);
    }

    const outerRow = (model?.cells || [])
      .filter((it) => ["Uranus", "Neptune", "Pluto", "North Node"].includes(it.body))
      .map((it) => `${it.glyph} ${it.signGlyph} ${it.degLabel}${it.isRetrograde ? "℞" : ""}`)
      .join("   ·   ");

    if (outerRow) {
      ctx.fillStyle = inkAccent;
      ctx.font = `400 ${Math.round(18 * s)}px "EB Garamond", Georgia, serif`;
      ctx.fillText(outerRow, width / 2, ephY1 + Math.round(72 * s), width - mInner * 2 - 40 * s);
    }
  }

  if (maxChars > 0) {
    return encodeCanvasWithinBudget(c, { mime, quality, maxChars });
  }
  return c.toDataURL(mime, quality);
}

// =========================================================================
// 2. ORNATE 5×7 TAROT BACK (PERSONALIZED MAGIC SQUARE + DETAILED FOIL LINEWORK)
// =========================================================================

/**
 * Render the 5×7" 22k Gold-Foil Tarot Card Back matching `TAROT_5X7_V5_ESOTERIC_GOLD_FOIL.png`:
 *   - Ornate notched double-hairline foil frame + corner stars & filigree diamonds
 *   - Personalized 4×4 Arcane Magic Square with 72-tick vernier Sun Sign Sanctum
 *   - Lower Borderless EPHEMERIS NATALIS ledger
 */
export function renderTarotBackArtwork(model, {
  width = 750,
  height = 1050,
  mime = "image/png",
  quality = 0.94,
  maxChars = 0,
} = {}) {
  if (typeof document === "undefined") return null;
  const theme = model?.theme || PLATE_THEMES[DEFAULT_PLATE_THEME];
  const isLight = Boolean(theme.isLight);
  const paperHex = theme.paperHex || "#121214";

  const colors = isLight
    ? {
        hi: "#1d140a",
        main: "#4e3312",
        rule: "rgba(92, 62, 22, 0.84)",
        ruleDim: "rgba(92, 62, 22, 0.42)",
      }
    : {
        hi: "#fae08c",
        main: "#e6c064",
        rule: "rgba(218, 182, 100, 0.82)",
        ruleDim: "rgba(218, 182, 100, 0.40)",
      };

  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");

  ctx.fillStyle = paperHex;
  ctx.fillRect(0, 0, width, height);

  const s = width / 1000;
  const m1 = Math.round(30 * s);
  const m2 = Math.round(46 * s);

  // Double engraved tarot back frame + corner stars & mid-edge filigree ornaments
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = Math.max(1.8, 2.8 * s);
  ctx.strokeRect(m1, m1, width - m1 * 2, height - m1 * 2);

  ctx.strokeStyle = colors.rule;
  ctx.lineWidth = Math.max(1.1, 1.5 * s);
  ctx.strokeRect(m2, m2, width - m2 * 2, height - m2 * 2);

  // Corner diamonds & outer-edge celestial stars
  for (const [cx, cy] of [
    [m2 + 16 * s, m2 + 16 * s],
    [width - m2 - 16 * s, m2 + 16 * s],
    [m2 + 16 * s, height - m2 - 16 * s],
    [width - m2 - 16 * s, height - m2 - 16 * s],
  ]) {
    drawDiamond(ctx, cx, cy, 6 * s, colors.hi);
  }

  // Top tapered hairline + star crest
  const crestY = m2 + Math.round(38 * s);
  ctx.strokeStyle = colors.rule;
  ctx.lineWidth = Math.max(1, 1.4 * s);
  ctx.beginPath();
  ctx.moveTo(m2 + 76 * s, crestY);
  ctx.lineTo(width / 2 - 28 * s, crestY);
  ctx.moveTo(width / 2 + 28 * s, crestY);
  ctx.lineTo(width - m2 - 76 * s, crestY);
  ctx.stroke();
  drawFourPointStar(ctx, width / 2, crestY, 10 * s, 3.2 * s, colors.hi);

  // Center-Upper Personalized 4×4 Esoteric Magic Square (large & razor-sharp!)
  const msqSize = Math.round((width - m2 * 2) * 0.90);
  const msqX = Math.round((width - msqSize) / 2);
  const msqY = crestY + Math.round(28 * s);

  const msqCanvas = renderEsotericMagicSquareCanvas(model, {
    lightGround: isLight,
    width: Math.max(900, msqSize),
    height: Math.max(900, msqSize),
    includeHeaderFooter: false,
    ornateVernier: true,
    themeColors: colors,
  });
  ctx.drawImage(msqCanvas, msqX, msqY, msqSize, msqSize);

  // Lower Borderless Open-Rule Ephemeris Natalis Strip
  const ephTop = msqY + msqSize + Math.round(32 * s);
  drawBorderlessEphemerisBlock(ctx, model, {
    x0: m2 + Math.round(42 * s),
    x1: width - m2 - Math.round(42 * s),
    topY: ephTop,
    scale: s * 0.68,
    colors,
    compact: true,
  });

  if (maxChars > 0) {
    return encodeCanvasWithinBudget(c, { mime, quality, maxChars });
  }
  return c.toDataURL(mime, quality);
}

// =========================================================================
// 3. HEAVYWEIGHT TEE BACK COMPOSITOR (BIG SHOULDER GLOBE + BORDERLESS EPHEMERIS!)
// =========================================================================

/**
 * Render the redesigned V6+ Heavyweight Tee Back artwork directly on a transparent
 * canvas (NO boxed tarot card! NO rectangular neatline!):
 *   - Giant circular sky globe (extracted cleanly with bold DTG ink boost)
 *   - Curved arched coordinates (upper-left) & date/time (upper-right) hugging the globe
 *   - Borderless open-rule EPHEMERIS NATALIS sitting directly underneath, matching the
 *     front left-chest 4×4 Magic Square!
 */
export async function renderTeeBackArtworkCanvas(trimmedPlateUrl, model, {
  lightGarment = false,
  inkColor = null,
  width = 900,
  height = 1200,
} = {}) {
  if (!trimmedPlateUrl || typeof document === "undefined") return null;
  const plateImg = await loadImage(trimmedPlateUrl);
  if (!plateImg) return null;

  const colors = resolveTeeInkColors(inkColor, lightGarment);

  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d");

  const s = width / 2600; // matches `V6_COMPOSITION_SPEC` 2600px reference width!

  // 1. Enlarged Circular Sky Globe (2404*s keeps East/West Work compass diamonds 100% inside canvas!)
  //    Centered at y = 1470*s so the curved arch crown sits cleanly at y >= +95*s (ZERO top or right clipping!)
  const discD = Math.round(2404 * s);
  const discCx = width / 2;
  const discCy = Math.round(1470 * s);

  const discCanvas = extractSkyDiscCanvas(plateImg, {
    diameter: Math.max(760, discD),
    transparentBg: true,
    lightGarment,
    inkColor: colors.mode,
    boldBoost: 1.38, // chunky DTG-safe stars, lines & constellation names
    includeOuterTicks: false,
  });

  ctx.drawImage(discCanvas, discCx - discD / 2, discCy - discD / 2, discD, discD);

  // Reinforce crisp concentric horizon rim flush with the extracted sky globe!
  ctx.strokeStyle = colors.main;
  ctx.lineWidth = Math.max(2.0, 5.6 * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, discD * 0.50, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colors.rule;
  ctx.lineWidth = Math.max(1.2, 3.0 * s);
  ctx.beginPath();
  ctx.arc(discCx, discCy, discD * 0.512, 0, Math.PI * 2);
  ctx.stroke();

  // "The Work" compass bezel & Ptolemaic aspect geometry on tee back when active
  drawTheWorkCompassOverlay(ctx, discCx, discCy, discD * 0.50, model, {
    hi: colors.hi,
    main: colors.main,
    rule: colors.rule,
  });

  // 2. Curved Arched Crown around upper-left & upper-right shoulders of the globe (auto-scaled so long dates NEVER clip right edge!)
  const archR = discD * 0.548;
  const leftArchText = model?.coordsLine || model?.cityShort || "20° 48′ N · 156° 20′ W";
  const rightArchText = model?.dateTimeLine || "CELESTIAL SKY";

  const drawSafeArch = (txt, centerRad, fillStyle, baseTracking) => {
    let fontSize = Math.round(76 * s);
    let tracking = baseTracking;
    ctx.save();
    for (let tries = 0; tries < 5; tries++) {
      ctx.font = `500 ${fontSize}px "EB Garamond", Georgia, serif`;
      const chars = Array.from(String(txt || ""));
      const totalPx = chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) + Math.max(0, chars.length - 1) * tracking;
      const totalRad = totalPx / archR;
      if (totalRad <= 0.84) break;
      fontSize = Math.max(Math.round(52 * s), Math.round(fontSize * 0.90));
      tracking *= 0.85;
    }
    ctx.restore();
    drawCurvedArcText(ctx, txt, discCx, discCy, archR, centerRad, {
      font: `500 ${fontSize}px "EB Garamond", Georgia, serif`,
      fillStyle,
      letterSpacing: tracking,
      clockwise: true,
    });
  };

  drawSafeArch(leftArchText, (-128 * Math.PI) / 180, colors.hi, 8 * s);
  drawSafeArch(rightArchText, (-52 * Math.PI) / 180, colors.main, 7 * s);

  // 3. Borderless Open-Rule EPHEMERIS NATALIS sitting cleanly spaced underneath (generous breathing room below globe!)
  const ephTopY = discCy + discD / 2 + Math.round(148 * s);
  drawBorderlessEphemerisBlock(ctx, model, {
    x0: Math.round(148 * s),
    x1: width - Math.round(148 * s),
    topY: ephTopY,
    scale: s * 1.04,
    colors,
    compact: false,
  });

  return c;
}

// =========================================================================
// 4. VERCEL 4.5 MB PAYLOAD GUARD & UNIFIED CHECKOUT ARTWORK BUNDLER
// =========================================================================

/**
 * Encode an HTMLCanvasElement into a data URL guaranteed to stay <= `maxChars`
 * while preserving exact aspect ratio and PNG alpha transparency.
 */
export function encodeCanvasWithinBudget(canvas, {
  mime = "image/jpeg",
  quality = 0.92,
  minQuality = 0.74,
  maxChars = 1_600_000,
  maxDownscaleSteps = 7,
} = {}) {
  if (!canvas || typeof canvas.toDataURL !== "function") return null;
  let current = canvas;
  let q = quality;
  let out = mime === "image/png" ? current.toDataURL("image/png") : current.toDataURL(mime, q);
  if (!maxChars || out.length <= maxChars) return out;

  // For JPEG, step quality down smoothly before touching resolution
  if (mime !== "image/png") {
    while (out.length > maxChars && q > minQuality + 0.01) {
      q = Math.max(minQuality, Number((q - 0.06).toFixed(2)));
      out = current.toDataURL(mime, q);
    }
    if (out.length <= maxChars) return out;
  }

  // Proportionally downscale (preserving exact aspect ratio and alpha channel)
  for (let step = 0; step < maxDownscaleSteps && out.length > maxChars; step++) {
    if (typeof document === "undefined") break;
    const ratio = Math.min(0.86, Math.max(0.62, Math.sqrt(maxChars / out.length) * 0.96));
    const nextW = Math.max(600, Math.round(current.width * ratio));
    const nextH = Math.max(600, Math.round(current.height * ratio));
    const scaled = document.createElement("canvas");
    scaled.width = nextW;
    scaled.height = nextH;
    const sctx = scaled.getContext("2d");
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(current, 0, 0, nextW, nextH);
    current = scaled;
    out = mime === "image/png" ? current.toDataURL("image/png") : current.toDataURL(mime, q);
  }
  return out;
}

/**
 * Unified checkout artwork generator shared by `/heavens` commerce drawer AND `/prints/` studio:
 *   - `heavens_poster`: exact physical aspect ratio (`8x10` 4:5, `12x16` 3:4, `16x20` 4:5, `18x24` 3:4, `24x36` 2:3)
 *   - `heavens_tarot`: 5×7 unified front (`1500×2100`) + personalized Magic Square back (`backArtworkDataUrl`)
 *                      + Moon & Rising cards (`extraArtworkDataUrls`) for `folio-3`
 *   - `heavens_tee`: transparent borderless sky globe PNG back (`artworkDataUrl`)
 *                    + transparent 4×4 Arcane Magic Square PNG front (`frontArtworkDataUrl`)
 *   - Guarantees total serialized artwork payload stays well under `MAX_CHECKOUT_PAYLOAD_BYTES` (3.8 MB).
 */
export async function buildCheckoutArtworkBundle({
  rawPlateUrl,
  trimmedPlateUrl = null,
  merchModel,
  productKind,
  size = "16x20",
  tarotEdition = "foil-400",
  lightGarment = false,
  inkColor = null,
  maxPayloadBytes = MAX_CHECKOUT_PAYLOAD_BYTES,
} = {}) {
  const trimmed = trimmedPlateUrl || (await trimCapturedPlateSafe(rawPlateUrl));
  if (!trimmed) throw new Error("Could not prepare celestial plate artwork.");

  const artworkBudget = Math.max(1_500_000, maxPayloadBytes - 160_000);

  if (productKind === "heavens_poster") {
    const dims = getPosterUploadDimensions(size);
    const artworkDataUrl = await renderUnifiedPlateArtwork(trimmed, merchModel, {
      width: dims.width,
      height: dims.height,
      variant: "poster",
      mime: "image/jpeg",
      quality: 0.92,
      maxChars: Math.min(3_200_000, artworkBudget),
    });
    return {
      artworkDataUrl,
      extraArtFields: {},
      meta: { width: dims.width, height: dims.height, aspectRatio: dims.aspectRatio, mime: "image/jpeg" },
    };
  }

  if (productKind === "heavens_tarot") {
    const isFolio3 = tarotEdition === "folio-3";
    const perCardBudget = isFolio3 ? Math.floor(artworkBudget / 4) : Math.floor(artworkBudget / 2);
    const quality = isFolio3 ? 0.88 : 0.92;
    const artworkDataUrl = await renderUnifiedPlateArtwork(trimmed, merchModel, {
      width: 1500,
      height: 2100,
      variant: "tarot",
      cardRole: isFolio3 ? "sun" : null,
      mime: "image/jpeg",
      quality,
      maxChars: perCardBudget,
    });
    const backArtworkDataUrl = renderTarotBackArtwork(merchModel, {
      width: 1500,
      height: 2100,
      mime: "image/jpeg",
      quality: isFolio3 ? 0.88 : 0.90,
      maxChars: perCardBudget,
    });
    const extraArtFields = { backArtworkDataUrl };
    if (isFolio3) {
      const [card2, card3] = await Promise.all([
        renderUnifiedPlateArtwork(trimmed, merchModel, {
          width: 1500,
          height: 2100,
          variant: "tarot",
          cardRole: "moon",
          mime: "image/jpeg",
          quality,
          maxChars: perCardBudget,
        }),
        renderUnifiedPlateArtwork(trimmed, merchModel, {
          width: 1500,
          height: 2100,
          variant: "tarot",
          cardRole: "rising",
          mime: "image/jpeg",
          quality,
          maxChars: perCardBudget,
        }),
      ]);
      extraArtFields.extraArtworkDataUrls = [card2, card3];
    }
    return {
      artworkDataUrl,
      extraArtFields,
      meta: { width: 1500, height: 2100, aspectRatio: 5 / 7, cardCount: isFolio3 ? 3 : 1, hasBack: Boolean(backArtworkDataUrl) },
    };
  }

  if (productKind === "heavens_tee") {
    const backCanvas = await renderTeeBackArtworkCanvas(trimmed, merchModel, {
      lightGarment,
      inkColor,
      width: 1800,
      height: 2400,
    });
    if (!backCanvas) throw new Error("Could not render transparent heavyweight tee back sky globe.");
    const backBudget = Math.floor(artworkBudget * 0.65);
    const frontBudget = Math.floor(artworkBudget * 0.35);
    const artworkDataUrl = encodeCanvasWithinBudget(backCanvas, {
      mime: "image/png",
      maxChars: backBudget,
    });
    const msqCanvas = renderEsotericMagicSquareCanvas(merchModel, {
      lightGround: lightGarment,
      inkColor,
      width: 1600,
      height: 1860,
      includeHeaderFooter: true,
      ornateVernier: true,
    });
    const frontArtworkDataUrl = encodeCanvasWithinBudget(msqCanvas, {
      mime: "image/png",
      maxChars: frontBudget,
    });
    return {
      artworkDataUrl,
      extraArtFields: { frontArtworkDataUrl },
      meta: {
        backWidth: backCanvas.width,
        backHeight: backCanvas.height,
        frontWidth: msqCanvas.width,
        frontHeight: msqCanvas.height,
        mime: "image/png",
        transparent: true,
      },
    };
  }

  throw new Error(`Unsupported productKind for checkout artwork bundle: ${productKind}`);
}
