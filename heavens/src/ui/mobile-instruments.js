/**
 * Map of the Heavens — Dedicated Mobile Chalkboard Instrument Architecture (<= 1039px)
 * ====================================================================================
 * Pure ES module (Node/SSR-safe — zero top-level `window` or `document` access).
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 1: Real catalog/ephemeris data provenance only. Zero fabricated coordinates or copy.
 *   - Law 2: Zero null-to-zero coercion. Every nullable numeric astronomical, astrological,
 *            and geometry field is gated through `toFiniteNumberOrNull`.
 *   - Law 3: Strict Astronomy vs. Astrology separation. Constellations, fixed stars, and
 *            generic sky points NEVER receive ecliptic aspect badges or Δλ readouts.
 *   - Law 4: Single deterministic engine (`compass-engine.js`) — zero duplicated aspect tables.
 */

import {
  evaluateCompassMeasurement,
  evaluateCompassAnchor,
  findIauConstellationForJ2000Vec,
  j2000VecToEquatorial,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { classifyLunarPhase } from "../ephemeris/ephemeris.js";

import {
  SAVED_MOMENTS_KEY,
  HERO_THEME_IDS,
  DESKTOP_THEME_CATALOG,
  computeTraversedConstellations,
  renderCompassCrossSectionSvg,
  loadSavedMoments as desktopLoadSavedMoments,
  saveSkyMoment as desktopSaveSkyMoment,
  deleteSavedMoment,
} from "./desktop-instruments.js";

import {
  SOURCE_CITATIONS,
  OWNER_EBOOK_WISHLIST,
} from "../data/astro-citations.js";

import {
  TEXT_SCALE_PRESETS,
  TEXT_SCALE_MIN,
  TEXT_SCALE_MAX,
  clampTextScale,
} from "./text-scale.js";

import { svgSkyVeilGlyph, svgUiGlyph } from "./esoteric-glyphs.js";
import { getDigitalDisplayPrice, isNativeIOS } from "./entitlements.js";

function sanitizeSkyLayersSnapshot(rawLayers) {
  if (!rawLayers || typeof rawLayers !== "object") return null;
  const artOp = toFiniteNumberOrNull(rawLayers.constellationArtOpacity);
  return {
    constellationNames: typeof rawLayers.constellationNames === "boolean" ? rawLayers.constellationNames : true,
    constellationArt: typeof rawLayers.constellationArt === "boolean" ? rawLayers.constellationArt : true,
    constellationArtOpacity: artOp !== null ? Math.max(0, Math.min(1, Math.round(artOp * 1000) / 1000)) : 1.0,
    stars: typeof rawLayers.stars === "boolean" ? rawLayers.stars : true,
    deepSky: Boolean(rawLayers.deepSky),
  };
}

function enrichSavedMomentCamera(baseRecord, rawSource) {
  if (!baseRecord || typeof baseRecord !== "object") return baseRecord;
  const src = rawSource && typeof rawSource === "object" ? rawSource : baseRecord;
  const rawZoom = toFiniteNumberOrNull(src.zenithZoom !== undefined ? src.zenithZoom : src.zoom);
  const zenithZoom = rawZoom !== null ? Math.max(0.88, Math.min(10.0, Math.round(rawZoom * 1000) / 1000)) : null;
  const rawPanX = toFiniteNumberOrNull(src.panX);
  const rawPanY = toFiniteNumberOrNull(src.panY);
  const rawBearing = toFiniteNumberOrNull(src.bearingDeg !== undefined ? src.bearingDeg : src.compassBearingDeg);
  const bearingDeg = rawBearing !== null ? Math.round((((rawBearing % 360) + 360) % 360) * 100) / 100 : null;
  const skyLayers = sanitizeSkyLayersSnapshot(src.skyLayers);
  const out = { ...baseRecord };
  if (zenithZoom !== null) {
    out.zenithZoom = zenithZoom;
    out.zoom = zenithZoom;
  }
  if (rawPanX !== null) out.panX = Math.round(rawPanX * 10000) / 10000;
  if (rawPanY !== null) out.panY = Math.round(rawPanY * 10000) / 10000;
  if (bearingDeg !== null) out.bearingDeg = bearingDeg;
  if (skyLayers) out.skyLayers = skyLayers;
  if (typeof src.showLivePlanets === "boolean") out.showLivePlanets = src.showLivePlanets;
  if (typeof src.showNatalGold === "boolean") out.showNatalGold = src.showNatalGold;
  if (typeof src.showAspects === "boolean") out.showAspects = src.showAspects;
  return out;
}

export function loadSavedMoments(storage = resolveDefaultStorage()) {
  const baseList = desktopLoadSavedMoments(storage);
  if (!storage || typeof storage.getItem !== "function" || baseList.length === 0) {
    return baseList;
  }
  try {
    const rawText = storage.getItem(SAVED_MOMENTS_KEY);
    const parsed = rawText ? JSON.parse(rawText) : null;
    if (!Array.isArray(parsed)) return baseList;
    const rawById = new Map();
    for (const item of parsed) {
      if (item && typeof item === "object" && typeof item.id === "string") {
        rawById.set(item.id.trim(), item);
      }
    }
    return baseList.map((rec) => enrichSavedMomentCamera(rec, rawById.get(rec.id)));
  } catch {
    return baseList;
  }
}

export function saveSkyMoment(momentInput, storage = resolveDefaultStorage()) {
  const existing = loadSavedMoments(storage);
  const baseRes = desktopSaveSkyMoment(momentInput, storage);
  if (!baseRes?.moment) return { moment: null, moments: existing };
  const enrichedMoment = enrichSavedMomentCamera(baseRes.moment, momentInput);
  const next = [enrichedMoment, ...existing.filter((m) => m.id !== enrichedMoment.id)].slice(0, 40);
  if (storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(SAVED_MOMENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return { moment: enrichedMoment, moments: next };
}

export {
  SAVED_MOMENTS_KEY,
  HERO_THEME_IDS,
  DESKTOP_THEME_CATALOG,
  computeTraversedConstellations,
  renderCompassCrossSectionSvg,
  deleteSavedMoment,
};

const THEME_BY_ID = new Map(DESKTOP_THEME_CATALOG.map((t) => [t.id, t]));

const ASTRONOMY_CITATION_IDS = Object.freeze([
  "meeus_aa",
  "jpl_standish",
  "iau_1976_2000",
  "elp_2000_82",
  "imo_meteor_showers",
]);

const ASTROLOGY_LINEAGE_CITATION_IDS = Object.freeze([
  "ptolemy_tetrabiblos",
  "dorotheus_carmen",
  "valens_anthologies",
  "lilly_christian_astrology",
  "hand_planets_in_transit",
  "brennan_hellenistic",
  "george_ancient_astrology",
  "greene_psychological",
  "tarnas_cosmos_psyche",
  "rudhyar_lunation",
]);

const EDGE_TIMELINE_SPANS = Object.freeze([
  Object.freeze({ id: "now", label: "Now" }),
  Object.freeze({ id: "6h", label: "6h" }),
  Object.freeze({ id: "24h", label: "24h" }),
  Object.freeze({ id: "7d", label: "7d" }),
  Object.freeze({ id: "30d", label: "30d" }),
]);

const MOBILE_TEXT_SCALE_STEPS = Object.freeze(TEXT_SCALE_PRESETS.map((p) => p.value));

const ORBITAL_VEIL_ITEMS = Object.freeze([
  Object.freeze({ id: "figures", canonical: "figures", label: "Figures", title: "Full engraved constellation figures & stars" }),
  Object.freeze({ id: "veiled", canonical: "veiled", label: "Veiled", title: "Softened constellation figures behind starlight" }),
  Object.freeze({ id: "stars", canonical: "stars", label: "Stars", title: "Pure starfield without constellation figures" }),
]);

const ORBITAL_LAYER_ITEMS = Object.freeze([
  Object.freeze({ key: "tonight", glyph: "\u25CE", label: "Planets", title: "Show or hide all planets on the sky" }),
  Object.freeze({ key: "birth", glyph: "\u2609", label: "Natal", title: "Show or hide Gold natal birth icons on the sky" }),
]);

const ORBITAL_VIEW_ITEMS = Object.freeze([
  Object.freeze({ id: "wheel", label: "Wheel", title: "Open engraved Natal & Transit Wheel view" }),
  Object.freeze({ id: "relief3d", label: "3D Foil", title: "Toggle 3D celestial relief plate" }),
  Object.freeze({ id: "tarot", label: "Tarot", title: "View framed Tarot poster card" }),
]);

const DEG2RAD = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mod360(deg) {
  const n = toFiniteNumberOrNull(deg);
  if (n === null) return null;
  const r = ((n % 360) + 360) % 360;
  return r === 360 || Object.is(r, -0) ? 0 : r;
}

function angularDistFromZeroDeg(deg) {
  const m = mod360(deg);
  if (m === null) return null;
  return Math.min(m, 360 - m);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeVeilId(veil) {
  const v = String(veil || "figures").trim().toLowerCase();
  if (v === "figures" || v === "all") return "figures";
  if (v === "veiled") return "veiled";
  if (v === "stars") return "stars";
  return v;
}

function normalizeSkyCatalogs(skyMeta) {
  if (!skyMeta || typeof skyMeta !== "object") return null;
  if (skyMeta.meta && Array.isArray(skyMeta.meta.boundaries)) {
    return skyMeta;
  }
  if (Array.isArray(skyMeta.boundaries)) {
    return {
      meta: skyMeta,
      boundaries: skyMeta.boundaries,
      constellationByEntity: skyMeta.constellationByEntity || null,
    };
  }
  return null;
}

function resolveDefaultStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode / sandbox)
  }
  return null;
}

function resolveTzOffsetMinFallback(isoStr, tzOffsetMin = null, lonDeg = null) {
  const explicit = toFiniteNumberOrNull(tzOffsetMin);
  if (explicit !== null) return Math.round(explicit);
  const s = String(isoStr || "").trim();
  const m = /([+-])(\d{2}):?(\d{2})$/.exec(s);
  if (m) {
    const sign = m[1] === "-" ? -1 : 1;
    return sign * (parseInt(m[2], 10) * 60 + parseInt(m[3], 10));
  }
  if (/Z$/i.test(s)) return 0;
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lon !== null) return Math.round(lon / 15) * 60;
  return 0;
}

function formatShortMomentDate(isoStr, ianaTz = null, tzOffsetMin = null, lonDeg = null) {
  try {
    const dt = new Date(isoStr);
    if (!Number.isFinite(dt.getTime())) return "";
    const opts = {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    };
    if (ianaTz) {
      opts.timeZone = ianaTz;
      return new Intl.DateTimeFormat("en-US", opts).format(dt);
    }
    const offMin = resolveTzOffsetMinFallback(isoStr, tzOffsetMin, lonDeg);
    const shifted = new Date(dt.getTime() + offMin * 60000);
    opts.timeZone = "UTC";
    return new Intl.DateTimeFormat("en-US", opts).format(shifted);
  } catch {
    return String(isoStr || "").slice(0, 16).replace("T", " ");
  }
}

// =============================================================================
// 1. PURE TESTABLE UNDO STACK: createMobileUndoStack({ maxSteps = 10 })
// =============================================================================

function normalizeUndoSnapshot(raw) {
  if (!raw || typeof raw !== "object") return null;
  const zoom = toFiniteNumberOrNull(raw.zoom);
  const bearingDeg = toFiniteNumberOrNull(raw.bearingDeg);
  const offsetMin = toFiniteNumberOrNull(raw.offsetMin);

  return {
    presetId: typeof raw.presetId === "string" ? raw.presetId : null,
    mode: typeof raw.mode === "string" ? raw.mode : null,
    skyVeil: typeof raw.skyVeil === "string" ? normalizeVeilId(raw.skyVeil) : null,
    showLivePlanets: typeof raw.showLivePlanets === "boolean" ? raw.showLivePlanets : null,
    showNatalGold: typeof raw.showNatalGold === "boolean" ? raw.showNatalGold : null,
    showAspects: typeof raw.showAspects === "boolean" ? raw.showAspects : null,
    appView: typeof raw.appView === "string" ? raw.appView : null,
    zoom: zoom !== null ? Math.round(zoom * 1000) / 1000 : null,
    bearingDeg: bearingDeg !== null ? Math.round(mod360(bearingDeg) * 10) / 10 : null,
    readingMode: typeof raw.readingMode === "string" ? raw.readingMode : null,
    offsetMin: offsetMin !== null ? Math.round(offsetMin * 100) / 100 : null,
    focusedEntity: raw.focusedEntity !== undefined ? raw.focusedEntity : null,
  };
}

function canonicalUndoSignature(norm) {
  if (!norm) return "";
  const focusKey = norm.focusedEntity && typeof norm.focusedEntity === "object"
    ? JSON.stringify(norm.focusedEntity)
    : String(norm.focusedEntity ?? "");
  return [
    norm.presetId ?? "",
    norm.mode ?? "",
    norm.skyVeil ?? "",
    norm.showLivePlanets === null ? "" : (norm.showLivePlanets ? "1" : "0"),
    norm.showNatalGold === null ? "" : (norm.showNatalGold ? "1" : "0"),
    norm.showAspects === null ? "" : (norm.showAspects ? "1" : "0"),
    norm.appView ?? "",
    norm.zoom === null ? "" : norm.zoom.toFixed(3),
    norm.bearingDeg === null ? "" : norm.bearingDeg.toFixed(1),
    norm.readingMode ?? "",
    norm.offsetMin === null ? "" : norm.offsetMin.toFixed(2),
    focusKey,
  ].join("|");
}

function cloneSnapshot(snap) {
  if (!snap || typeof snap !== "object") return snap;
  const copy = { ...snap };
  if (snap.focusedEntity && typeof snap.focusedEntity === "object") {
    copy.focusedEntity = Array.isArray(snap.focusedEntity)
      ? [...snap.focusedEntity]
      : { ...snap.focusedEntity };
  }
  return copy;
}

/**
 * Pure testable state history stack for 1-tap Mobile Undo.
 * Deduplicates consecutive identical states via canonical signature.
 *
 * @param {{ maxSteps?: number }} [options]
 */
export function createMobileUndoStack({ maxSteps = 10 } = {}) {
  const rawMax = toFiniteNumberOrNull(maxSteps);
  const limit = rawMax !== null ? Math.max(1, Math.round(rawMax)) : 10;
  const entries = [];

  function push(snapshot) {
    const normalized = normalizeUndoSnapshot(snapshot);
    if (!normalized) return false;
    const sig = canonicalUndoSignature(normalized);
    if (entries.length > 0 && entries[entries.length - 1].sig === sig) {
      return false;
    }
    entries.push({
      sig,
      snapshot: cloneSnapshot({ ...snapshot, ...normalized }),
    });
    while (entries.length > limit) {
      entries.shift();
    }
    return true;
  }

  function undo() {
    if (entries.length <= 1) return null;
    entries.pop();
    return cloneSnapshot(entries[entries.length - 1].snapshot);
  }

  function peek() {
    if (entries.length === 0) return null;
    return cloneSnapshot(entries[entries.length - 1].snapshot);
  }

  function canUndo() {
    return entries.length > 1;
  }

  function size() {
    return entries.length;
  }

  function clear() {
    entries.length = 0;
  }

  return {
    push,
    undo,
    peek,
    canUndo,
    size,
    clear,
  };
}

// =============================================================================
// 2. PURE DYNAMIC LUNAR PHASE VECTOR HELPER: formatLunarPhaseGlyph
// =============================================================================

function buildMoonTerminatorPath(illumFrac, waxing) {
  const r = 8.5;
  const cx = 12;
  const topY = cx - r;    // 3.5
  const botY = cx + r;    // 20.5

  if (illumFrac === null) {
    // Clean neutral waxing crescent silhouette when illumination is unknown (no fake 0% claim)
    return `M ${cx} ${topY} A ${r} ${r} 0 0 1 ${cx} ${botY} A 4.2 ${r} 0 0 0 ${cx} ${topY} Z`;
  }

  const f = clamp(illumFrac, 0, 1);
  if (f <= 0.02) {
    // New Moon — thin hollow ring path (rendered as stroke, unlit core)
    return `M ${cx} ${topY} A ${r} ${r} 0 1 0 ${cx} ${botY} A ${r} ${r} 0 1 0 ${cx} ${topY} Z`;
  }
  if (f >= 0.98) {
    // Full Moon — complete illuminated disc
    return `M ${cx} ${topY} A ${r} ${r} 0 1 1 ${cx} ${botY} A ${r} ${r} 0 1 1 ${cx} ${topY} Z`;
  }

  const isWax = waxing !== false;
  const rx = Math.abs(1 - 2 * f) * r;

  if (isWax) {
    // Illuminated right limb: top -> bottom clockwise (sweep=1)
    if (rx < 0.18) {
      // Exact First Quarter
      return `M ${cx} ${topY} A ${r} ${r} 0 0 1 ${cx} ${botY} L ${cx} ${topY} Z`;
    }
    const termSweep = f < 0.5 ? 0 : 1;
    return `M ${cx} ${topY} A ${r} ${r} 0 0 1 ${cx} ${botY} A ${rx.toFixed(2)} ${r} 0 0 ${termSweep} ${cx} ${topY} Z`;
  }

  // Waning: illuminated left limb: top -> bottom counter-clockwise (sweep=0)
  if (rx < 0.18) {
    // Exact Last Quarter
    return `M ${cx} ${topY} A ${r} ${r} 0 0 0 ${cx} ${botY} L ${cx} ${topY} Z`;
  }
  const termSweep = f < 0.5 ? 1 : 0;
  return `M ${cx} ${topY} A ${r} ${r} 0 0 0 ${cx} ${botY} A ${rx.toFixed(2)} ${r} 0 0 ${termSweep} ${cx} ${topY} Z`;
}

function buildMoonPhaseSvg(svgPath, isNew, label) {
  const litClass = isNew ? "m-lunar-lit m-lunar-lit--new" : "m-lunar-lit";
  const fillAttr = isNew ? "none" : "currentColor";
  return `<svg class="m-lunar-svg" viewBox="0 0 24 24" width="15" height="15" role="img" aria-label="${escapeHtml(label)}"><circle class="m-lunar-disc" cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.52"/><path class="${litClass}" d="${svgPath}" fill="${fillAttr}" opacity="${isNew ? "0.4" : "0.94"}"/><circle class="m-lunar-rim" cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.15" opacity="0.52"/></svg>`;
}

/**
 * Pure lunar phase formatter & vector SVG generator.
 * Strictly obeys Law 2 via `toFiniteNumberOrNull` (never coerces null/empty to 0°).
 *
 * Accepts:
 *   - An elongation angle in degrees (`0..360°`, Sun->Moon), OR
 *   - A Moon ephemeris object (`{ elongationDeg, phaseDeg, phasePct, phaseFrac, waxing, phaseWaxing }`).
 *
 * @param {number|object|null|undefined} elongDegOrMoon
 * @returns {{ glyph: string, label: string, illumPct: number|null, waxing: boolean|null, elongationDeg: number|null, svgPath: string, svg: string }}
 */
export function formatLunarPhaseGlyph(elongDegOrMoon) {
  let elongDeg = null;
  let illumFrac = null;
  let waxing = null;

  if (elongDegOrMoon !== null && elongDegOrMoon !== undefined && typeof elongDegOrMoon === "object") {
    const rawElong = toFiniteNumberOrNull(
      elongDegOrMoon.elongationDeg !== undefined
        ? elongDegOrMoon.elongationDeg
        : elongDegOrMoon.phaseDeg
    );
    const rawFrac = toFiniteNumberOrNull(elongDegOrMoon.phaseFrac);
    const rawPct = toFiniteNumberOrNull(elongDegOrMoon.phasePct);
    if (rawElong !== null) {
      elongDeg = mod360(rawElong);
      waxing = elongDeg < 180;
    }
    // Prefer exact 3D Meeus illuminated fraction (phaseFrac / phasePct) over 2D planar cos(elongation)
    // so the mobile top bar stays 100% SSOT-locked with ephemeris.js and canvas Moon labels.
    if (rawFrac !== null) {
      illumFrac = clamp(rawFrac, 0, 1);
    } else if (rawPct !== null) {
      illumFrac = clamp(rawPct / 100, 0, 1);
    } else if (elongDeg !== null) {
      illumFrac = 0.5 * (1 - Math.cos(elongDeg * DEG2RAD));
    }
    if (typeof elongDegOrMoon.waxing === "boolean") {
      waxing = elongDegOrMoon.waxing;
    } else if (typeof elongDegOrMoon.phaseWaxing === "boolean") {
      waxing = elongDegOrMoon.phaseWaxing;
    } else if (waxing === null && illumFrac !== null) {
      waxing = true;
    }
  } else {
    const rawElong = toFiniteNumberOrNull(elongDegOrMoon);
    if (rawElong !== null) {
      elongDeg = mod360(rawElong);
      illumFrac = 0.5 * (1 - Math.cos(elongDeg * DEG2RAD));
      waxing = elongDeg < 180;
    }
  }

  if (illumFrac === null) {
    const fallbackPath = buildMoonTerminatorPath(null, true);
    return {
      glyph: "\u263D",
      label: "Moon",
      illumPct: null,
      waxing: null,
      elongationDeg: null,
      svgPath: fallbackPath,
      svg: buildMoonPhaseSvg(fallbackPath, false, "Moon"),
    };
  }

  const illumPct = Math.round(illumFrac * 100);
  const isWax = waxing !== false;
  const ssotPhase = classifyLunarPhase(illumFrac, isWax) || "Moon";
  const label = ssotPhase;
  const isNew = ssotPhase === "New Moon";
  const PHASE_GLYPH_MAP = {
    "New Moon": "\uD83C\uDF11",
    "Waxing Crescent": "\uD83C\uDF12",
    "First Quarter": "\uD83C\uDF13",
    "Waxing Gibbous": "\uD83C\uDF14",
    "Full Moon": "\uD83C\uDF15",
    "Waning Gibbous": "\uD83C\uDF16",
    "Last Quarter": "\uD83C\uDF17",
    "Waning Crescent": "\uD83C\uDF18",
  };
  const glyph = PHASE_GLYPH_MAP[ssotPhase] || "\u263D";

  const svgPath = buildMoonTerminatorPath(illumFrac, isWax);
  const svg = buildMoonPhaseSvg(svgPath, isNew, `${label} ${illumPct}%`);

  return {
    glyph,
    label,
    illumPct,
    waxing: isWax,
    elongationDeg: elongDeg,
    svgPath,
    svg,
  };
}

// =============================================================================
// 3. PURE HORIZON COLLAR TICK & UPRIGHT LABEL GEOMETRY
// =============================================================================

function normalizeUprightAngleDeg(rawDeg) {
  let a = (((rawDeg % 360) + 540) % 360) - 180;
  let flipped = false;
  if (a > 90) {
    a -= 180;
    flipped = true;
  } else if (a < -90) {
    a += 180;
    flipped = true;
  }
  if (Object.is(a, -0)) a = 0;
  return { angleDeg: Math.round(a * 100) / 100, flipped };
}

/**
 * Pure geometry solver for the zoomed/twisted Mobile Horizon Collar HUD.
 * Matches `engine.js` line 1364 (`orthoCam.up = (-sin(bearing), cos(bearing), 0)`)
 * and `frame-geometry.js` line 1277 (`0° N = +Y`, `90° E = -X`, `180° S = -Y`, `270° W = +X`),
 * so bearing `θ` rotates North clockwise from top to `screenAngleDeg = θ`, and any azimuth `az`
 * sits at `screenAngleDeg = bearing - az` clockwise from 12 o'clock.
 *
 * Strictly obeys Law 2 via `toFiniteNumberOrNull`.
 * Guarantees NO label is ever upside-down (`textAngleDeg ∈ [-90°, +90°]`) and skips
 * colliding minor numerals automatically when `radiusPx` is compact.
 *
 * @param {{ centerX: number, centerY: number, radiusPx: number, bearingDeg?: number|null, zoom?: number|null }} params
 */
export function computeHorizonCollarTickGeometry({
  centerX,
  centerY,
  radiusPx,
  bearingDeg = 0,
  zoom = 1,
} = {}) {
  const cx = toFiniteNumberOrNull(centerX);
  const cy = toFiniteNumberOrNull(centerY);
  const r = toFiniteNumberOrNull(radiusPx);
  const rawBearing = toFiniteNumberOrNull(bearingDeg);
  const rawZoom = toFiniteNumberOrNull(zoom);

  if (cx === null || cy === null || r === null || r <= 0) {
    return {
      valid: false,
      isActive: false,
      isZoomed: false,
      isTwisted: false,
      bearingDeg: rawBearing !== null ? mod360(rawBearing) : null,
      zoom: rawZoom,
      cardinals: [],
      ticks: [],
      numerals: [],
      northMarker: null,
    };
  }

  const effBearing = rawBearing !== null ? mod360(rawBearing) : 0;
  const effZoom = rawZoom !== null && rawZoom > 0 ? rawZoom : 1;
  const twistDelta = angularDistFromZeroDeg(effBearing) ?? 0;
  const isZoomed = effZoom > 1.005;
  const isTwisted = twistDelta > 0.5;
  const isActive = isZoomed || isTwisted;

  const cardinalDefs = [
    { azDeg: 0, label: r >= 112 ? "NORTH HORIZON" : "NORTH", shortLabel: "N", isNorth: true },
    { azDeg: 90, label: "EAST", shortLabel: "E", isNorth: false },
    { azDeg: 180, label: "SOUTH", shortLabel: "S", isNorth: false },
    { azDeg: 270, label: "WEST", shortLabel: "W", isNorth: false },
  ];

  // Point on rim at screen clockwise angle from top (0° = 12 o'clock, +90° = 3 o'clock)
  const rimPoint = (azDeg, radPx) => {
    const screenAngleDeg = mod360(effBearing - azDeg);
    const screenRad = screenAngleDeg * DEG2RAD;
    return {
      screenAngleDeg,
      x: Math.round((cx + radPx * Math.sin(screenRad)) * 100) / 100,
      y: Math.round((cy - radPx * Math.cos(screenRad)) * 100) / 100,
    };
  };

  const labelRadius = r + (r >= 140 ? 15 : 12);
  const numeralRadius = r + (r >= 140 ? 13 : 10.5);

  const cardinals = cardinalDefs.map((def) => {
    const pos = rimPoint(def.azDeg, labelRadius);
    const { angleDeg, flipped } = normalizeUprightAngleDeg(pos.screenAngleDeg);
    return {
      azDeg: def.azDeg,
      label: def.label,
      shortLabel: def.shortLabel,
      isNorth: def.isNorth,
      screenAngleDeg: pos.screenAngleDeg,
      x: pos.x,
      y: pos.y,
      textAngleDeg: angleDeg,
      flipped,
    };
  });

  // 24 ticks every 15° around the aperture rim
  const ticks = [];
  for (let az = 0; az < 360; az += 15) {
    const isCardinal = az % 90 === 0;
    const isMajor30 = az % 30 === 0;
    const tickLen = isCardinal ? 7.5 : (isMajor30 ? 5.0 : 2.8);
    const pInner = rimPoint(az, r - 0.5);
    const pOuter = rimPoint(az, r + tickLen);
    ticks.push({
      azDeg: az,
      isCardinal,
      isMajor: isMajor30,
      screenAngleDeg: pInner.screenAngleDeg,
      x1: pInner.x,
      y1: pInner.y,
      x2: pOuter.x,
      y2: pOuter.y,
    });
  }

  // Azimuth numerals every 30° (or 15° when zoomed large), strictly skipping collisions with cardinals
  // Calculate minimum angular clearance needed around NORTH HORIZON vs E/S/W based on real arc length
  const northHalfArcDeg = (46 / Math.max(60, labelRadius)) / DEG2RAD;
  const minorCardHalfArcDeg = (22 / Math.max(60, labelRadius)) / DEG2RAD;
  const numeralStep = r >= 185 ? 30 : 30;
  const minNumeralGapPx = 22;

  const numerals = [];
  let lastPlacedAz = null;

  for (let az = 0; az < 360; az += numeralStep) {
    if (az % 90 === 0) continue; // Cardinal labels occupy 0°, 90°, 180°, 270°

    // Check geometric arc clearance against NORTH HORIZON (0°) and E/S/W
    const distNorth = Math.min(az, 360 - az);
    if (distNorth < northHalfArcDeg + 8) continue;

    const distE = Math.abs(az - 90);
    const distS = Math.abs(az - 180);
    const distW = Math.abs(az - 270);
    if (Math.min(distE, distS, distW) < minorCardHalfArcDeg + 6) continue;

    if (lastPlacedAz !== null) {
      const arcPx = ((az - lastPlacedAz) * DEG2RAD) * numeralRadius;
      if (arcPx < minNumeralGapPx) continue;
    }

    const pos = rimPoint(az, numeralRadius);
    const { angleDeg, flipped } = normalizeUprightAngleDeg(pos.screenAngleDeg);
    numerals.push({
      azDeg: az,
      label: `${az}\u00B0`,
      screenAngleDeg: pos.screenAngleDeg,
      x: pos.x,
      y: pos.y,
      textAngleDeg: angleDeg,
      flipped,
    });
    lastPlacedAz = az;
  }

  const northMarker = cardinals[0] || null;

  return {
    valid: true,
    isActive,
    isZoomed,
    isTwisted,
    twistDeltaDeg: Math.round(twistDelta * 10) / 10,
    bearingDeg: effBearing,
    zoom: effZoom,
    centerX: cx,
    centerY: cy,
    radiusPx: r,
    cardinals,
    ticks,
    numerals,
    northMarker,
  };
}

// =============================================================================
// 4. MAIN MOBILE INSTRUMENTS CONTROLLER: createMobileInstruments(deps)
// =============================================================================

function formatHorizonDetailLine(astroInfo) {
  const horiz = astroInfo?.horizontal || null;
  const eq = astroInfo?.equatorial || null;
  const parts = [];
  if (horiz) {
    const alt = toFiniteNumberOrNull(horiz.altDeg);
    const az = toFiniteNumberOrNull(horiz.azDeg);
    if (alt !== null) {
      const cleanAlt = Math.abs(alt) < 0.05 ? 0 : alt;
      parts.push(`${horiz.aboveHorizon ? "Above" : "Below"} Horizon (${cleanAlt >= 0 ? "+" : ""}${cleanAlt.toFixed(1)}\u00B0)`);
    }
    if (az !== null) {
      parts.push(`Az ${az.toFixed(0)}\u00B0 ${horiz.compassDir || ""}`.trim());
    }
  }
  if (eq && eq.raFormatted && eq.decFormatted) {
    parts.push(`J2000 ${eq.raFormatted}, ${eq.decFormatted}`);
  }
  return parts.join(" \u00B7 ") || "\u2014";
}

function isMoonLikeName(name) {
  const s = String(name || "").trim().toLowerCase();
  return s === "moon" || s.startsWith("moon ") || s.includes("lunar") || s.includes("full moon") || s.includes("new moon");
}

function buildMiniGlobeSvg() {
  return `
    <span class="m-orb-eye-wrap" aria-hidden="true">
      <img class="m-orb-eye-img" src="./assets/icons/mobile-third-eye.png" width="26" height="26" alt="" decoding="async" />
    </span>
  `.trim();
}

export const GEO_PROMPT_STORAGE_KEY = "pathfindr.heavens.geoPrompted.v1";

/**
 * Create the dedicated Mobile Chalkboard Instruments Controller (`<= 1039px`).
 *
 * @param {object} [deps]
 */
export function createMobileInstruments(deps = {}) {
  const storage = deps.storage || resolveDefaultStorage();
  const stateBus = deps.stateBus || null;
  const undoStack = createMobileUndoStack({ maxSteps: deps.maxUndoSteps ?? 10 });

  const uiState = {
    viewOrbOpen: false,
    viewOrbExpanded: false,
    momentsOpen: false,
    logMenuOpen: false,
    sourcesOpen: false,
    edgeTimelineOpen: false,
    textDialOpen: false,
    dockCollapsed: false,
    compassActive: false,
    presetId: "ASA_SMITH_1850",
    skyVeil: "veiled",
    skyLayers: {
      constellationNames: true,
      constellationArt: true,
      constellationArtOpacity: 1.0,
      stars: true,
      deepSky: false,
    },
    mapTextScale: 1.14,
    showLivePlanets: true,
    showNatalGold: true,
    showAspects: false,
    appView: "sky",
    mode: "local",
    soundMuted: false,
    textScale: 1,
    textScaleLabel: "100%",
    skyKeySearchQuery: "",
    timelineState: {
      span: "now",
      isPlaying: false,
      timeLabel: "Live Sky",
      fraction: 0.5,
    },
    skyContext: {
      mode: "local",
      locationLabel: "Local Horizon",
      dateTimeLabel: "Live Sky",
      birthLabel: "",
      isUnsavedBirth: false,
      timeUnknown: false,
      moon: null,
      moonSign: "",
    },
    focusContext: null,
    compassState: {
      ptA: null,
      ptB: null,
      measurement: null,
      anchorEval: null,
      traversed: [],
    },
    apertureState: null,
  };

  const els = {
    viewOrbRoot: null,
    viewOrbHub: null,
    viewOrbStage: null,
    topReadout: null,
    focusWhisper: null,
    geoPrompt: null,
    stageBar: null,
    compassStage: null,
    horizonHud: null,
    horizonSvg: null,
    horizonResetBtn: null,
    momentsTrigger: null,
    momentsDrawer: null,
    momentsTitleInput: null,
    momentsList: null,
    undoBtn: null,
    logTrigger: null,
    logPopover: null,
    sheetEl: null,
    sheetHead: null,
    sheetBody: null,
    sheetCompassBtn: null,
    sheetCompassBar: null,
    skyKeySearchBar: null,
    skyKeySearchInput: null,
    skyKeySearchClear: null,
    skyKeySearchResults: null,
    textDialBtn: null,
    textDialBar: null,
    textDialRuler: null,
    textDialThumb: null,
    textDialReadout: null,
    orbTextRuler: null,
    orbTextThumb: null,
    orbTextReadout: null,
    orbTextDec: null,
    orbTextInc: null,
    copyBtn: null,
    scrollCue: null,
    textDecBtn: null,
    textIncBtn: null,
    sourcesBtn: null,
    dockEl: null,
    dockGlyphBtn: null,
    dockCollapseBtn: null,
    edgeTimelineRail: null,
    edgeTimelineTrack: null,
    edgeTimelineLocBtn: null,
    edgeTimelineTimeBtn: null,
    edgeTimelineMoonDot: null,
    edgeTimelineMoonBtn: null,
    edgeTimelineSpanBtn: null,
    edgeTimelineInlinePlayBtn: null,
    edgeTimelinePanel: null,
    edgeTimelineBead: null,
    edgeTimelineScrubHint: null,
    edgeTimelineScrub: null,
    edgeTimelinePlayBtn: null,
    edgeTimelineTimeLabel: null,
    sourcesTrigger: null,
    sourcesDrawer: null,
  };

  const cleanupFns = [];
  const twinkleTimers = new WeakMap();
  const twinkleRafs = new WeakMap();
  let copyFeedbackTimer = null;
  let scrollCueRafId = 0;
  let dockMounted = false;
  let edgeTimelineMounted = false;
  let sourcesDrawerMounted = false;

  function addTrackedListener(target, type, handler, opts) {
    if (!target || typeof target.addEventListener !== "function") return;
    target.addEventListener(type, handler, opts);
    cleanupFns.push(() => target.removeEventListener(type, handler, opts));
  }

  function triggerChalkboardTwinkle(el) {
    if (!el || !el.classList) return;
    const prevTimer = twinkleTimers.get(el);
    if (prevTimer) {
      clearTimeout(prevTimer);
      twinkleTimers.delete(el);
    }
    const prevRaf = twinkleRafs.get(el);
    if (prevRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(prevRaf);
      twinkleRafs.delete(el);
    }
    el.classList.remove("is-twinkling");
    const activate = () => {
      twinkleRafs.delete(el);
      el.classList.add("is-twinkling");
      const timer = setTimeout(() => {
        el.classList.remove("is-twinkling");
        twinkleTimers.delete(el);
      }, 390);
      twinkleTimers.set(el, timer);
    };
    if (typeof requestAnimationFrame === "function") {
      const rafId = requestAnimationFrame(activate);
      twinkleRafs.set(el, rafId);
    } else {
      activate();
    }
  }

  function closeAllPopovers(except = null) {
    if (except !== "viewOrb" && uiState.viewOrbOpen) closeOrbitalView();
    if (except !== "moments" && uiState.momentsOpen) closeSavedMoments();
    if (except !== "logMenu" && uiState.logMenuOpen) closeLogMenu();
    if (except !== "sources" && uiState.sourcesOpen) closeSourcesDrawer();
    if (except !== "edgeTimeline" && uiState.edgeTimelineOpen) closeEdgeTimeline();
    if (except !== "textDial" && uiState.textDialOpen) setTextDialOpen(false);
  }

  // ---------------------------------------------------------------------------
  // 1. MINI-GLOBE ORBITAL VIEW & THEME INSTRUMENT (`#mobile-view-orb`)
  // ---------------------------------------------------------------------------

  function updateOrbitalLayout() {
    if (!els.viewOrbRoot || !els.viewOrbStage) return;
    const open = uiState.viewOrbOpen;
    const expanded = uiState.viewOrbExpanded;

    els.viewOrbRoot.classList.toggle("is-open", open);
    els.viewOrbRoot.classList.toggle("is-expanded", expanded);
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("is-mobile-orb-open", open);
    }
    if (els.viewOrbHub) {
      els.viewOrbHub.setAttribute("aria-expanded", open ? "true" : "false");
    }

    // Center the condensed theme arc across the mobile viewport and strictly clear
    // the upper sky disc & NORTH HORIZON rim on every screen height (logged out & logged in).
    const vw = typeof window !== "undefined" ? window.innerWidth : 390;
    const vh = typeof window !== "undefined" ? window.innerHeight : 844;
    const hubRect = els.viewOrbHub && typeof els.viewOrbHub.getBoundingClientRect === "function"
      ? els.viewOrbHub.getBoundingClientRect()
      : { left: vw - 132, top: 6, width: 34, height: 34 };
    const hubCx = hubRect.left + hubRect.width * 0.5;
    const hubCy = hubRect.top + hubRect.height * 0.5;

    const ap = uiState.apertureState || (typeof deps.getApertureState === "function" ? deps.getApertureState() : null);
    const apCy = toFiniteNumberOrNull(ap?.discCenterY ?? ap?.centerY);
    const apR = toFiniteNumberOrNull(ap?.discOuterRadiusPx ?? ap?.discRadiusPx ?? ap?.radiusPx);
    // Keep clear above the engraved NORTH HORIZON ring
    const safeBottomPx = (apCy !== null && apR !== null && apR > 40)
      ? Math.max(150, Math.floor(apCy - apR - 10))
      : Math.round(vh * 0.27);
    const availRelH = Math.max(122, safeBottomPx - hubCy);
    const isShort = availRelH < 175;

    const ringGuides = els.viewOrbStage.querySelector(".m-orb-ring-guides");
    if (ringGuides) {
      ringGuides.style.setProperty("--m-guide-x", `${(vw * 0.5 - hubCx).toFixed(1)}px`);
    }

    const placeShallowArc = (idx, count, marginX, edgeY, sagY) => {
      const t = count > 1 ? idx / (count - 1) : 0.5;
      const u = (t - 0.5) * 2; // -1 .. +1
      const absX = marginX + t * Math.max(0, vw - marginX * 2);
      const relX = absX - hubCx;
      const relY = edgeY + (1 - u * u) * sagY;
      return { x: relX, y: relY };
    };

    // Condensed Primary orbital arc tucked tightly beneath the 44px crown
    const primaryNodes = els.viewOrbStage.querySelectorAll("[data-m-orb-ring='primary']");
    const primaryMarginX = Math.min(38, Math.max(30, vw * 0.095));
    const primaryCount = primaryNodes.length || 5;
    const primaryEdgeY = isShort ? 33 : 38;
    const primarySagY = isShort ? 4 : 6;
    primaryNodes.forEach((node, idx) => {
      const { x, y } = placeShallowArc(idx, primaryCount, primaryMarginX, primaryEdgeY, primarySagY);
      node.style.setProperty("--m-orb-x", `${x.toFixed(1)}px`);
      node.style.setProperty("--m-orb-y", `${y.toFixed(1)}px`);
      node.style.setProperty("--m-orb-delay", `${idx * 18}ms`);
    });

    // Secondary expanded theme arc tightly below primary row
    const extraNodes = els.viewOrbStage.querySelectorAll("[data-m-orb-ring='extra-themes']");
    const extraMarginX = vw <= 370 ? 26 : 30;
    const extraCount = extraNodes.length || 6;
    const extraEdgeY = isShort ? 63 : 72;
    const extraSagY = isShort ? 3 : 5;
    extraNodes.forEach((node, idx) => {
      const { x, y } = placeShallowArc(idx, extraCount, extraMarginX, extraEdgeY, extraSagY);
      node.style.setProperty("--m-orb-x", `${x.toFixed(1)}px`);
      node.style.setProperty("--m-orb-y", `${y.toFixed(1)}px`);
      node.style.setProperty("--m-orb-delay", `${idx * 16}ms`);
      node.hidden = !expanded;
    });

    // Outer orbiting nest: ultra-condensed unboxed hairline rows strictly clearing the sky disc
    const outerNest = els.viewOrbStage.querySelector(".m-orb-outer-nest");
    if (outerNest) {
      const nestTop = expanded
        ? (isShort ? 84 : 96)
        : (isShort ? 54 : 63);
      const nestWidth = Math.min(vw - 20, 338);
      const desiredLeft = clamp(vw * 0.5 - nestWidth * 0.5, 10, vw - nestWidth - 10);
      // Always guarantee enough vertical room so Layer toggles, Art Fade, Map Text slider, Views & Store link stay reachable
      const maxNestH = Math.max(196, Math.min(350, Math.floor(vh - hubCy - nestTop - 24)));
      outerNest.style.setProperty("--m-nest-x", `${(desiredLeft - hubCx).toFixed(1)}px`);
      outerNest.style.setProperty("--m-nest-y", `${nestTop}px`);
      outerNest.style.setProperty("--m-nest-w", `${nestWidth}px`);
      outerNest.style.setProperty("--m-nest-max-h", `${maxNestH}px`);
    }
  }

  function openOrbitalView() {
    closeAllPopovers("viewOrb");
    uiState.viewOrbOpen = true;
    syncViewState();
    updateOrbitalLayout();
  }

  function closeOrbitalView() {
    uiState.viewOrbOpen = false;
    uiState.viewOrbExpanded = false;
    updateOrbitalLayout();
  }

  function syncViewState(next = {}) {
    if (next.presetId && THEME_BY_ID.has(next.presetId)) {
      uiState.presetId = next.presetId;
    }
    if (next.skyVeil !== undefined) {
      uiState.skyVeil = normalizeVeilId(next.skyVeil);
    }
    if (next.skyLayers && typeof next.skyLayers === "object") {
      const sl = next.skyLayers;
      const artOp = toFiniteNumberOrNull(sl.constellationArtOpacity);
      uiState.skyLayers = {
        constellationNames: typeof sl.constellationNames === "boolean" ? sl.constellationNames : uiState.skyLayers.constellationNames,
        constellationArt: typeof sl.constellationArt === "boolean" ? sl.constellationArt : uiState.skyLayers.constellationArt,
        constellationArtOpacity: artOp !== null ? clamp(artOp, 0, 1) : uiState.skyLayers.constellationArtOpacity,
        stars: typeof sl.stars === "boolean" ? sl.stars : uiState.skyLayers.stars,
        deepSky: typeof sl.deepSky === "boolean" ? sl.deepSky : uiState.skyLayers.deepSky,
      };
    }
    if (next.mapTextScale !== undefined) {
      const mts = toFiniteNumberOrNull(next.mapTextScale);
      if (mts !== null) uiState.mapTextScale = clamp(mts, 0.85, 1.65);
    }
    if (typeof next.showLivePlanets === "boolean") {
      uiState.showLivePlanets = next.showLivePlanets;
    }
    if (typeof next.showNatalGold === "boolean") {
      uiState.showNatalGold = next.showNatalGold;
    }
    if (typeof next.showAspects === "boolean") {
      uiState.showAspects = next.showAspects;
    }
    if (typeof next.showWheelOverlay === "boolean") {
      uiState.showWheelOverlay = next.showWheelOverlay;
    }
    if (typeof next.appView === "string" && next.appView) {
      uiState.appView = next.appView;
    }
    if (typeof next.mode === "string" && next.mode) {
      uiState.mode = next.mode;
      uiState.skyContext.mode = next.mode;
    }
    if (typeof next.soundMuted === "boolean") {
      uiState.soundMuted = next.soundMuted;
    }
    if (typeof next.themesLocked === "boolean") {
      uiState.themesLocked = next.themesLocked;
    }

    const activeTheme = THEME_BY_ID.get(uiState.presetId) || DESKTOP_THEME_CATALOG[0];

    if (els.viewOrbHub) {
      els.viewOrbHub.style.setProperty("--m-orb-swatch-a", activeTheme.swatch[0]);
      els.viewOrbHub.style.setProperty("--m-orb-swatch-b", activeTheme.swatch[1]);
      els.viewOrbHub.style.setProperty("--m-orb-swatch-c", activeTheme.swatch[2]);
      els.viewOrbHub.setAttribute("aria-label", `Theme & Sky View (${activeTheme.fullLabel})`);
      els.viewOrbHub.setAttribute("title", `Theme & Sky View \u00B7 ${activeTheme.fullLabel}`);
      const stopA = els.viewOrbHub.querySelector(".m-orb-stop-a");
      const stopB = els.viewOrbHub.querySelector(".m-orb-stop-b");
      const stopC = els.viewOrbHub.querySelector(".m-orb-stop-c");
      if (stopA) stopA.setAttribute("stop-color", activeTheme.swatch[0]);
      if (stopB) stopB.setAttribute("stop-color", activeTheme.swatch[1]);
      if (stopC) stopC.setAttribute("stop-color", activeTheme.swatch[2]);
    }

    if (els.viewOrbStage) {
      els.viewOrbStage.querySelectorAll("[data-m-orb-preset]").forEach((btn) => {
        const isActive = btn.dataset.mOrbPreset === uiState.presetId;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      const expandBtn = els.viewOrbStage.querySelector("[data-m-orb-action='toggle-all-themes']");
      if (expandBtn) {
        expandBtn.classList.toggle("is-active", uiState.viewOrbExpanded);
        expandBtn.setAttribute("aria-expanded", uiState.viewOrbExpanded ? "true" : "false");
        const lbl = expandBtn.querySelector(".m-orb-node-label");
        if (lbl) lbl.textContent = uiState.viewOrbExpanded ? "Less" : "All 10";
      }

      els.viewOrbStage.querySelectorAll("[data-m-orb-veil]").forEach((btn) => {
        const isActive = normalizeVeilId(btn.dataset.mOrbVeil) === uiState.skyVeil;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      const sl = uiState.skyLayers || {};
      els.viewOrbStage.querySelectorAll("[data-m-sky-layer]").forEach((btn) => {
        const k = btn.dataset.mSkyLayer;
        const on = k === "constellationNames"
          ? sl.constellationNames !== false
          : k === "constellationArt"
            ? sl.constellationArt !== false
            : k === "stars"
              ? sl.stars !== false
              : Boolean(sl.deepSky);
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const artPct = Math.round(clamp(toFiniteNumberOrNull(sl.constellationArtOpacity) ?? 1, 0, 1) * 100);
      const artSlider = els.viewOrbStage.querySelector("[data-m-art-opacity-slider]");
      if (artSlider && Number(artSlider.value) !== artPct) {
        artSlider.value = String(artPct);
      }
      const artReadout = els.viewOrbStage.querySelector("[data-m-art-opacity-readout]");
      if (artReadout) artReadout.textContent = `${artPct}%`;

      const mapPct = Math.round(clamp(toFiniteNumberOrNull(uiState.mapTextScale) ?? 1.14, 0.85, 1.65) * 100);
      const mapSlider = els.viewOrbStage.querySelector("[data-m-map-text-slider]");
      if (mapSlider && Number(mapSlider.value) !== mapPct) {
        mapSlider.value = String(mapPct);
      }
      const mapReadout = els.viewOrbStage.querySelector("[data-map-text-readout]");
      if (mapReadout) mapReadout.textContent = `${mapPct}%`;

      els.viewOrbStage.querySelectorAll("[data-m-orb-layer]").forEach((btn) => {
        const k = btn.dataset.mOrbLayer;
        const on = k === "tonight"
          ? uiState.showLivePlanets
          : k === "birth"
            ? uiState.showNatalGold
            : (k === "wheel" ? Boolean(uiState.showWheelOverlay) : uiState.showAspects);
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });

      els.viewOrbStage.querySelectorAll("[data-m-orb-view]").forEach((btn) => {
        const isActive = btn.dataset.mOrbView === uiState.appView;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      const lockNote = els.viewOrbStage.querySelector("[data-m-orb-theme-lock-note]");
      if (lockNote) {
        lockNote.hidden = !uiState.themesLocked;
      }
    }

    if (els.stageBar) {
      els.stageBar.querySelectorAll("[data-m-stage-veil]").forEach((btn) => {
        const isActive = normalizeVeilId(btn.dataset.mStageVeil) === uiState.skyVeil;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
      els.stageBar.querySelectorAll("[data-m-stage-layer]").forEach((btn) => {
        const k = btn.dataset.mStageLayer;
        const on = k === "tonight"
          ? uiState.showLivePlanets
          : k === "birth"
            ? uiState.showNatalGold
            : (k === "wheel" ? uiState.appView === "wheel" : uiState.showAspects);
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    if (els.logPopover) {
      const soundBtn = els.logPopover.querySelector("[data-m-log-action='sound']");
      if (soundBtn) {
        soundBtn.classList.toggle("is-muted", uiState.soundMuted);
        soundBtn.setAttribute("aria-pressed", uiState.soundMuted ? "true" : "false");
        const sub = soundBtn.querySelector(".m-log-item-state");
        if (sub) sub.textContent = uiState.soundMuted ? "Off" : "On";
      }
    }

    renderTopChalkboardReadout();
  }

  function mountViewOrb(containerEl) {
    if (!containerEl || typeof document === "undefined") return null;
    els.viewOrbRoot = containerEl;
    containerEl.classList.add("mobile-view-orb");
    containerEl.innerHTML = "";

    const hubBtn = document.createElement("button");
    hubBtn.id = "btn-mobile-view-orb-hub";
    hubBtn.type = "button";
    hubBtn.className = "m-orb-hub";
    hubBtn.setAttribute("aria-haspopup", "true");
    hubBtn.setAttribute("aria-expanded", "false");
    hubBtn.setAttribute("aria-label", "Theme and Sky View");
    hubBtn.innerHTML = buildMiniGlobeSvg();

    const stage = document.createElement("div");
    stage.className = "m-orb-stage";
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "Sky plate themes and layers");

    const ringGuides = document.createElement("div");
    ringGuides.className = "m-orb-ring-guides";
    ringGuides.setAttribute("aria-hidden", "true");
    stage.appendChild(ringGuides);

    // Inner Orbital Ring: 4 Hero Themes
    const heroThemes = DESKTOP_THEME_CATALOG.filter((t) => HERO_THEME_IDS.includes(t.id));
    for (const theme of heroThemes) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "m-orb-node";
      node.dataset.mOrbRing = "primary";
      node.dataset.mOrbPreset = theme.id;
      node.setAttribute("aria-pressed", "false");
      node.title = theme.fullLabel;
      node.innerHTML = `
        <span class="m-orb-swatch ${theme.sealClass}" style="background:radial-gradient(circle at 32% 28%, ${theme.swatch[0]} 0%, ${theme.swatch[1]} 55%, ${theme.swatch[2]} 100%)" aria-hidden="true"></span>
        <span class="m-orb-node-label">${escapeHtml(theme.label)}</span>
      `;
      node.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetStart?.(theme.id);
        }
      });
      node.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetEnd?.(theme.id);
        }
      });
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        const accepted = typeof deps.onSelectPreset === "function"
          ? deps.onSelectPreset(theme.id)
          : true;
        if (accepted !== false) {
          uiState.presetId = theme.id;
          syncViewState({ presetId: theme.id });
        }
      });
      stage.appendChild(node);
    }

    // 5th Primary Node: "All 10" unfold toggle
    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "m-orb-node m-orb-node--expand";
    expandBtn.dataset.mOrbRing = "primary";
    expandBtn.dataset.mOrbAction = "toggle-all-themes";
    expandBtn.setAttribute("aria-expanded", "false");
    expandBtn.title = "Reveal all 10 antique and cosmic plates";
    expandBtn.innerHTML = `
      <span class="m-orb-expand-dot" aria-hidden="true">&#x2726;</span>
      <span class="m-orb-node-label">All 10</span>
    `;
    expandBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      uiState.viewOrbExpanded = !uiState.viewOrbExpanded;
      updateOrbitalLayout();
      syncViewState();
    });
    stage.appendChild(expandBtn);

    // Secondary Orbital Ring: 6 remaining themes
    const extraThemes = DESKTOP_THEME_CATALOG.filter((t) => !HERO_THEME_IDS.includes(t.id));
    for (const theme of extraThemes) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "m-orb-node m-orb-node--extra";
      node.dataset.mOrbRing = "extra-themes";
      node.dataset.mOrbPreset = theme.id;
      node.hidden = true;
      node.setAttribute("aria-pressed", "false");
      node.title = theme.fullLabel;
      node.innerHTML = `
        <span class="m-orb-swatch ${theme.sealClass}" style="background:radial-gradient(circle at 32% 28%, ${theme.swatch[0]} 0%, ${theme.swatch[1]} 55%, ${theme.swatch[2]} 100%)" aria-hidden="true"></span>
        <span class="m-orb-node-label">${escapeHtml(theme.label)}</span>
      `;
      node.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetStart?.(theme.id);
        }
      });
      node.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetEnd?.(theme.id);
        }
      });
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        const accepted = typeof deps.onSelectPreset === "function"
          ? deps.onSelectPreset(theme.id)
          : true;
        if (accepted !== false) {
          uiState.presetId = theme.id;
          syncViewState({ presetId: theme.id });
        }
      });
      stage.appendChild(node);
    }

    // Outer Orbiting Nest: Clean Layer Toggles, Art Fade & Map Text Sliders, Views, Themes note, & Merch Store Link
    const outerNest = document.createElement("div");
    outerNest.className = "m-orb-outer-nest";
    const stopNestEvt = (e) => e.stopPropagation();
    outerNest.addEventListener("pointerdown", stopNestEvt);
    outerNest.addEventListener("touchstart", stopNestEvt, { passive: true });
    outerNest.addEventListener("click", stopNestEvt);
    outerNest.addEventListener("input", stopNestEvt);
    outerNest.addEventListener("change", stopNestEvt);

    const folioShortPrice = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
    const isIosNative = isNativeIOS();

    if (!isIosNative) {
      const themesSub = document.createElement("div");
      themesSub.className = "m-orb-themes-sub";
      themesSub.innerHTML = `<span class="m-orb-nest-kicker">Themes</span><span class="m-orb-themes-hint">More coming soon</span>`;
      outerNest.appendChild(themesSub);
    }

    const themeLockNote = document.createElement("div");
    themeLockNote.className = "m-orb-theme-lock-note";
    themeLockNote.dataset.mOrbThemeLockNote = "true";
    themeLockNote.hidden = !uiState.themesLocked;
    const lockCtaLabel = isIosNative
      ? (folioShortPrice ? `Pathfindr Pass (${escapeHtml(folioShortPrice)})` : "Pathfindr Pass")
      : `Early Access (${escapeHtml(folioShortPrice)})`;
    themeLockNote.innerHTML = `
      <span class="m-orb-lock-copy">Preview &middot; Keep all 10 with</span>
      <button type="button" class="m-orb-lock-cta" data-m-orb-action="open-upgrade" data-theme-lock-cta="true">${lockCtaLabel}</button>
    `;
    themeLockNote.querySelector("[data-m-orb-action='open-upgrade']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      closeOrbitalView();
      deps.onOpenUpgrade?.({ featureKey: "all_finishes" });
    });
    outerNest.appendChild(themeLockNote);

    const buildRow = (kickerText, items, buildBtn) => {
      const row = document.createElement("div");
      row.className = "m-orb-nest-row";
      const kicker = document.createElement("span");
      kicker.className = "m-orb-nest-kicker";
      kicker.textContent = kickerText;
      row.appendChild(kicker);
      const group = document.createElement("div");
      group.className = "m-orb-nest-group";
      for (const item of items) {
        group.appendChild(buildBtn(item));
      }
      row.appendChild(group);
      return row;
    };

    const SKY_LAYER_ITEMS = [
      { key: "constellationNames", label: "Names", title: "Show or hide constellation names" },
      { key: "constellationArt", label: "Art", title: "Show or hide constellation artwork" },
      { key: "stars", label: "Stars", title: "Show or hide starfield" },
      { key: "deepSky", label: "Deep Sky", title: "Show or hide galaxies, nebulae & clusters" },
    ];
    outerNest.appendChild(
      buildRow("Sky", SKY_LAYER_ITEMS, (item) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "m-orb-nest-btn";
        b.dataset.mSkyLayer = item.key;
        b.setAttribute("aria-pressed", item.key === "deepSky" ? "false" : "true");
        b.title = item.title;
        b.textContent = item.label;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const sl = uiState.skyLayers;
          const prevOn = Boolean(sl[item.key]);
          const nextOn = !prevOn;
          sl[item.key] = nextOn;
          let accepted = true;
          if (item.key === "constellationNames") accepted = deps.onSetConstellationNamesVisible?.(nextOn);
          else if (item.key === "constellationArt") accepted = deps.onSetConstellationArtVisible?.(nextOn);
          else if (item.key === "stars") accepted = deps.onSetStarsVisible?.(nextOn);
          else if (item.key === "deepSky") accepted = deps.onSetDeepSkyEnabled?.(nextOn);
          if (accepted === false) {
            sl[item.key] = prevOn;
          }
          syncViewState({ skyLayers: sl });
        });
        return b;
      })
    );

    // Constellation Art Fade / Opacity Range Slider (0..100%)
    const artFadeRow = document.createElement("div");
    artFadeRow.className = "m-orb-nest-row m-orb-slider-row";
    const initArtPct = Math.round(clamp(toFiniteNumberOrNull(uiState.skyLayers?.constellationArtOpacity) ?? 1, 0, 1) * 100);
    artFadeRow.innerHTML = `
      <span class="m-orb-nest-kicker">Art Fade</span>
      <div class="m-orb-range-wrap">
        <input type="range" class="m-orb-range-slider" min="0" max="100" step="1" value="${initArtPct}" data-m-art-opacity-slider="true" aria-label="Constellation Art opacity" />
        <span class="m-orb-text-pct" data-m-art-opacity-readout="true">${initArtPct}%</span>
      </div>
    `;
    const artSliderEl = artFadeRow.querySelector("[data-m-art-opacity-slider]");
    if (artSliderEl) {
      const handleArtSlide = (e) => {
        e.stopPropagation();
        const raw = toFiniteNumberOrNull(artSliderEl.value);
        if (raw === null) return;
        const alpha01 = clamp(raw / 100, 0, 1);
        uiState.skyLayers.constellationArtOpacity = alpha01;
        uiState.skyLayers.constellationArt = alpha01 > 0.004;
        deps.onSetConstellationArtOpacity?.(alpha01);
        syncViewState({ skyLayers: uiState.skyLayers });
      };
      artSliderEl.addEventListener("pointerdown", stopNestEvt);
      artSliderEl.addEventListener("touchstart", stopNestEvt, { passive: true });
      artSliderEl.addEventListener("click", stopNestEvt);
      artSliderEl.addEventListener("input", handleArtSlide);
      artSliderEl.addEventListener("change", handleArtSlide);
    }
    outerNest.appendChild(artFadeRow);

    outerNest.appendChild(
      buildRow("Layers", ORBITAL_LAYER_ITEMS, (item) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `m-orb-nest-btn m-orb-nest-btn--${item.key}`;
        b.dataset.mOrbLayer = item.key;
        b.setAttribute("aria-pressed", "true");
        b.title = item.title;
        b.innerHTML = `<span class="m-orb-nest-glyph" aria-hidden="true">${item.glyph}</span><span>${escapeHtml(item.label)}</span>`;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const nextOn = item.key === "tonight"
            ? !uiState.showLivePlanets
            : item.key === "birth"
              ? !uiState.showNatalGold
              : (item.key === "wheel" ? !uiState.showWheelOverlay : !uiState.showAspects);
          if (item.key === "tonight") uiState.showLivePlanets = nextOn;
          else if (item.key === "birth") uiState.showNatalGold = nextOn;
          else if (item.key === "wheel") uiState.showWheelOverlay = nextOn;
          else uiState.showAspects = nextOn;
          syncViewState();
          deps.onToggleLayer?.(item.key, nextOn);
        });
        return b;
      })
    );

    // Map Text Size Range Slider (85..165%, persisted in pathfindr_map_text_scale)
    const mapTextRow = document.createElement("div");
    mapTextRow.className = "m-orb-nest-row m-orb-slider-row m-orb-map-text-row";
    const initMapPct = Math.round(clamp(toFiniteNumberOrNull(uiState.mapTextScale) ?? 1.14, 0.85, 1.65) * 100);
    mapTextRow.innerHTML = `
      <span class="m-orb-nest-kicker">Map Text Size</span>
      <div class="m-orb-range-wrap">
        <input type="range" class="m-orb-range-slider" min="85" max="165" step="2" value="${initMapPct}" data-m-map-text-slider="true" aria-label="Map Text Size" />
        <span class="m-orb-text-pct" data-map-text-readout="true">${initMapPct}%</span>
      </div>
    `;
    const mapSliderEl = mapTextRow.querySelector("[data-m-map-text-slider]");
    if (mapSliderEl) {
      const handleMapSlide = (e) => {
        e.stopPropagation();
        const raw = toFiniteNumberOrNull(mapSliderEl.value);
        if (raw === null) return;
        const scale = clamp(raw / 100, 0.85, 1.65);
        uiState.mapTextScale = scale;
        deps.onChangeMapTextScale?.(scale);
        syncViewState({ mapTextScale: scale });
      };
      mapSliderEl.addEventListener("pointerdown", stopNestEvt);
      mapSliderEl.addEventListener("touchstart", stopNestEvt, { passive: true });
      mapSliderEl.addEventListener("click", stopNestEvt);
      mapSliderEl.addEventListener("input", handleMapSlide);
      mapSliderEl.addEventListener("change", handleMapSlide);
    }
    outerNest.appendChild(mapTextRow);

    outerNest.appendChild(
      buildRow("Views", ORBITAL_VIEW_ITEMS, (item) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "m-orb-nest-btn";
        b.dataset.mOrbView = item.id;
        b.setAttribute("aria-pressed", "false");
        b.title = item.title;
        b.textContent = item.label;
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          const targetView = uiState.appView === item.id ? "sky" : item.id;
          uiState.appView = targetView;
          syncViewState({ appView: targetView });
          deps.onSelectView?.(targetView);
          closeOrbitalView();
        });
        return b;
      })
    );

    // Text Size Scrubber inside View Options (cleanly replaces per-sheet Aa buttons!)
    const textRow = document.createElement("div");
    textRow.className = "m-orb-nest-row m-orb-text-row";
    textRow.innerHTML = `
      <span class="m-orb-nest-kicker">Text</span>
      <div class="m-orb-text-controls">
        <button type="button" class="m-orb-text-step" data-m-orb-text-step="-1" aria-label="Smaller text">A&minus;</button>
        <div class="m-orb-text-ruler" role="slider" tabindex="0" aria-label="Text size" aria-valuemin="85" aria-valuemax="150" aria-valuenow="100">
          <span class="m-orb-text-track" aria-hidden="true"></span>
          <span class="m-orb-text-thumb" aria-hidden="true"></span>
        </div>
        <button type="button" class="m-orb-text-step" data-m-orb-text-step="1" aria-label="Larger text">A+</button>
        <span class="m-orb-text-pct">100%</span>
      </div>
    `;
    const orbTextRuler = textRow.querySelector(".m-orb-text-ruler");
    const orbTextThumb = textRow.querySelector(".m-orb-text-thumb");
    const orbTextReadout = textRow.querySelector(".m-orb-text-pct");
    const orbTextDec = textRow.querySelector("[data-m-orb-text-step='-1']");
    const orbTextInc = textRow.querySelector("[data-m-orb-text-step='1']");
    els.orbTextRuler = orbTextRuler;
    els.orbTextThumb = orbTextThumb;
    els.orbTextReadout = orbTextReadout;
    els.orbTextDec = orbTextDec;
    els.orbTextInc = orbTextInc;

    orbTextDec?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleStepTextScale(-1);
    });
    orbTextInc?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleStepTextScale(1);
    });
    if (orbTextRuler) {
      let orbScrubbing = false;
      let orbPointerId = null;
      const applyFromClientX = (clientX) => {
        const rect = orbTextRuler.getBoundingClientRect();
        if (!rect || rect.width < 12) return;
        const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
        const raw = TEXT_SCALE_MIN + frac * (TEXT_SCALE_MAX - TEXT_SCALE_MIN);
        applyDirectTextScale(raw, { snapPresets: true });
      };
      orbTextRuler.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        orbScrubbing = true;
        orbPointerId = e.pointerId;
        orbTextRuler.classList.add("is-scrubbing");
        try { orbTextRuler.setPointerCapture(e.pointerId); } catch {}
        applyFromClientX(e.clientX);
      });
      orbTextRuler.addEventListener("pointermove", (e) => {
        if (!orbScrubbing || e.pointerId !== orbPointerId) return;
        e.stopPropagation();
        applyFromClientX(e.clientX);
      });
      const endOrbScrub = (e) => {
        if (!orbScrubbing || (e.pointerId != null && e.pointerId !== orbPointerId)) return;
        orbScrubbing = false;
        orbPointerId = null;
        orbTextRuler.classList.remove("is-scrubbing");
        try { orbTextRuler.releasePointerCapture(e.pointerId); } catch {}
      };
      orbTextRuler.addEventListener("pointerup", endOrbScrub);
      orbTextRuler.addEventListener("pointercancel", endOrbScrub);
    }
    outerNest.appendChild(textRow);

    // Prominent Physical Print & Merch Store Link (accessible for BOTH guests and signed-in users; Apple 3.1.3(e) compliant)
    const storeRow = document.createElement("button");
    storeRow.type = "button";
    storeRow.className = "m-orb-store-link";
    storeRow.dataset.mOrbAction = "open-print-store";
    storeRow.innerHTML = `
      <span class="m-orb-store-lead">
        <span class="m-orb-store-title">Print &amp; Merch Store &rarr;</span>
        <span class="m-orb-store-sub">Wall art, heavyweight tees &amp; tarot cards</span>
      </span>
    `;
    storeRow.addEventListener("click", (e) => {
      e.stopPropagation();
      closeOrbitalView();
      deps.onOpenPrintStore?.();
    });
    outerNest.appendChild(storeRow);

    stage.appendChild(outerNest);
    containerEl.appendChild(stage);
    containerEl.appendChild(hubBtn);

    els.viewOrbHub = hubBtn;
    els.viewOrbStage = stage;

    containerEl.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });

    hubBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (uiState.viewOrbOpen) closeOrbitalView();
      else openOrbitalView();
    });

    addTrackedListener(document, "pointerdown", (e) => {
      if (uiState.viewOrbOpen && els.viewOrbRoot && !els.viewOrbRoot.contains(e.target)) {
        closeOrbitalView();
      }
    });

    addTrackedListener(document, "keydown", (e) => {
      if (e.key === "Escape") closeAllPopovers();
    });

    if (typeof window !== "undefined") {
      addTrackedListener(window, "resize", () => {
        if (uiState.viewOrbOpen) updateOrbitalLayout();
      });
    }

    updateOrbitalLayout();
    syncViewState();

    return {
      openOrbitalView,
      closeOrbitalView,
      syncViewState,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. TOP CHALKBOARD READOUT (`#mobile-chalk-top-readout`)
  //    ALWAYS stays calm, fixed-height, and uncluttered (TONIGHT'S SKY · time ·
  //    🌕 Waxing Gibbous 86% Taurus). Focus & Compass readouts live cleanly below
  //    the horizontal timeline scrubber in `#mobile-focus-whisper`!
  // ---------------------------------------------------------------------------

  function renderFocusWhisper() {
    const el = els.focusWhisper;
    if (!el) return;

    // Priority 1: Compass Active State cleanly below the horizontal timeline
    if (uiState.compassActive) {
      const { ptA, ptB, measurement } = uiState.compassState;
      el.hidden = false;
      el.dataset.state = "compass";

      let html = "";
      if (ptA && ptB && measurement) {
        const nameA = escapeHtml(ptA.label || ptA.name || "Point A");
        const nameB = escapeHtml(ptB.label || ptB.name || "Point B");
        const sepDeg = toFiniteNumberOrNull(measurement.sepDeg);
        let summaryText = "";

        // Strict Law 3: Aspect badge ONLY when mode === "astrological_aspect"
        if (measurement.mode === "astrological_aspect") {
          const eclDelta = toFiniteNumberOrNull(measurement.eclDelta);
          if (measurement.aspectMatch) {
            const m = measurement.aspectMatch;
            const orb = toFiniteNumberOrNull(m.orb);
            summaryText = `${m.symbol} ${m.angle}\u00B0 ${m.name}${orb !== null ? ` (${orb.toFixed(1)}\u00B0)` : ""}`;
          } else if (eclDelta !== null) {
            summaryText = `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0`;
          } else if (sepDeg !== null) {
            summaryText = `${sepDeg.toFixed(1)}\u00B0 Sky Arc`;
          }
        } else if (sepDeg !== null) {
          summaryText = `${sepDeg.toFixed(1)}\u00B0 Sky Arc`;
        } else {
          summaryText = "Sky Arc";
        }

        html = `
          <div class="m-focus-whisper-line m-focus-whisper-line--compass">
            <span class="m-focus-whisper-primary"><strong>${nameA}</strong> &harr; <strong>${nameB}</strong> &middot; <span class="m-chalk-accent">${escapeHtml(summaryText)}</span></span>
            <button type="button" class="m-focus-whisper-clear" data-m-whisper-action="exit-compass" title="Exit compass">&times; Exit</button>
          </div>
        `;
      } else if (ptA || ptB) {
        const isSlotB = !ptA && Boolean(ptB);
        const singlePt = isSlotB ? ptB : ptA;
        const singleName = escapeHtml(singlePt.label || singlePt.name || (isSlotB ? "Point B" : "Point A"));
        html = `
          <div class="m-focus-whisper-line m-focus-whisper-line--compass">
            <span class="m-focus-whisper-primary">${isSlotB ? "B" : "A"}: <strong>${singleName}</strong> &middot; Tap Point ${isSlotB ? "A" : "B"}</span>
            <button type="button" class="m-focus-whisper-clear" data-m-whisper-action="exit-compass" title="Exit compass">&times; Exit</button>
          </div>
        `;
      } else {
        html = `
          <div class="m-focus-whisper-line m-focus-whisper-line--compass">
            <span class="m-focus-whisper-primary">Compass &middot; Pick any two targets in the sky.</span>
            <button type="button" class="m-focus-whisper-clear" data-m-whisper-action="exit-compass" title="Exit compass">&times; Exit</button>
          </div>
        `;
      }

      if (el.dataset.lastWhisperHtml !== html) {
        el.dataset.lastWhisperHtml = html;
        el.innerHTML = html;
        el.querySelector("[data-m-whisper-action='exit-compass']")?.addEventListener("click", () => {
          if (typeof deps.onToggleCompass === "function") deps.onToggleCompass(false);
          else setCompassActive(false);
        });
      }
      if (typeof document !== "undefined") {
        document.body.classList.add("has-mobile-focus-whisper");
      }
      return;
    }

    // Priority 2: Focused Entity / Aspect State cleanly beneath the timeline (NO confusing "Daily Reading" CTA)
    const focus = uiState.focusContext;
    if (focus && (focus.title || focus.name)) {
      el.hidden = false;
      el.dataset.state = "focus";
      const domain = String(focus.domain || "").toLowerCase();
      const rawTitle = String(focus.title || focus.name || "").trim();
      const subtitle = String(focus.subtitle || focus.signLabel || "").trim();
      const isNatal = domain === "natal" || focus.isNatal === true;
      const isConstellation = domain === "constellation" || domain === "astronomy" || focus.kind === "constellation";
      const isStar = domain === "star" || domain === "fixed_star" || focus.kind === "star" || focus.kind === "fixed_star";

      const involvesMoon = focus.isMoon === true || isMoonLikeName(rawTitle) || isMoonLikeName(focus.name);
      const moonSource = focus.moon || (involvesMoon ? uiState.skyContext.moon : null);
      let moonHtml = "";
      if (involvesMoon) {
        const lunar = formatLunarPhaseGlyph(moonSource);
        const phaseTxt = !isNatal && lunar.illumPct !== null
          ? `${escapeHtml(lunar.label)} ${lunar.illumPct}%`
          : "";
        moonHtml = `<span class="m-chalk-moon" aria-hidden="true">${lunar.svg}</span>${phaseTxt ? `<span class="m-chalk-phase">${phaseTxt}</span><span class="m-chalk-dot" aria-hidden="true">&middot;</span>` : ""}`;
      }

      const normSub = subtitle.toLowerCase();
      const isRedundantSub = !subtitle ||
        rawTitle.toLowerCase().includes(normSub) ||
        normSub.includes("astronomy") ||
        normSub.includes("tonight's live sky") ||
        normSub.includes("tonight\u2019s live sky") ||
        normSub.includes("today's live sky") ||
        normSub.includes("today\u2019s live sky") ||
        normSub.includes("birth chart") ||
        normSub.includes("iau constellation");
      const subSuffix = !isRedundantSub
        ? ` <span class="m-chalk-dot" aria-hidden="true">&middot;</span> <span class="m-chalk-meta">${escapeHtml(subtitle)}</span>`
        : "";
      const belowTxt = String(focus.belowHorizonText || "").trim();
      const belowSuffix = belowTxt
        ? ` <span class="m-chalk-dot" aria-hidden="true">&middot;</span> <span class="m-chalk-accent">${escapeHtml(belowTxt)}</span>`
        : "";

      const html = `
        <div class="m-focus-whisper-line m-focus-whisper-line--focus">
          <span class="m-focus-whisper-primary">
            ${moonHtml}
            <strong class="m-chalk-focus-title">${escapeHtml(rawTitle)}</strong>${subSuffix}${belowSuffix}
          </span>
          <button type="button" class="m-focus-whisper-clear" data-m-whisper-action="clear-focus" title="Clear selection">&times; Clear</button>
        </div>
      `;

      if (el.dataset.lastWhisperHtml !== html) {
        el.dataset.lastWhisperHtml = html;
        el.innerHTML = html;
        el.querySelector("[data-m-whisper-action='clear-focus']")?.addEventListener("click", (e) => {
          e.stopPropagation();
          uiState.focusContext = null;
          renderFocusWhisper();
          deps.onClearFocus?.();
        });
      }
      if (typeof document !== "undefined") {
        document.body.classList.add("has-mobile-focus-whisper");
      }
      return;
    }

    el.hidden = true;
    el.dataset.state = "idle";
    el.dataset.lastWhisperHtml = "";
    if (el.innerHTML !== "") el.innerHTML = "";
    if (typeof document !== "undefined") {
      document.body.classList.remove("has-mobile-focus-whisper");
    }
  }

  function renderTopChalkboardReadout() {
    renderFocusWhisper();
    const el = els.topReadout;
    if (!el) return;

    // Top chalkboard readout ALWAYS stays fixed, clean, and consistent:
    // TONIGHT'S SKY · time · 🌕 Waxing Gibbous 86% Taurus (tappable to locate Moon).
    el.dataset.state = "context";
    const ctx = uiState.skyContext;
    const isBirth = ctx.mode === "birth";
    const isSampleBirth = Boolean(ctx.isSampleBirth);
    const modeLabel = isBirth ? (isSampleBirth ? "SAMPLE BIRTH SKY" : "YOUR BIRTH CHART") : "TODAY\u2019S SKY";

    const busState = stateBus?.getState?.() || null;
    const busProf = busState?.activeProfile || null;
    const rawBirthLabel = isSampleBirth
      ? "Enter Your Birth Details"
      : String(ctx.birthLabel || ctx.locationLabel || "Edit Birth Details").trim();
    const isNoonChart = Boolean(
      isBirth && (
        ctx.timeUnknown === true ||
        busProf?.timeUnknown === true ||
        busState?.surfaces?.sidePanel?.timeUnknown === true ||
        /\bnoon(?:\s+chart)?\b/i.test(rawBirthLabel)
      )
    );

    const extractShortTime = (rawLabel) => {
      const s = String(rawLabel || "").trim();
      if (!s) return "";
      const timeMatch = s.match(/(\d{1,2}:\d{2}(?:\s*(?:AM|PM))?)/i);
      if (timeMatch) return timeMatch[1].trim();
      const parts = s.split(/\s*[\u00B7|]\s*/).filter(Boolean);
      return parts.length > 1 ? parts[parts.length - 1] : s;
    };

    const sanitizeNoonBirthDetail = (raw) => {
      // Strip redundant "Noon" / "Noon Chart" or accidental "12:00" tokens from the detail pill
      // because the header renders an explicit "Noon Chart" badge right next to YOUR BIRTH CHART!
      return String(raw || "")
        .split(/\s*\u00B7\s*/)
        .map((part) => part.replace(/\b12:00(?:\s*(?:AM|PM|[A-Z]{2,5}))?\b/gi, "").replace(/\bnoon(?:\s+chart)?\b/gi, "").trim())
        .filter(Boolean)
        .join(" \u00B7 ");
    };

    const primaryDetail = isBirth
      ? (isNoonChart ? (sanitizeNoonBirthDetail(rawBirthLabel) || "Noon Chart") : rawBirthLabel)
      : (extractShortTime(ctx.dateTimeLabel) || ctx.dateTimeLabel || "Live Sky");

    let moonChip = "";
    if (ctx.moon || ctx.moonSign) {
      const lunar = formatLunarPhaseGlyph(ctx.moon);
      const phaseName = lunar.label && lunar.label !== "Moon" ? lunar.label : "";
      const pctText = lunar.illumPct !== null ? `${lunar.illumPct}%` : "";
      const signText = ctx.moonSign ? String(ctx.moonSign).trim() : "";
      const detail = [phaseName, pctText, signText].filter(Boolean).join(" ");
      moonChip = `
        <button type="button" class="m-chalk-moon-inline m-chalk-moon-btn" data-m-top-action="locate-moon" title="Locate the Moon (${escapeHtml(`${lunar.label}${pctText ? ` ${pctText}` : ""}`)})" aria-label="Locate the Moon on the sky">
          ${lunar.svg}
          ${detail ? `<span>${escapeHtml(detail)}</span>` : ""}
        </button>
      `;
    }

    const actionKey = isBirth ? "birth-edit" : "timeline";
    const actionTitle = isBirth
      ? "Edit birth details or switch saved charts"
      : "Open sky timeline spans";
    const birthCue = isBirth ? `<span class="m-chalk-edit-cue" aria-hidden="true"> \u270E</span>` : "";
    const detailBtnHtml = primaryDetail
      ? `<button type="button" class="m-chalk-loc-btn ${isBirth ? "is-birth-detail" : "is-tonight-detail"}" data-m-top-action="${actionKey}" title="${actionTitle}"><span class="m-chalk-loc-text">${escapeHtml(primaryDetail)}</span>${birthCue}</button>`
      : "";

    let ctxHtml = "";
    if (!isBirth) {
      if (edgeTimelineMounted && els.edgeTimelineRail) {
        // Condensed single Location · Date · Time · Lunar Phase strip lives cleanly in #mobile-edge-timeline
        // (eliminates redundant duplicate clock time & duplicate top bar in Today's Sky mode!).
        el.hidden = true;
        if (typeof document !== "undefined") {
          document.body?.classList?.add("is-mobile-top-condensed");
        }
        return;
      }
      el.hidden = false;
      if (typeof document !== "undefined") {
        document.body?.classList?.remove("is-mobile-top-condensed");
      }
      const inlineParts = [
        `<span class="m-chalk-mode-btn m-chalk-mode-label is-tonight">${escapeHtml(modeLabel)}</span>`,
        moonChip,
      ].filter(Boolean);
      ctxHtml = `
        <div class="m-chalk-line m-chalk-line--context m-chalk-line--tonight-inline">
          ${inlineParts.join(`<span class="m-chalk-dot" aria-hidden="true">&middot;</span>`)}
        </div>
      `;
    } else {
      el.hidden = false;
      if (typeof document !== "undefined") {
        document.body?.classList?.remove("is-mobile-top-condensed");
      }
      const noonBadgeHtml = isNoonChart
        ? `<span class="m-chalk-dot" aria-hidden="true">&middot;</span><span class="m-chalk-noon-badge" title="Birth time unknown \u2014 Noon Chart (no Rising Sign or Houses)">Noon Chart</span>`
        : "";
      const saveBirthHtml = !isSampleBirth && ctx.isUnsavedBirth
        ? `<span class="m-chalk-dot" aria-hidden="true">&middot;</span><button type="button" class="m-chalk-save-btn" data-m-top-action="save-birth" title="Sign in free to save your Birth Sky">Save</button>`
        : "";
      const metaParts = [detailBtnHtml, moonChip].filter(Boolean);
      ctxHtml = `
        <div class="m-chalk-line m-chalk-line--context">
          <div class="m-chalk-kicker-row">
            <span class="m-chalk-mode-btn m-chalk-mode-label is-birth">${escapeHtml(modeLabel)}</span>${noonBadgeHtml}${saveBirthHtml}
          </div>
          ${metaParts.length > 0 ? `<div class="m-chalk-meta-row">${metaParts.join(`<span class="m-chalk-dot" aria-hidden="true">&middot;</span>`)}</div>` : ""}
        </div>
      `;
    }
    if (el.dataset.lastTopHtml === ctxHtml) return;
    el.dataset.lastTopHtml = ctxHtml;
    el.innerHTML = ctxHtml;

    el.querySelector("[data-m-top-action='timeline']")?.addEventListener("click", () => {
      if (typeof deps.onOpenTimeline === "function") {
        deps.onOpenTimeline();
      } else {
        openEdgeTimeline();
      }
    });
    el.querySelector("[data-m-top-action='birth-edit']")?.addEventListener("click", () => {
      if (typeof deps.onOpenBirthEditor === "function") {
        deps.onOpenBirthEditor();
      }
    });
    el.querySelector("[data-m-top-action='save-birth']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof deps.onSaveBirthChart === "function") {
        deps.onSaveBirthChart();
      }
    });
    el.querySelector("[data-m-top-action='locate-moon']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof deps.onLocateMoon === "function") {
        deps.onLocateMoon();
      }
    });
  }

  function mountFocusWhisper(el) {
    if (!el) return null;
    els.focusWhisper = el;
    el.classList.add("mobile-focus-whisper");
    renderFocusWhisper();
    return { render: renderFocusWhisper };
  }

  function mountTopChalkboardReadout(el) {
    if (!el) return null;
    els.topReadout = el;
    el.classList.add("mobile-chalk-top-readout");
    renderTopChalkboardReadout();
    return {
      syncSkyContext,
      syncFocusContext,
      render: renderTopChalkboardReadout,
    };
  }

  // ---------------------------------------------------------------------------
  // 2B. ALWAYS-VISIBLE CHALKBOARD VIEW STAGES & PLANETARY LAYER KEY BAR
  //     (`#mobile-chalk-stage-bar`: Figures · Veiled · Stars + Overhead · Natal · Arcs)
  // ---------------------------------------------------------------------------

  function buildStageLayerKeySvg(key) {
    if (key === "tonight") {
      // Cool cyan concentric collar matching live overhead planets on the sky map
      return `<svg class="m-stage-key-svg m-stage-key-svg--live" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.35" /><circle cx="8" cy="8" r="2.2" fill="currentColor" /></svg>`;
    }
    if (key === "birth") {
      // Warm amber-gold engraved medallion/diamond matching natal placements on the sky map
      return `<svg class="m-stage-key-svg m-stage-key-svg--natal" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.82" /><path d="M8 3.2 L12.2 8 L8 12.8 L3.8 8 Z" fill="currentColor" /></svg>`;
    }
    if (key === "wheel") {
      return svgUiGlyph("wheel", { size: 13, className: "m-stage-key-svg m-stage-key-svg--wheel" });
    }
    // Aspect arcs sightline key
    return `<svg class="m-stage-key-svg m-stage-key-svg--arcs" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2.5 11.5 Q8 3.2 13.5 11.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.2 1.8" stroke-linecap="round" /><circle cx="2.5" cy="11.5" r="1.4" fill="currentColor" /><circle cx="13.5" cy="11.5" r="1.4" fill="currentColor" /></svg>`;
  }

  function mountStageBar(containerEl) {
    if (!containerEl || typeof document === "undefined") return null;
    els.stageBar = containerEl;
    containerEl.classList.add("mobile-chalk-stage-bar");
    containerEl.setAttribute("role", "toolbar");
    containerEl.setAttribute("aria-label", "Sky view stages and planetary layers");
    containerEl.innerHTML = "";

    const veilRow = document.createElement("div");
    veilRow.className = "m-stage-row m-stage-row--veils";
    veilRow.setAttribute("role", "group");
    veilRow.setAttribute("aria-label", "Constellation visibility");

    for (const item of ORBITAL_VEIL_ITEMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m-stage-btn m-stage-btn--veil";
      btn.dataset.mStageVeil = item.canonical;
      btn.setAttribute("aria-pressed", normalizeVeilId(item.canonical) === uiState.skyVeil ? "true" : "false");
      btn.title = item.title;
      btn.innerHTML = `<span class="m-stage-icon" aria-hidden="true">${svgSkyVeilGlyph(item.canonical, { size: 13, className: "m-stage-glyph-svg" })}</span><span class="m-stage-label">${escapeHtml(item.label)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const prevVeil = uiState.skyVeil;
        const accepted = typeof deps.onSelectVeil === "function"
          ? deps.onSelectVeil(item.canonical)
          : true;
        if (accepted === false) {
          const activeVeil = normalizeVeilId(stateBus?.getState?.()?.veil || prevVeil);
          uiState.skyVeil = activeVeil;
          syncViewState({ skyVeil: activeVeil });
        } else {
          uiState.skyVeil = normalizeVeilId(item.canonical);
          syncViewState({ skyVeil: item.canonical });
        }
      });
      veilRow.appendChild(btn);
    }

    const layerRow = document.createElement("div");
    layerRow.className = "m-stage-row m-stage-row--layers";
    layerRow.setAttribute("role", "group");
    layerRow.setAttribute("aria-label", "Planetary layer toggles");

    const stageLayers = [
      { key: "tonight", label: "Planets", title: "Toggle Current Planets Overhead (cyan collar rings)" },
      { key: "birth", label: "Natal", title: "Toggle Natal Birth Planets (warm gold medallions)" },
      { key: "wheel", label: "Wheel", title: "Switch to dedicated engraved Natal Wheel view" },
    ];
    for (const layer of stageLayers) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `m-stage-btn m-stage-btn--layer m-stage-btn--${layer.key}`;
      btn.dataset.mStageLayer = layer.key;
      const isOn = layer.key === "tonight"
        ? uiState.showLivePlanets
        : layer.key === "birth"
          ? uiState.showNatalGold
          : (layer.key === "wheel" ? uiState.appView === "wheel" : uiState.showAspects);
      btn.classList.toggle("is-active", isOn);
      btn.setAttribute("aria-pressed", isOn ? "true" : "false");
      btn.title = layer.title;
      btn.innerHTML = `<span class="m-stage-key-dot" aria-hidden="true">${buildStageLayerKeySvg(layer.key)}</span><span class="m-stage-label">${escapeHtml(layer.label)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextOn = layer.key === "tonight"
          ? !uiState.showLivePlanets
          : layer.key === "birth"
            ? !uiState.showNatalGold
            : (layer.key === "wheel" ? uiState.appView !== "wheel" : !uiState.showAspects);
        if (layer.key === "tonight") uiState.showLivePlanets = nextOn;
        else if (layer.key === "birth") uiState.showNatalGold = nextOn;
        else if (layer.key === "wheel") uiState.appView = nextOn ? "wheel" : "sky";
        else uiState.showAspects = nextOn;
        syncViewState();
        deps.onToggleLayer?.(layer.key, nextOn);
      });
      layerRow.appendChild(btn);
    }

    containerEl.appendChild(veilRow);
    containerEl.appendChild(layerRow);
    syncViewState();

    return { syncViewState };
  }

  function syncSkyContext(ctx = {}) {
    if (typeof ctx.mode === "string") uiState.skyContext.mode = ctx.mode;
    if (typeof ctx.locationLabel === "string") uiState.skyContext.locationLabel = ctx.locationLabel;
    if (typeof ctx.dateTimeLabel === "string") uiState.skyContext.dateTimeLabel = ctx.dateTimeLabel;
    if (typeof ctx.birthLabel === "string") uiState.skyContext.birthLabel = ctx.birthLabel;
    if (typeof ctx.isSampleBirth === "boolean") uiState.skyContext.isSampleBirth = ctx.isSampleBirth;
    if (typeof ctx.isUnsavedBirth === "boolean") uiState.skyContext.isUnsavedBirth = ctx.isUnsavedBirth;
    if (typeof ctx.timeUnknown === "boolean") uiState.skyContext.timeUnknown = ctx.timeUnknown;
    if (ctx.moon !== undefined) uiState.skyContext.moon = ctx.moon;
    if (typeof ctx.moonSign === "string") uiState.skyContext.moonSign = ctx.moonSign;
    renderTopChalkboardReadout();
    renderEdgeTimelineSync();
  }

  function syncFocusContext(focus = null, { merge = false } = {}) {
    const prevKey = uiState.focusContext ? `${uiState.focusContext.domain || ""}:${uiState.focusContext.title || uiState.focusContext.name || ""}` : "";
    if (!focus) {
      uiState.focusContext = null;
    } else if (merge && uiState.focusContext) {
      uiState.focusContext = { ...uiState.focusContext, ...focus };
    } else {
      uiState.focusContext = { ...focus };
    }
    const nextKey = uiState.focusContext ? `${uiState.focusContext.domain || ""}:${uiState.focusContext.title || uiState.focusContext.name || ""}` : "";
    renderFocusWhisper();
    if (prevKey !== nextKey && els.focusWhisper && !els.focusWhisper.hidden) {
      triggerChalkboardTwinkle(els.focusWhisper);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. COMPACT BOTTOM-CHALKBOARD COMPASS STAGE (`#mobile-compass-stage`)
  // ---------------------------------------------------------------------------

  function renderCompassStageDom() {
    const el = els.compassStage;
    if (!el) return;

    if (!uiState.compassActive) {
      el.hidden = true;
      el.classList.remove("is-open");
      el.dataset.lastStageSig = "";
      if (el.innerHTML !== "") el.innerHTML = "";
      return;
    }

    el.hidden = false;
    el.classList.add("is-open");

    const { ptA, ptB, measurement, anchorEval, traversed, slotLabel: storedSlot, bearingDeg: storedBearing } = uiState.compassState;
    const labelA = ptA ? String(ptA.label || ptA.name || "Point A").trim() : null;
    const labelB = ptB ? String(ptB.label || ptB.name || "Point B").trim() : null;
    const symA = ptA?.symbol ? `${ptA.symbol} ` : "";
    const symB = ptB?.symbol ? `${ptB.symbol} ` : "";
    const singleSlot = storedSlot === "B" || (!ptA && Boolean(ptB)) ? "B" : "A";
    const singleLabel = singleSlot === "B" ? labelB : labelA;
    const singleSym = singleSlot === "B" ? symB : symA;
    const effBearingDeg = toFiniteNumberOrNull(
      uiState.apertureState?.compassBearingDeg
        ?? uiState.apertureState?.bearingDeg
        ?? storedBearing
    ) ?? 0;

    const activeData = measurement || anchorEval || null;
    const sepDeg = toFiniteNumberOrNull(measurement?.sepDeg);

    // Build Law-3-strict headline badge
    let domainTag = "ASTRONOMY";
    let primaryMetric = "";
    let secondaryMetric = "";

    if (measurement) {
      if (measurement.mode === "astrological_aspect") {
        domainTag = "ECLIPTIC ASPECT";
        const eclDelta = toFiniteNumberOrNull(measurement.eclDelta);
        const match = measurement.aspectMatch;
        const nearest = measurement.nearestAspect;
        const nearGap = toFiniteNumberOrNull(measurement.nearestGap);

        if (match) {
          const orb = toFiniteNumberOrNull(match.orb);
          primaryMetric = `${match.symbol} ${match.angle}\u00B0 ${match.name}${orb !== null ? ` \u00B7 ${orb.toFixed(1)}\u00B0 orb` : ""}`;
          secondaryMetric = [
            sepDeg !== null ? `${sepDeg.toFixed(1)}\u00B0 Sky Arc` : null,
            eclDelta !== null ? `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0` : null,
            match.tone || null,
          ].filter(Boolean).join(" \u00B7 ");
        } else {
          primaryMetric = eclDelta !== null
            ? `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0 \u00B7 Outside Orb`
            : (sepDeg !== null ? `${sepDeg.toFixed(1)}\u00B0 Sky Arc` : "Planetary Separation");
          secondaryMetric = [
            sepDeg !== null ? `${sepDeg.toFixed(1)}\u00B0 Sky Arc` : null,
            nearest && nearGap !== null ? `Nearest: ${nearest.angle}\u00B0 ${nearest.name} (${nearGap.toFixed(1)}\u00B0 away)` : null,
          ].filter(Boolean).join(" \u00B7 ");
        }
      } else {
        // STRICT LAW 3: Constellations, fixed stars, generic sky points — NEVER aspects or Δλ aspect copy!
        domainTag = measurement.mode === "body_to_constellation" ? "HOST CONSTELLATION" : "FIXED SKY ARC";
        primaryMetric = sepDeg !== null ? `${sepDeg.toFixed(1)}\u00B0 Fixed Sky Arc` : "Astronomical Sightline";
        const conTarget = measurement.astroA?.isConstellation
          ? measurement.astroA
          : (measurement.astroB?.isConstellation ? measurement.astroB : null);
        const conA = measurement.astroA?.constellationName || null;
        const conB = measurement.astroB?.constellationName || null;
        const hostName = measurement.mode === "body_to_constellation"
          ? (conTarget?.constellationName || conA || conB || measurement.constellationName || null)
          : (conA && conB && conA !== conB ? `${conA} \u2194 ${conB}` : (conA || conB || measurement.constellationName || null));
        secondaryMetric = hostName
          ? (measurement.mode === "body_to_constellation"
              ? `Host Constellation: ${hostName}`
              : (conA && conB && conA !== conB ? `IAU Fields: ${hostName}` : `Host Constellation: ${hostName}`))
          : "Exact J2000 great-circle angular separation";
      }
    } else if (anchorEval && singleLabel) {
      domainTag = singleSlot === "B" ? "POINT B LOCKED" : "POINT A LOCKED";
      primaryMetric = `${singleSym}${singleLabel}`;
      secondaryMetric = singleSlot === "B"
        ? "Tap Point A in the sky to complete sightline"
        : "Tap Point B in the sky to complete sightline";
    } else {
      domainTag = "COMPASS";
      primaryMetric = "Pick any two targets in the sky.";
      secondaryMetric = "Measure true sky arcs between stars & constellations, or ecliptic aspects between planets";
    }

    const pairLine = labelA && labelB
      ? `<div class="m-compass-pair"><strong>${escapeHtml(`${symA}${labelA}`)}</strong> <span class="m-compass-arrow" aria-hidden="true">&harr;</span> <strong>${escapeHtml(`${symB}${labelB}`)}</strong></div>`
      : "";

    const svgHtml = activeData
      ? `<div class="m-compass-svg-wrap">${renderCompassCrossSectionSvg(activeData, {
          labelA: measurement ? (labelA || "Point A") : (singleSlot === "A" ? (singleLabel || "Point A") : null),
          labelB: measurement ? (labelB || "Point B") : (singleSlot === "B" ? (singleLabel || "Point B") : null),
          singleAnchor: Boolean(!measurement && anchorEval),
          slotLabel: singleSlot,
          bearingDeg: effBearingDeg,
        })}</div>`
      : "";

    // Build collapsible astronomical details for astronomy enthusiasts
    const nerdRows = [];
    if (measurement) {
      if (measurement.astroA) {
        const radA = toFiniteNumberOrNull(ptA?.angularRadiusDeg ?? measurement.astroA?.angularRadiusDeg);
        nerdRows.push(`
          <div class="m-compass-nerd-row">
            <span class="m-compass-nerd-k">A &middot; ${escapeHtml(labelA || "Point A")}</span>
            <span class="m-compass-nerd-v">${escapeHtml(formatHorizonDetailLine(measurement.astroA))}${radA !== null ? ` &middot; Span ${radA.toFixed(1)}&deg;` : ""}</span>
          </div>
        `);
      }
      if (measurement.astroB) {
        const radB = toFiniteNumberOrNull(ptB?.angularRadiusDeg ?? measurement.astroB?.angularRadiusDeg);
        nerdRows.push(`
          <div class="m-compass-nerd-row">
            <span class="m-compass-nerd-k">B &middot; ${escapeHtml(labelB || "Point B")}</span>
            <span class="m-compass-nerd-v">${escapeHtml(formatHorizonDetailLine(measurement.astroB))}${radB !== null ? ` &middot; Span ${radB.toFixed(1)}&deg;` : ""}</span>
          </div>
        `);
      }
      const loreCopy = measurement.meaningText || measurement.anglesText || "";
      if (loreCopy) {
        nerdRows.push(`<p class="m-compass-nerd-lore">${escapeHtml(loreCopy)}</p>`);
      }
    } else if (anchorEval?.astroA) {
      nerdRows.push(`
        <div class="m-compass-nerd-row">
          <span class="m-compass-nerd-k">${singleSlot} &middot; ${escapeHtml(singleLabel || (singleSlot === "B" ? "Point B" : "Point A"))}</span>
          <span class="m-compass-nerd-v">${escapeHtml(formatHorizonDetailLine(anchorEval.astroA))}</span>
        </div>
      `);
      if (anchorEval.meaningText) {
        nerdRows.push(`<p class="m-compass-nerd-lore">${escapeHtml(anchorEval.meaningText)}</p>`);
      }
    }

    const nerdBlock = nerdRows.length > 0
      ? `
        <details class="m-compass-nerd-details">
          <summary>Astronomical Details</summary>
          <div class="m-compass-nerd-body">${nerdRows.join("")}</div>
        </details>
      `
      : "";

    const stageHtml = `
      <button type="button" class="m-compass-handle" aria-label="Drag to resize or dismiss compass"><span class="m-compass-handle-bar" aria-hidden="true"></span></button>
      <div class="m-compass-head">
        <span class="m-compass-domain" data-domain="${measurement?.mode === "astrological_aspect" ? "astrology" : "astronomy"}">${escapeHtml(domainTag)}</span>
        <div class="m-compass-controls">
          ${measurement ? `<button type="button" class="m-compass-btn" data-m-compass-action="swap">&#x21C4; Swap</button>` : ""}
          ${(ptA || ptB) ? `<button type="button" class="m-compass-btn" data-m-compass-action="clear">Clear</button>` : ""}
          <button type="button" class="m-compass-btn m-compass-btn--done" data-m-compass-action="done">Done</button>
        </div>
      </div>
      <div class="m-compass-summary">
        ${pairLine}
        <div class="m-compass-readout">
          <strong class="m-compass-primary">${escapeHtml(primaryMetric)}</strong>
          ${secondaryMetric ? `<span class="m-compass-secondary">${escapeHtml(secondaryMetric)}</span>` : ""}
        </div>
      </div>
      ${svgHtml}
      ${(Array.isArray(traversed) && traversed.length > 0) || nerdBlock ? `<div class="m-compass-scroll-cue" aria-hidden="true">&#x2193; Scroll for constellations &amp; details</div>` : ""}
      <div class="m-compass-traversed" ${Array.isArray(traversed) && traversed.length > 0 ? "" : "hidden"}>
        <span class="m-compass-traversed-label">Traversed IAU Constellations</span>
        <div class="m-compass-traversed-list"></div>
      </div>
      ${nerdBlock}
    `;
    const traversedSig = Array.isArray(traversed) ? traversed.map((c) => c.iauCode || c.name || "").join(",") : "";
    const stageSig = `${stageHtml}|${traversedSig}`;
    if (el.dataset.lastStageSig === stageSig) return;
    const prevNerdOpen = Boolean(el.querySelector(".m-compass-nerd-details")?.open);
    el.dataset.lastStageSig = stageSig;
    el.innerHTML = stageHtml;
    if (prevNerdOpen) {
      const nextDetails = el.querySelector(".m-compass-nerd-details");
      if (nextDetails) nextDetails.open = true;
    }

    // Wire traversed constellation buttons
    const traversedList = el.querySelector(".m-compass-traversed-list");
    if (traversedList && Array.isArray(traversed) && traversed.length > 0) {
      for (const con of traversed) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "m-compass-con-btn";
        if (Number.isInteger(con.entityIndex)) btn.dataset.conEntity = String(con.entityIndex);
        if (con.iauCode) btn.dataset.iauCode = con.iauCode;
        btn.textContent = con.name || con.iauCode || "IAU";
        btn.addEventListener("click", () => {
          deps.onSelectConstellation?.(con);
        });
        traversedList.appendChild(btn);
      }
    }

    el.querySelector("[data-m-compass-action='swap']")?.addEventListener("click", () => {
      deps.onSwapCompass?.();
    });
    el.querySelector("[data-m-compass-action='clear']")?.addEventListener("click", () => {
      uiState.compassState = { ptA: null, ptB: null, measurement: null, anchorEval: null, traversed: [] };
      renderCompassStageDom();
      renderTopChalkboardReadout();
      deps.onClearCompass?.();
    });
    el.querySelector("[data-m-compass-action='done']")?.addEventListener("click", () => {
      if (typeof deps.onToggleCompass === "function") {
        deps.onToggleCompass(false);
      } else {
        setCompassActive(false);
      }
    });
  }

  function mountCompassStage(el) {
    if (!el) return null;
    els.compassStage = el;
    el.classList.add("mobile-compass-stage");
    renderCompassStageDom();
    return {
      setCompassActive,
      updateCompassMeasurement,
    };
  }

  function renderSheetInlineCompassBar() {
    const bar = els.sheetCompassBar;
    if (!bar) return;
    if (!uiState.compassActive) {
      bar.hidden = true;
      bar.dataset.lastInlineSig = "";
      if (bar.innerHTML !== "") bar.innerHTML = "";
      return;
    }
    bar.hidden = false;
    const { ptA, ptB, measurement } = uiState.compassState;
    const nameA = ptA ? String(ptA.label || ptA.name || "Point A").trim() : null;
    const nameB = ptB ? String(ptB.label || ptB.name || "Point B").trim() : null;

    let statusHtml = "";
    if (ptA && ptB && measurement) {
      const sepDeg = toFiniteNumberOrNull(measurement.sepDeg);
      let metric = "";
      if (measurement.mode === "astrological_aspect") {
        const eclDelta = toFiniteNumberOrNull(measurement.eclDelta);
        if (measurement.aspectMatch) {
          const m = measurement.aspectMatch;
          const orb = toFiniteNumberOrNull(m.orb);
          metric = `${m.symbol} ${m.angle}\u00B0 ${m.name}${orb !== null ? ` (${orb.toFixed(1)}\u00B0)` : ""}`;
        } else if (eclDelta !== null) {
          metric = `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0`;
        } else if (sepDeg !== null) {
          metric = `${sepDeg.toFixed(1)}\u00B0 Arc`;
        }
      } else if (sepDeg !== null) {
        metric = `${sepDeg.toFixed(1)}\u00B0 Fixed Arc`;
      } else {
        metric = "Sightline";
      }
      statusHtml = `<span class="m-scmp-text"><strong>${escapeHtml(nameA)}</strong> &harr; <strong>${escapeHtml(nameB)}</strong> &middot; <span class="m-scmp-metric">${escapeHtml(metric)}</span></span>`;
    } else if (ptA || ptB) {
      const isB = !ptA && Boolean(ptB);
      const single = isB ? nameB : nameA;
      statusHtml = `<span class="m-scmp-text"><span class="m-scmp-badge">${isB ? "B" : "A"}</span> <strong>${escapeHtml(single)}</strong> &middot; Tap ${isB ? "Point A" : "Point B"} in the sky</span>`;
    } else {
      statusHtml = `<span class="m-scmp-text"><span class="m-scmp-kicker">COMPASS</span> Pick any two targets in the sky.</span>`;
    }

    const html = `
      <div class="m-scmp-row">
        ${statusHtml}
        <div class="m-scmp-actions">
          ${measurement ? `<button type="button" class="m-scmp-btn" data-m-scmp="swap" title="Swap A and B">&#x21C4;</button>` : ""}
          ${(ptA || ptB) ? `<button type="button" class="m-scmp-btn" data-m-scmp="clear">Clear</button>` : ""}
          ${measurement ? `<button type="button" class="m-scmp-btn m-scmp-btn--arc" data-m-scmp="arc" title="Open full Compass cross-section">Arc</button>` : ""}
          <button type="button" class="m-scmp-btn m-scmp-btn--exit" data-m-scmp="exit" aria-label="Exit Compass">&times;</button>
        </div>
      </div>
    `;
    if (bar.dataset.lastInlineSig === html) return;
    bar.dataset.lastInlineSig = html;
    bar.innerHTML = html;

    bar.querySelector("[data-m-scmp='swap']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      deps.onSwapCompass?.();
    });
    bar.querySelector("[data-m-scmp='clear']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      uiState.compassState = { ptA: null, ptB: null, measurement: null, anchorEval: null, traversed: [] };
      renderCompassStageDom();
      renderSheetInlineCompassBar();
      renderTopChalkboardReadout();
      deps.onClearCompass?.();
    });
    bar.querySelector("[data-m-scmp='arc']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      deps.onExpandCompassStage?.();
    });
    bar.querySelector("[data-m-scmp='exit']")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof deps.onToggleCompass === "function") deps.onToggleCompass(false);
      else setCompassActive(false);
    });
  }

  function setCompassActive(active) {
    const next = Boolean(active);
    const wasActive = uiState.compassActive;
    uiState.compassActive = next;
    if (!next) {
      uiState.compassState = { ptA: null, ptB: null, measurement: null, anchorEval: null, traversed: [] };
    } else {
      closeAllPopovers();
    }
    if (typeof document !== "undefined") {
      document.body.classList.toggle("is-mobile-compass-open", next);
      const orbBtn = document.getElementById("btn-mobile-compass-orb");
      if (orbBtn) {
        orbBtn.classList.toggle("is-active", next);
        orbBtn.setAttribute("aria-pressed", next ? "true" : "false");
      }
      if (els.sheetCompassBtn) {
        els.sheetCompassBtn.classList.toggle("is-active", next);
        els.sheetCompassBtn.setAttribute("aria-pressed", next ? "true" : "false");
      }
    }
    renderCompassStageDom();
    renderSheetInlineCompassBar();
    renderTopChalkboardReadout();
    refreshSkyKeySearchResults();
    if (next && !wasActive && els.compassStage && !els.compassStage.hidden) {
      triggerChalkboardTwinkle(els.compassStage);
    }
  }

  function updateCompassMeasurement(ptA, ptB, ctx = {}) {
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const mergedCtx = {
      skyMatrix: ctx.skyMatrix ?? snap.skyMatrix ?? null,
      catalogs: ctx.catalogs ?? snap.catalogs ?? (snap.skyMeta ? { meta: snap.skyMeta } : null),
      demoMeasurement: ctx.demoMeasurement ?? null,
      constellationLore: ctx.constellationLore ?? null,
    };
    const skyMeta = ctx.skyMeta ?? snap.skyMeta ?? mergedCtx.catalogs;
    const bearingDeg = toFiniteNumberOrNull(
      ctx.bearingDeg
        ?? ctx.compassBearingDeg
        ?? snap.bearingDeg
        ?? snap.compassBearingDeg
        ?? uiState.apertureState?.compassBearingDeg
        ?? uiState.apertureState?.bearingDeg
    ) ?? 0;

    if (ptA && ptB) {
      const measurement = evaluateCompassMeasurement(ptA, ptB, mergedCtx);
      const vecA = measurement?.astroA?.vec || ptA.vec || null;
      const vecB = measurement?.astroB?.vec || ptB.vec || null;

      // Ensure live Alt/Az & equatorial enrichment if vectors exist and engine didn't populate them
      if (vecA && !measurement.astroA?.equatorial) {
        const eqA = j2000VecToEquatorial(vecA);
        if (eqA && measurement.astroA) measurement.astroA.equatorial = eqA;
      }
      if (vecB && !measurement.astroB?.equatorial) {
        const eqB = j2000VecToEquatorial(vecB);
        if (eqB && measurement.astroB) measurement.astroB.equatorial = eqB;
      }
      if (vecA && mergedCtx.skyMatrix && !measurement.astroA?.horizontal) {
        const hzA = projectJ2000ToLiveAltAz(vecA, mergedCtx.skyMatrix);
        if (hzA && measurement.astroA) measurement.astroA.horizontal = hzA;
      }
      if (vecB && mergedCtx.skyMatrix && !measurement.astroB?.horizontal) {
        const hzB = projectJ2000ToLiveAltAz(vecB, mergedCtx.skyMatrix);
        if (hzB && measurement.astroB) measurement.astroB.horizontal = hzB;
      }

      const traversed = (vecA && vecB && skyMeta)
        ? computeTraversedConstellations(vecA, vecB, skyMeta, 24)
        : [];
      uiState.compassState = {
        ptA,
        ptB,
        measurement,
        anchorEval: null,
        slotLabel: null,
        bearingDeg,
        traversed,
      };
      renderCompassStageDom();
      renderSheetInlineCompassBar();
      renderTopChalkboardReadout();
      refreshSkyKeySearchResults();
      return { measurement, traversed };
    }

    const singlePt = (ptA && !ptB) ? ptA : (!ptA && ptB ? ptB : null);
    if (singlePt) {
      const slotLabel = ptA ? "A" : "B";
      const anchorEval = evaluateCompassAnchor(singlePt, { ...mergedCtx, slotLabel });
      const vecSingle = anchorEval?.astroA?.vec || singlePt.vec || null;
      const host = (vecSingle && skyMeta)
        ? findIauConstellationForJ2000Vec(vecSingle, normalizeSkyCatalogs(skyMeta))
        : null;
      uiState.compassState = {
        ptA: ptA || null,
        ptB: ptB || null,
        measurement: null,
        anchorEval,
        slotLabel,
        bearingDeg,
        traversed: host ? [host] : [],
      };
      renderCompassStageDom();
      renderSheetInlineCompassBar();
      renderTopChalkboardReadout();
      refreshSkyKeySearchResults();
      return { anchorEval, traversed: host ? [host] : [], slotLabel };
    }

    uiState.compassState = { ptA: null, ptB: null, measurement: null, anchorEval: null, slotLabel: null, bearingDeg, traversed: [] };
    renderCompassStageDom();
    renderSheetInlineCompassBar();
    renderTopChalkboardReadout();
    refreshSkyKeySearchResults();
    return null;
  }

  // ---------------------------------------------------------------------------
  // 4. HORIZON COLLAR HUD (`#mobile-horizon-collar-hud`)
  // ---------------------------------------------------------------------------

  function syncApertureCollar(apertureState = null) {
    const state = apertureState || (typeof deps.getApertureState === "function" ? deps.getApertureState() : null);
    uiState.apertureState = state;
    if (uiState.viewOrbOpen) {
      updateOrbitalLayout();
    }
    if (uiState.compassActive && (uiState.compassState?.measurement || uiState.compassState?.anchorEval)) {
      renderCompassStageDom();
    }
    if (!els.horizonHud || !els.horizonSvg) return null;

    if (!state) {
      els.horizonHud.hidden = true;
      return null;
    }

    const geom = computeHorizonCollarTickGeometry({
      centerX: state.discCenterX ?? state.centerX,
      centerY: state.discCenterY ?? state.centerY,
      radiusPx: state.discOuterRadiusPx ?? state.discRadiusPx ?? state.radiusPx,
      bearingDeg: state.compassBearingDeg ?? state.bearingDeg ?? 0,
      zoom: state.zenithZoom ?? state.zoom ?? 1,
    });

    if (!geom.valid || !geom.isActive) {
      els.horizonHud.hidden = true;
      if (els.horizonResetBtn) els.horizonResetBtn.hidden = true;
      return geom;
    }

    // WebGL layout-renderer now keeps the engraved horizon rim & numerals 100% right-side-up across 0..360 deg.
    // Keep the HTML collar SVG clear (zero double-vision over WebGL) and surface ONLY the unboxed `N ↻` reset control when twisted!
    const showReset = geom.twistDeltaDeg > 1.5;
    if (els.horizonSvg.childNodes.length) els.horizonSvg.textContent = "";
    els.horizonHud.hidden = !showReset;

    if (els.horizonResetBtn) {
      els.horizonResetBtn.hidden = !showReset;
      if (showReset) {
        // Rotate esoteric circular compass needle live to twisted True North bearing
        els.horizonResetBtn.style.setProperty("--north-needle-deg", `${geom.bearingDeg.toFixed(1)}deg`);
        // Let CSS safe-area positioning dock cleanly in portrait and landscape
        els.horizonResetBtn.style.top = "";
        els.horizonResetBtn.style.left = "";
        els.horizonResetBtn.style.right = "";
      }
    }

    return geom;
  }

  function mountHorizonCollarHud(containerEl) {
    if (!containerEl || typeof document === "undefined") return null;
    els.horizonHud = containerEl;
    containerEl.classList.add("mobile-horizon-collar-hud");
    containerEl.removeAttribute("aria-hidden");
    containerEl.hidden = true;
    containerEl.innerHTML = "";

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.classList.add("m-collar-svg");
    svg.setAttribute("aria-hidden", "true");

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "m-collar-north-reset";
    resetBtn.hidden = true;
    resetBtn.setAttribute("aria-label", "Reset North up");
    resetBtn.title = "Snap North Horizon back to top";
    resetBtn.innerHTML = `
      <svg class="m-north-rose-svg" viewBox="0 0 36 36" width="36" height="36" aria-hidden="true" focusable="false">
        <circle cx="18" cy="18" r="15.2" fill="none" stroke="currentColor" stroke-width="0.9" opacity="0.58" />
        <circle cx="18" cy="18" r="12.2" fill="none" stroke="currentColor" stroke-width="0.55" opacity="0.32" />
        <line x1="18" y1="2.8" x2="18" y2="5.4" stroke="currentColor" stroke-width="1.05" opacity="0.72" />
        <line x1="18" y1="30.6" x2="18" y2="33.2" stroke="currentColor" stroke-width="0.9" opacity="0.52" />
        <line x1="2.8" y1="18" x2="5.4" y2="18" stroke="currentColor" stroke-width="0.9" opacity="0.52" />
        <line x1="30.6" y1="18" x2="33.2" y2="18" stroke="currentColor" stroke-width="0.9" opacity="0.52" />
        <g class="m-north-needle-group">
          <polygon points="18,6.6 20.1,18 18,16.1 15.9,18" fill="currentColor" opacity="0.96" />
          <polygon points="18,29.4 19.8,18 18,19.8 16.2,18" fill="none" stroke="currentColor" stroke-width="0.75" opacity="0.55" />
          <circle cx="18" cy="18" r="1.45" fill="currentColor" opacity="0.92" />
        </g>
        <text class="m-north-rose-letter" x="18" y="13.2" text-anchor="middle" fill="currentColor" font-size="6.4" font-family="EB Garamond, Georgia, serif" letter-spacing="0.06em">N</text>
      </svg>
    `.trim();
    resetBtn.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });
    resetBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deps.onResetBearing?.();
    });

    containerEl.appendChild(svg);
    containerEl.appendChild(resetBtn);

    els.horizonSvg = svg;
    els.horizonResetBtn = resetBtn;

    return {
      syncApertureCollar,
    };
  }

  // ---------------------------------------------------------------------------
  // 5. SAVED MOMENTS DRAWER (`#btn-mobile-moments-orb`, `#mobile-moments-drawer`)
  // ---------------------------------------------------------------------------

  function renderSavedMomentsList() {
    const moments = loadSavedMoments(storage);

    if (els.momentsTrigger) {
      els.momentsTrigger.dataset.savedCount = String(moments.length);
      els.momentsTrigger.classList.toggle("has-saved", moments.length > 0);
      els.momentsTrigger.setAttribute("aria-expanded", uiState.momentsOpen ? "true" : "false");
    }

    if (!els.momentsList) return;
    els.momentsList.innerHTML = "";

    if (moments.length === 0) {
      const empty = document.createElement("p");
      empty.className = "m-moments-empty";
      empty.textContent = "No saved skies yet. Save today\u2019s sky or a birth moment to revisit anytime.";
      els.momentsList.appendChild(empty);
      return;
    }

    for (const m of moments) {
      const theme = THEME_BY_ID.get(m.presetId) || DESKTOP_THEME_CATALOG[0];
      const item = document.createElement("article");
      item.className = "m-moment-row";

      const dateText = formatShortMomentDate(m.timestampIso, m.ianaTz, m.tzOffsetMin, m.lonDeg);
      const modeTag = m.mode === "birth" ? "Birth" : "Today";

      item.innerHTML = `
        <div class="m-moment-info">
          <div class="m-moment-title-line">
            <span class="m-moment-dot" style="background:radial-gradient(circle at 32% 28%, ${theme.swatch[0]}, ${theme.swatch[1]} 58%, ${theme.swatch[2]})" aria-hidden="true"></span>
            <strong class="m-moment-title">${escapeHtml(m.title)}</strong>
          </div>
          <div class="m-moment-meta">${escapeHtml(modeTag)} &middot; ${escapeHtml(m.locationLabel)}${dateText ? ` &middot; ${escapeHtml(dateText)}` : ""}</div>
        </div>
        <div class="m-moment-actions">
          <button type="button" class="m-moment-act-btn" data-m-act="restore">Restore</button>
          <button type="button" class="m-moment-act-btn m-moment-act-btn--del" data-m-act="delete" aria-label="Delete saved moment">&times;</button>
        </div>
      `;

      item.querySelector("[data-m-act='restore']")?.addEventListener("click", () => {
        deps.onRestoreMoment?.(m);
        closeSavedMoments();
      });
      item.querySelector("[data-m-act='delete']")?.addEventListener("click", () => {
        deleteSavedMoment(m.id, storage);
        renderSavedMomentsList();
        deps.onSavedMomentsChanged?.();
      });

      els.momentsList.appendChild(item);
    }
  }

  function openSavedMoments() {
    closeAllPopovers("moments");
    uiState.momentsOpen = true;
    document.body?.classList?.add("has-mobile-moments");
    if (els.momentsDrawer) {
      els.momentsDrawer.hidden = false;
      els.momentsDrawer.classList.add("is-open");
      triggerChalkboardTwinkle(els.momentsDrawer);
    }
    if (els.momentsTrigger) {
      els.momentsTrigger.classList.add("is-active");
      els.momentsTrigger.setAttribute("aria-expanded", "true");
    }
    renderSavedMomentsList();
    deps.onDrawerStateChange?.({ drawer: "moments", open: true });
  }

  function closeSavedMoments() {
    const wasOpen = uiState.momentsOpen;
    uiState.momentsOpen = false;
    document.body?.classList?.remove("has-mobile-moments");
    if (els.momentsDrawer) {
      els.momentsDrawer.classList.remove("is-open");
      els.momentsDrawer.hidden = true;
    }
    if (els.momentsTrigger) {
      els.momentsTrigger.classList.remove("is-active");
      els.momentsTrigger.setAttribute("aria-expanded", "false");
    }
    if (wasOpen) deps.onDrawerStateChange?.({ drawer: "moments", open: false });
  }

  function handleSaveCurrentMoment() {
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const customTitle = els.momentsTitleInput ? els.momentsTitleInput.value.trim() : "";
    const latDeg = toFiniteNumberOrNull(snap.latDeg);
    const lonDeg = toFiniteNumberOrNull(snap.lonDeg);
    const bearingDeg = toFiniteNumberOrNull(snap.bearingDeg ?? snap.compassBearingDeg);
    const zenithZoom = toFiniteNumberOrNull(snap.zenithZoom ?? snap.zoom);
    const panX = toFiniteNumberOrNull(snap.panX);
    const panY = toFiniteNumberOrNull(snap.panY);

    saveSkyMoment(
      {
        title: customTitle || undefined,
        timestampIso: snap.timestampIso || new Date().toISOString(),
        dateStr: snap.dateStr || null,
        timeStr: snap.timeStr || null,
        exactTime: typeof snap.exactTime === "boolean" ? snap.exactTime : Boolean(snap.timeStr),
        mode: snap.mode || uiState.mode,
        locationLabel: snap.locationLabel || uiState.skyContext.locationLabel || "Observer Sky",
        latDeg,
        lonDeg,
        ianaTz: snap.ianaTz || null,
        presetId: snap.presetId || uiState.presetId,
        skyVeil: snap.skyVeil || uiState.skyVeil,
        skyLayers: snap.skyLayers || uiState.skyLayers || null,
        focusedConstellations: Array.isArray(snap.focusedConstellations) ? snap.focusedConstellations : [],
        printTier: snap.printTier || null,
        isPaused: Boolean(snap.isPaused),
        showLivePlanets: typeof snap.showLivePlanets === "boolean" ? snap.showLivePlanets : uiState.showLivePlanets,
        showNatalGold: typeof snap.showNatalGold === "boolean" ? snap.showNatalGold : uiState.showNatalGold,
        showAspects: typeof snap.showAspects === "boolean" ? snap.showAspects : uiState.showAspects,
        bearingDeg,
        zenithZoom,
        zoom: zenithZoom,
        panX,
        panY,
        summary: snap.summary || "",
      },
      storage
    );

    if (els.momentsTitleInput) els.momentsTitleInput.value = "";
    renderSavedMomentsList();
    deps.onSavedMomentsChanged?.();
  }

  function mountSavedMoments({ triggerEl, drawerEl } = {}) {
    if (typeof document === "undefined") return null;
    els.momentsTrigger = triggerEl || null;
    els.momentsDrawer = drawerEl || null;

    if (triggerEl) {
      triggerEl.addEventListener("click", (e) => {
        e.stopPropagation();
        if (uiState.momentsOpen) closeSavedMoments();
        else openSavedMoments();
      });
    }

    if (drawerEl) {
      drawerEl.classList.add("mobile-moments-drawer");
      drawerEl.hidden = true;
      drawerEl.innerHTML = `
        <header class="m-moments-head">
          <span class="m-moments-heading">SAVED MOMENTS</span>
          <button type="button" class="m-moments-close" data-m-moments-close aria-label="Close Saved Moments">&times;</button>
        </header>
        <div class="m-moments-save-bar">
          <input type="text" class="m-moments-input" maxlength="72" placeholder="Name this sky moment (optional)\u2026" aria-label="Moment title" />
          <button type="button" class="m-moments-save-btn">Save This Moment</button>
        </div>
        <div class="m-moments-list" role="list"></div>
      `;

      els.momentsTitleInput = drawerEl.querySelector(".m-moments-input");
      els.momentsList = drawerEl.querySelector(".m-moments-list");

      drawerEl.querySelector("[data-m-moments-close]")?.addEventListener("click", () => closeSavedMoments());
      drawerEl.querySelector(".m-moments-save-btn")?.addEventListener("click", () => handleSaveCurrentMoment());
      els.momentsTitleInput?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handleSaveCurrentMoment();
        }
      });

      addTrackedListener(document, "pointerdown", (e) => {
        if (
          uiState.momentsOpen &&
          els.momentsDrawer &&
          !els.momentsDrawer.contains(e.target) &&
          (!els.momentsTrigger || !els.momentsTrigger.contains(e.target))
        ) {
          closeSavedMoments();
        }
      });
    }

    renderSavedMomentsList();

    return {
      openSavedMoments,
      closeSavedMoments,
      refresh: renderSavedMomentsList,
    };
  }

  // ---------------------------------------------------------------------------
  // 6. MOBILE 1-TAP UNDO BUTTON (`#btn-mobile-undo`)
  // ---------------------------------------------------------------------------

  function syncUndoButtonState() {
    if (!els.undoBtn) return;
    const can = undoStack.canUndo();
    const stepsAvailable = Math.max(0, undoStack.size() - 1);
    els.undoBtn.disabled = !can;
    els.undoBtn.setAttribute("aria-disabled", can ? "false" : "true");
    els.undoBtn.dataset.undoCount = String(stepsAvailable);
    els.undoBtn.classList.toggle("is-available", can);
  }

  function recordUndoSnapshot(snap) {
    const pushed = undoStack.push(snap);
    syncUndoButtonState();
    return pushed;
  }

  function triggerUndo() {
    const prev = undoStack.undo();
    syncUndoButtonState();
    if (prev) {
      deps.onUndoSnapshot?.(prev);
    }
    return prev;
  }

  function mountUndoButton(btnEl) {
    if (!btnEl) return null;
    els.undoBtn = btnEl;
    btnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      triggerUndo();
    });
    syncUndoButtonState();
    return {
      recordUndoSnapshot,
      triggerUndo,
      canUndo: undoStack.canUndo,
      size: undoStack.size,
    };
  }

  // ---------------------------------------------------------------------------
  // 7. FOLIO LOG MENU (`#btn-mobile-log-menu`, `#mobile-log-popover`)
  // ---------------------------------------------------------------------------

  function syncLogAccountItem() {
    if (!els.logPopover) return;
    const accBtn = els.logPopover.querySelector("[data-m-log-action='account']");
    if (!accBtn) return;
    const auth = typeof window !== "undefined" ? window.PathfindrAuth : null;
    const user = auth?.currentUser || null;
    const displayName = user
      ? String(
          auth?.currentProfile?.display_name ||
          auth?.currentProfile?.username ||
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          (user.email ? user.email.split("@")[0] : "") ||
          "Signed In"
        ).trim().slice(0, 18)
      : "";
    accBtn.classList.toggle("is-signed-in", Boolean(user));
    accBtn.dataset.authState = user ? "signed_in" : "guest";
    const lbl = accBtn.querySelector(".account-btn-label");
    if (lbl) lbl.textContent = user ? displayName : "Sign In";
    const stateEl = accBtn.querySelector(".m-log-item-state");
    if (stateEl) stateEl.textContent = user ? "Signed In" : "Account";
  }

  function openLogMenu() {
    closeAllPopovers("logMenu");
    uiState.logMenuOpen = true;
    syncLogAccountItem();
    if (els.logPopover) {
      els.logPopover.hidden = false;
      els.logPopover.classList.add("is-open");
    }
    if (els.logTrigger) {
      els.logTrigger.classList.add("is-active");
      els.logTrigger.setAttribute("aria-expanded", "true");
    }
  }

  function closeLogMenu() {
    uiState.logMenuOpen = false;
    if (els.logPopover) {
      els.logPopover.classList.remove("is-open");
      els.logPopover.hidden = true;
    }
    if (els.logTrigger) {
      els.logTrigger.classList.remove("is-active");
      els.logTrigger.setAttribute("aria-expanded", "false");
    }
  }

  function mountLogMenu({ triggerEl, popoverEl } = {}) {
    if (typeof document === "undefined") return null;
    els.logTrigger = triggerEl || null;
    els.logPopover = popoverEl || null;

    if (triggerEl) {
      triggerEl.addEventListener("click", (e) => {
        e.stopPropagation();
        if (uiState.logMenuOpen) closeLogMenu();
        else openLogMenu();
      });
    }

    if (popoverEl) {
      const isIosNative = isNativeIOS();
      const guideMenuItemHtml = isIosNative
        ? ""
        : `<button type="button" class="m-log-item is-coming-soon-disabled" role="menuitem" data-m-log-action="guide" disabled aria-disabled="true">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x25B8;</span><span>Voiced Guide</span></span>
          <span class="m-log-item-state m-coming-soon-tag">Coming soon</span>
        </button>`;
      popoverEl.classList.add("mobile-log-popover");
      popoverEl.hidden = true;
      popoverEl.setAttribute("role", "menu");
      popoverEl.innerHTML = `
        <button type="button" class="m-log-item m-log-item--account" role="menuitem" data-m-log-action="account" data-account-trigger="true" data-auth-state="guest">
          <span class="m-log-item-lead">
            <span class="account-status-dot" aria-hidden="true"></span>
            <span class="account-btn-label">Sign In</span>
          </span>
          <span class="m-log-item-state">Account</span>
        </button>
        <div class="m-log-rule" aria-hidden="true"></div>
        ${guideMenuItemHtml}
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="tour">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2726;</span><span>Replay Tour</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="sound" data-sound-toggle="true" aria-pressed="false">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x266A;</span><span>Sound</span></span>
          <span class="m-log-item-state">${uiState.soundMuted ? "Off" : "On"}</span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="search">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2315;</span><span>Seek Star / Planet</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="location">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x25CE;</span><span>Location</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="sources">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2727;</span><span>Sources &amp; Teachers</span></span>
        </button>
        <div class="m-log-textsize-row" role="group" aria-label="Text Size">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">Aa</span><span class="m-log-textsize-label">Text Size</span></span>
          <div class="m-log-textsize-controls">
            <button type="button" class="m-text-step-btn" data-m-text-step="-1" aria-label="Decrease text size">A&minus;</button>
            <span class="m-text-scale-readout">${escapeHtml(uiState.textScaleLabel)}</span>
            <button type="button" class="m-text-step-btn" data-m-text-step="1" aria-label="Increase text size">A+</button>
          </div>
        </div>
        <div class="m-log-rule" aria-hidden="true"></div>
        <button type="button" class="m-log-item m-log-item--store" role="menuitem" data-m-log-action="print-store">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2727;</span><span>Print &amp; Merch Store &rarr;</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="manage-charts">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2609;</span><span>Manage Saved Charts</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="share-card">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2197;</span><span>Share Card</span></span>
        </button>
        <button type="button" class="m-log-item" role="menuitem" data-m-log-action="privacy">
          <span class="m-log-item-lead"><span class="m-log-glyph" aria-hidden="true">&#x2699;</span><span>Privacy Settings</span></span>
        </button>
      `;

      popoverEl.addEventListener("click", (e) => {
        const textStepBtn = e.target?.closest?.("[data-m-text-step]");
        if (textStepBtn) {
          e.stopPropagation();
          const dir = textStepBtn.dataset.mTextStep === "-1" ? -1 : 1;
          handleStepTextScale(dir);
          return;
        }
        const btn = e.target?.closest?.("[data-m-log-action]");
        if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true") return;
        const action = btn.dataset.mLogAction;
        if (action === "sound") {
          if (typeof deps.onToggleSound === "function") {
            deps.onToggleSound();
          } else {
            syncViewState({ soundMuted: !uiState.soundMuted });
          }
          return;
        }
        closeLogMenu();
        if (action === "account") deps.onOpenAccount?.();
        else if (action === "guide") deps.onLaunchGuide?.();
        else if (action === "tour") deps.onReplayTour?.();
        else if (action === "search") deps.onToggleSearch?.();
        else if (action === "location") deps.onOpenLocationPicker?.();
        else if (action === "print-store") deps.onOpenPrintStore?.();
        else if (action === "sources") {
          if (!sourcesDrawerMounted) mountSourcesDrawer();
          openSourcesDrawer();
          deps.onOpenSources?.();
        }
        else if (action === "manage-charts") deps.onOpenManageCharts?.();
        else if (action === "share-card") deps.onShareCard?.();
        else if (action === "privacy") deps.onOpenPrivacy?.();
      });

      addTrackedListener(document, "pointerdown", (e) => {
        if (
          uiState.logMenuOpen &&
          els.logPopover &&
          !els.logPopover.contains(e.target) &&
          (!els.logTrigger || !els.logTrigger.contains(e.target))
        ) {
          closeLogMenu();
        }
      });

      syncLogAccountItem();
    }

    return {
      openLogMenu,
      closeLogMenu,
      syncLogAccountItem,
    };
  }

  // ---------------------------------------------------------------------------
  // 8. TEXT-SIZE SCALING (`--heavens-text-scale`) + SHEET ENHANCEMENTS
  // ---------------------------------------------------------------------------

  function setTextDialOpen(open) {
    const next = Boolean(open);
    uiState.textDialOpen = next;
    if (els.sheetHead) {
      els.sheetHead.classList.toggle("is-text-dial-open", next);
    }
    if (els.textDialBar) {
      els.textDialBar.hidden = !next;
      els.textDialBar.classList.toggle("is-open", next);
    }
    if (els.textDialBtn) {
      els.textDialBtn.classList.toggle("is-active", next);
      els.textDialBtn.setAttribute("aria-expanded", next ? "true" : "false");
    }
  }

  function applyDirectTextScale(rawScale, { snapPresets = false } = {}) {
    let clamped = clampTextScale(rawScale);
    if (clamped === null) return uiState.textScale;
    if (snapPresets) {
      for (const preset of TEXT_SCALE_PRESETS) {
        if (Math.abs(clamped - preset.value) <= 0.025) {
          clamped = preset.value;
          break;
        }
      }
    }
    const pctLabel = `${Math.round(clamped * 100)}%`;
    syncTextScale(clamped, pctLabel);
    deps.onChangeTextScale?.(clamped);
    return clamped;
  }

  function syncTextScale(scale, label = null) {
    const clamped = clampTextScale(scale);
    const effScale = clamped !== null ? clamp(clamped, TEXT_SCALE_MIN, TEXT_SCALE_MAX) : uiState.textScale;
    const pctNum = Math.round(effScale * 100);
    const pctText = typeof label === "string" && label.trim()
      ? label.trim()
      : `${pctNum}%`;

    uiState.textScale = effScale;
    uiState.textScaleLabel = pctText;

    if (typeof document !== "undefined") {
      if (document.documentElement) {
        document.documentElement.style.setProperty("--heavens-text-scale", String(effScale));
      }
      document.querySelectorAll(".m-text-scale-readout").forEach((node) => {
        node.textContent = pctText;
      });
      const atMin = effScale <= TEXT_SCALE_MIN + 0.005;
      const atMax = effScale >= TEXT_SCALE_MAX - 0.005;
      if (els.textDecBtn) {
        els.textDecBtn.disabled = atMin;
        els.textDecBtn.setAttribute("aria-label", `Decrease text size (${pctText})`);
        els.textDecBtn.title = `Smaller text (${pctText})`;
      }
      if (els.textIncBtn) {
        els.textIncBtn.disabled = atMax;
        els.textIncBtn.setAttribute("aria-label", `Increase text size (${pctText})`);
        els.textIncBtn.title = `Larger text (${pctText})`;
      }
      if (els.textDialBtn) {
        els.textDialBtn.dataset.scalePct = String(pctNum);
        els.textDialBtn.classList.toggle("is-scaled", Math.abs(effScale - 1) > 0.02);
        els.textDialBtn.setAttribute("aria-label", `Text size ${pctNum}% — tap or drag left/right`);
        els.textDialBtn.title = `Text size (${pctNum}%) — tap or slide left/right`;
      }
      if (els.textDialThumb) {
        const frac = clamp((effScale - TEXT_SCALE_MIN) / (TEXT_SCALE_MAX - TEXT_SCALE_MIN), 0, 1);
        els.textDialThumb.style.left = `${(4 + frac * 92).toFixed(1)}%`;
      }
      if (els.textDialReadout) {
        els.textDialReadout.textContent = `${pctNum}%`;
      }
      if (els.orbTextThumb) {
        const frac = clamp((effScale - TEXT_SCALE_MIN) / (TEXT_SCALE_MAX - TEXT_SCALE_MIN), 0, 1);
        els.orbTextThumb.style.left = `${(4 + frac * 92).toFixed(1)}%`;
      }
      if (els.orbTextReadout) {
        els.orbTextReadout.textContent = `${pctNum}%`;
      }
      if (els.orbTextRuler) {
        els.orbTextRuler.setAttribute("aria-valuenow", String(pctNum));
      }
      if (els.orbTextDec) els.orbTextDec.disabled = atMin;
      if (els.orbTextInc) els.orbTextInc.disabled = atMax;
      if (els.textDialBar) {
        els.textDialBar.querySelectorAll("[data-m-text-preset]").forEach((btn) => {
          const v = toFiniteNumberOrNull(btn.dataset.mTextPreset);
          const isNear = v !== null && Math.abs(v - effScale) <= 0.03;
          btn.classList.toggle("is-active", isNear);
          btn.setAttribute("aria-pressed", isNear ? "true" : "false");
        });
      }
      if (els.logPopover) {
        const dec = els.logPopover.querySelector("[data-m-text-step='-1']");
        const inc = els.logPopover.querySelector("[data-m-text-step='1']");
        if (dec) dec.disabled = atMin;
        if (inc) inc.disabled = atMax;
      }
    }
    return { scale: effScale, label: pctText };
  }

  function handleStepTextScale(direction) {
    const dir = direction < 0 ? -1 : 1;
    if (dir < 0 && typeof deps.onDecreaseTextScale === "function") {
      deps.onDecreaseTextScale();
      return;
    }
    if (dir > 0 && typeof deps.onIncreaseTextScale === "function") {
      deps.onIncreaseTextScale();
      return;
    }
    if (typeof deps.onStepTextScale === "function") {
      deps.onStepTextScale(dir);
      return;
    }
    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < MOBILE_TEXT_SCALE_STEPS.length; i += 1) {
      const dist = Math.abs(MOBILE_TEXT_SCALE_STEPS[i] - uiState.textScale);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = i;
      }
    }
    const nextIdx = clamp(nearestIdx + dir, 0, MOBILE_TEXT_SCALE_STEPS.length - 1);
    const nextScale = MOBILE_TEXT_SCALE_STEPS[nextIdx];
    syncTextScale(nextScale);
    deps.onChangeTextScale?.(nextScale);
  }

  function extractReadableSheetText(bodyEl) {
    if (!bodyEl) return "";
    const clone = bodyEl.cloneNode(true);
    clone.querySelectorAll("[hidden], script, style, svg, canvas, .m-sheet-scroll-cue, #mobile-sheet-scroll-cue").forEach((n) => n.remove());
    const raw = (clone.innerText || clone.textContent || "")
      .replace(/\r/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return raw;
  }

  function runRefreshScrollCue() {
    scrollCueRafId = 0;
    if (!els.sheetBody || !els.scrollCue) return;
    const { scrollTop, clientHeight, scrollHeight } = els.sheetBody;
    const hasOverflow = scrollHeight > clientHeight + 16;
    const atBottom = scrollTop + clientHeight >= scrollHeight - 14;
    const shouldShow = hasOverflow && !atBottom;
    els.scrollCue.hidden = !shouldShow;
    els.scrollCue.classList.toggle("is-visible", shouldShow);
    const sheetRoot = els.sheetEl || els.sheetBody.closest?.("#mobile-sheet");
    if (sheetRoot) {
      sheetRoot.classList.toggle("has-more-below", shouldShow);
    }
  }

  function refreshScrollCue() {
    if (!els.sheetBody || !els.scrollCue) return;
    if (typeof requestAnimationFrame !== "function") {
      runRefreshScrollCue();
      return;
    }
    if (scrollCueRafId) return;
    scrollCueRafId = requestAnimationFrame(runRefreshScrollCue);
  }

  async function copyActiveSheetText() {
    if (!els.sheetBody) return "";
    const text = extractReadableSheetText(els.sheetBody);
    if (!text) return "";

    let copied = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        copied = true;
      } catch {
        copied = false;
      }
    }

    deps.onCopyReadingText?.(text, copied);

    if (els.copyBtn) {
      const labelEl = els.copyBtn.querySelector(".m-copy-label") || els.copyBtn;
      const original = els.copyBtn.dataset.origLabel || labelEl.textContent || "Copy";
      els.copyBtn.dataset.origLabel = original;
      labelEl.textContent = "Copied";
      els.copyBtn.classList.add("is-copied");
      if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = setTimeout(() => {
        labelEl.textContent = original;
        els.copyBtn?.classList.remove("is-copied");
      }, 1800);
    }

    return text;
  }

  function clearSkyKeySearch() {
    uiState.skyKeySearchQuery = "";
    if (els.skyKeySearchInput) els.skyKeySearchInput.value = "";
    if (els.skyKeySearchClear) els.skyKeySearchClear.hidden = true;
    if (els.skyKeySearchResults) {
      els.skyKeySearchResults.hidden = true;
      els.skyKeySearchResults.innerHTML = "";
    }
  }

  function refreshSkyKeySearchResults() {
    const resultsEl = els.skyKeySearchResults;
    if (!resultsEl) return;
    const q = String(uiState.skyKeySearchQuery || "").trim();
    if (els.skyKeySearchClear) {
      els.skyKeySearchClear.hidden = q.length === 0;
    }
    if (!q || typeof deps.onQuerySkyKeySearch !== "function") {
      resultsEl.hidden = true;
      resultsEl.innerHTML = "";
      return;
    }
    const matches = deps.onQuerySkyKeySearch(q) || [];
    resultsEl.innerHTML = "";
    if (!Array.isArray(matches) || matches.length === 0) {
      resultsEl.hidden = false;
      const empty = document.createElement("div");
      empty.className = "m-skykey-search-empty";
      empty.textContent = "No matching planets, stars, or constellations";
      resultsEl.appendChild(empty);
      return;
    }

    const { ptA, ptB } = uiState.compassState;
    const isMatchSlot = (pt, item) => {
      if (!pt || !item) return false;
      if (item.kind === "planet" && pt.bodyName && item.bodyKey) {
        return pt.bodyName.toLowerCase() === item.bodyKey.toLowerCase();
      }
      if (item.kind === "constellation" && pt.kind === "constellation") {
        return pt.entityIndex === item.entityIndex;
      }
      if (item.kind === "star" && (pt.kind === "fixed_star" || pt.kind === "star")) {
        return pt.starIndex === item.starIndex || pt.label === item.label;
      }
      return false;
    };

    for (const item of matches.slice(0, 12)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "m-skykey-search-row";
      const isA = uiState.compassActive && isMatchSlot(ptA, item);
      const isB = uiState.compassActive && isMatchSlot(ptB, item);
      if (isA) btn.classList.add("is-compass-a");
      if (isB) btn.classList.add("is-compass-b");
      const badgeHtml = isA
        ? `<span class="m-skykey-badge">A</span>`
        : (isB ? `<span class="m-skykey-badge">B</span>` : "");
      const actionHint = uiState.compassActive
        ? (isA ? "Point A" : (isB ? "Point B" : (ptA ? "Set B" : "Set A")))
        : (item.meta || "");
      btn.innerHTML = `
        <span class="m-skykey-row-main">
          ${item.glyphHtml ? `<span class="m-skykey-row-glyph" aria-hidden="true">${item.glyphHtml}</span>` : ""}
          <span class="m-skykey-row-label">${escapeHtml(item.label)}</span>
          ${badgeHtml}
        </span>
        <span class="m-skykey-row-meta">${escapeHtml(actionHint)}</span>
      `;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        deps.onPickSkyKeySearchResult?.(item, { compassActive: uiState.compassActive });
        if (!uiState.compassActive) {
          clearSkyKeySearch();
        } else {
          refreshSkyKeySearchResults();
        }
      });
      resultsEl.appendChild(btn);
    }
    resultsEl.hidden = false;
  }

  function ensureSheetHeaderControls(sheetHeadEl, { textDecEl, textIncEl, sourcesBtnEl } = {}) {
    if (typeof document === "undefined") return;
    const head = sheetHeadEl || document.getElementById("mobile-sheet-head");
    if (!head) return;
    els.sheetHead = head;
    const actionsRow = head.querySelector(".mobile-sheet-title-actions");
    if (!actionsRow) return;

    const sheetEl = els.sheetEl || head.closest?.("#mobile-sheet") || document.getElementById("mobile-sheet");
    const sheetBody = els.sheetBody || document.getElementById("mobile-sheet-body");
    const anchorBefore = actionsRow.querySelector("#btn-mobile-sheet-copy") || actionsRow.querySelector("#btn-mobile-sheet-close") || null;

    let decBtn = textDecEl || document.getElementById("btn-mobile-text-dec");
    if (!decBtn) {
      decBtn = document.createElement("button");
      decBtn.id = "btn-mobile-text-dec";
      decBtn.type = "button";
      decBtn.className = "m-sheet-inline-btn m-sheet-text-btn";
      decBtn.textContent = "A\u2212";
      decBtn.setAttribute("aria-label", "Decrease text size");
      decBtn.title = "Smaller text";
    }

    let incBtn = textIncEl || document.getElementById("btn-mobile-text-inc");
    if (!incBtn) {
      incBtn = document.createElement("button");
      incBtn.id = "btn-mobile-text-inc";
      incBtn.type = "button";
      incBtn.className = "m-sheet-inline-btn m-sheet-text-btn";
      incBtn.textContent = "A+";
      incBtn.setAttribute("aria-label", "Increase text size");
      incBtn.title = "Larger text";
    }

    let srcBtn = sourcesBtnEl || document.getElementById("btn-mobile-sources");
    if (!srcBtn) {
      srcBtn = document.createElement("button");
      srcBtn.id = "btn-mobile-sources";
      srcBtn.type = "button";
      srcBtn.className = "m-sheet-inline-btn m-sheet-sources-btn";
      srcBtn.textContent = "Sources";
      srcBtn.setAttribute("aria-haspopup", "dialog");
      srcBtn.setAttribute("aria-expanded", "false");
      srcBtn.setAttribute("aria-controls", "mobile-sources-drawer");
      srcBtn.title = "Browse astronomical & classical astrological sources";
      actionsRow.insertBefore(srcBtn, anchorBefore);
    }

    let cmpBtn = document.getElementById("btn-mobile-sheet-compass");
    if (!cmpBtn) {
      cmpBtn = document.createElement("button");
      cmpBtn.id = "btn-mobile-sheet-compass";
      cmpBtn.type = "button";
      cmpBtn.className = "m-sheet-inline-btn m-sheet-compass-btn";
      cmpBtn.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5.5" r="2.1"/><path d="M10.9 7.4L5.5 20.5"/><path d="M13.1 7.4L18.5 20.5"/><path d="M8.4 14.2a6.4 6.4 0 0 0 7.2 0"/></svg><span>Compass</span>`;
      cmpBtn.setAttribute("aria-pressed", uiState.compassActive ? "true" : "false");
      cmpBtn.setAttribute("aria-label", "Toggle Compass measurement");
      cmpBtn.title = "Measure distance or aspect with Compass";
      actionsRow.insertBefore(cmpBtn, srcBtn);
    }

    // Single condensed tactile `Aa` dial button (tap to open horizontal scroll/drag ruler, or drag left/right directly!)
    let dialBtn = document.getElementById("btn-mobile-text-dial");
    if (!dialBtn) {
      dialBtn = document.createElement("button");
      dialBtn.id = "btn-mobile-text-dial";
      dialBtn.type = "button";
      dialBtn.className = "m-sheet-inline-btn m-sheet-text-dial-btn";
      dialBtn.setAttribute("aria-haspopup", "true");
      dialBtn.setAttribute("aria-expanded", "false");
      dialBtn.setAttribute("aria-controls", "mobile-text-dial-bar");
      dialBtn.setAttribute("aria-label", "Text size — tap or slide left/right");
      dialBtn.title = "Text size — tap or slide left/right";
      dialBtn.innerHTML = `<span class="m-text-dial-glyph">Aa</span>`;
      actionsRow.insertBefore(dialBtn, cmpBtn);
    }

    // Build INLINE single-row Text-Size Dial right inside `.mobile-sheet-title-actions`!
    // When `Aa` is tapped, `Compass` & `Sources` fold away and this ruler takes their exact spot (zero extra height!).
    let dialBar = document.getElementById("mobile-text-dial-bar");
    if (!dialBar && actionsRow) {
      dialBar = document.createElement("div");
      dialBar.id = "mobile-text-dial-bar";
      dialBar.className = "mobile-text-dial-bar mobile-text-dial-bar--inline";
      dialBar.hidden = true;
      dialBar.setAttribute("role", "group");
      dialBar.setAttribute("aria-label", "Adjust text size");

      const tickMarks = [];
      for (let i = 0; i <= 12; i += 1) {
        const x = 8 + (i * 124) / 12;
        const isMajor = i % 3 === 0;
        tickMarks.push(`<line x1="${x.toFixed(1)}" y1="${isMajor ? 2 : 5}" x2="${x.toFixed(1)}" y2="${isMajor ? 14 : 11}" class="${isMajor ? "m-td-tick m-td-tick--major" : "m-td-tick"}" />`);
      }

      dialBar.innerHTML = `
        <span class="m-td-cap-left"></span>
        <div class="m-td-ruler" role="slider" tabindex="0" aria-label="Slide or scroll to resize text" aria-valuemin="85" aria-valuemax="160" aria-valuenow="100">
          <svg class="m-td-ruler-svg" viewBox="0 0 140 16" preserveAspectRatio="none" aria-hidden="true">
            <line x1="6" y1="8" x2="134" y2="8" class="m-td-ruler-line" />
            ${tickMarks.join("")}
          </svg>
          <span class="m-td-thumb" aria-hidden="true"></span>
        </div>
        <span class="m-td-cap-right"></span>
        <button type="button" class="m-td-readout-btn" data-m-text-reset title="Tap to reset to 100%">100%</button>
        <button type="button" class="m-td-done-btn" data-m-text-close aria-label="Done resizing text">&#x2713;</button>
      `;

      dialBar.querySelector(".m-td-cap-left")?.appendChild(decBtn);
      dialBar.querySelector(".m-td-cap-right")?.appendChild(incBtn);
      const closeBtn = actionsRow.querySelector("#btn-mobile-sheet-close") || null;
      actionsRow.insertBefore(dialBar, closeBtn);
    }

    // Build Inline Brass Compass Bar inside #mobile-sheet (keeps Sky Key & Chart open while measuring!)
    let sheetCmpBar = document.getElementById("mobile-sheet-compass-bar");
    if (!sheetCmpBar && sheetEl && sheetBody) {
      sheetCmpBar = document.createElement("div");
      sheetCmpBar.id = "mobile-sheet-compass-bar";
      sheetCmpBar.className = "mobile-sheet-compass-bar";
      sheetCmpBar.hidden = true;
      sheetCmpBar.setAttribute("role", "status");
      sheetCmpBar.setAttribute("aria-live", "polite");
      sheetEl.insertBefore(sheetCmpBar, sheetBody);
    }

    // Build Sky Key Search Bar inside #mobile-sheet (visible when data-panel="skykey")
    let skyKeySearchBar = document.getElementById("mobile-skykey-search-bar");
    if (!skyKeySearchBar && sheetEl && sheetBody) {
      skyKeySearchBar = document.createElement("div");
      skyKeySearchBar.id = "mobile-skykey-search-bar";
      skyKeySearchBar.className = "mobile-skykey-search-bar";
      skyKeySearchBar.innerHTML = `
        <div class="m-skykey-search-row-wrap">
          <span class="m-skykey-search-glyph" aria-hidden="true">&#x2315;</span>
          <input type="search" id="mobile-skykey-search-input" class="m-skykey-search-input" placeholder="Search planet, star, or constellation\u2026" autocomplete="off" aria-label="Search Sky Key planets, stars, or constellations" />
          <button type="button" class="m-skykey-search-clear" hidden aria-label="Clear search">&times;</button>
        </div>
        <div id="mobile-skykey-search-results" class="m-skykey-search-results" hidden role="listbox"></div>
      `;
      sheetEl.insertBefore(skyKeySearchBar, sheetBody);
    }

    els.textDecBtn = decBtn;
    els.textIncBtn = incBtn;
    els.textDialBtn = dialBtn;
    els.textDialBar = dialBar;
    els.textDialRuler = dialBar?.querySelector(".m-td-ruler") || null;
    els.textDialThumb = dialBar?.querySelector(".m-td-thumb") || null;
    els.textDialReadout = dialBar?.querySelector(".m-td-readout-btn") || null;
    els.sourcesBtn = srcBtn;
    els.sheetCompassBtn = cmpBtn;
    els.sheetCompassBar = sheetCmpBar;
    els.skyKeySearchBar = skyKeySearchBar;
    els.skyKeySearchInput = skyKeySearchBar?.querySelector("#mobile-skykey-search-input") || null;
    els.skyKeySearchClear = skyKeySearchBar?.querySelector(".m-skykey-search-clear") || null;
    els.skyKeySearchResults = skyKeySearchBar?.querySelector("#mobile-skykey-search-results") || null;

    if (!cmpBtn.dataset.mBound) {
      cmpBtn.dataset.mBound = "1";
      addTrackedListener(cmpBtn, "click", (e) => {
        e.stopPropagation();
        if (typeof deps.onToggleCompass === "function") {
          deps.onToggleCompass();
        } else {
          document.getElementById("btn-mobile-compass-orb")?.click?.();
        }
      });
    }

    // Condensed Aa button: tap toggles dial bar, OR press-and-drag left/right directly!
    if (dialBtn && !dialBtn.dataset.mBound) {
      dialBtn.dataset.mBound = "1";
      let btnDragging = false;
      let btnMoved = false;
      let btnPointerId = null;
      let btnStartX = 0;
      let btnStartScale = 1;

      addTrackedListener(dialBtn, "pointerdown", (e) => {
        e.stopPropagation();
        btnDragging = true;
        btnMoved = false;
        btnPointerId = e.pointerId;
        btnStartX = e.clientX;
        btnStartScale = uiState.textScale;
        try { dialBtn.setPointerCapture(e.pointerId); } catch {}
      });
      addTrackedListener(dialBtn, "pointermove", (e) => {
        if (!btnDragging || e.pointerId !== btnPointerId) return;
        const dx = e.clientX - btnStartX;
        if (!btnMoved && Math.abs(dx) >= 8) {
          btnMoved = true;
          setTextDialOpen(true);
        }
        if (btnMoved) {
          e.preventDefault();
          const next = btnStartScale + (dx / 150) * (TEXT_SCALE_MAX - TEXT_SCALE_MIN);
          applyDirectTextScale(next, { snapPresets: true });
        }
      });
      const finishBtnDrag = (e) => {
        if (!btnDragging || e.pointerId !== btnPointerId) return;
        btnDragging = false;
        btnPointerId = null;
        try { dialBtn.releasePointerCapture(e.pointerId); } catch {}
        if (btnMoved) {
          dialBtn.dataset.mJustDragged = "1";
          setTimeout(() => { delete dialBtn.dataset.mJustDragged; }, 80);
        }
      };
      addTrackedListener(dialBtn, "pointerup", finishBtnDrag);
      addTrackedListener(dialBtn, "pointercancel", finishBtnDrag);
      addTrackedListener(dialBtn, "click", (e) => {
        e.stopPropagation();
        if (dialBtn.dataset.mJustDragged === "1") return;
        setTextDialOpen(!uiState.textDialOpen);
      });
    }

    // Wire horizontal scroll/drag ruler inside #mobile-text-dial-bar
    if (dialBar && !dialBar.dataset.mBound) {
      dialBar.dataset.mBound = "1";
      addTrackedListener(dialBar, "pointerdown", (e) => e.stopPropagation());
      addTrackedListener(dialBar, "click", (e) => {
        e.stopPropagation();
        if (e.target?.closest?.("[data-m-text-close]")) {
          setTextDialOpen(false);
          return;
        }
        if (e.target?.closest?.("[data-m-text-reset]")) {
          applyDirectTextScale(1.0);
          return;
        }
        const presetBtn = e.target?.closest?.("[data-m-text-preset]");
        if (presetBtn) {
          const val = toFiniteNumberOrNull(presetBtn.dataset.mTextPreset);
          if (val !== null) applyDirectTextScale(val);
        }
      });

      const ruler = els.textDialRuler;
      if (ruler) {
        const scaleFromClientX = (clientX) => {
          const rect = ruler.getBoundingClientRect();
          const pad = Math.max(6, rect.width * 0.04);
          const spanPx = Math.max(12, rect.width - pad * 2);
          const frac = clamp((clientX - rect.left - pad) / spanPx, 0, 1);
          return TEXT_SCALE_MIN + frac * (TEXT_SCALE_MAX - TEXT_SCALE_MIN);
        };
        let rulerDrag = false;
        let rulerPtr = null;
        addTrackedListener(ruler, "pointerdown", (e) => {
          e.stopPropagation();
          e.preventDefault();
          rulerDrag = true;
          rulerPtr = e.pointerId;
          ruler.classList.add("is-scrubbing");
          try { ruler.setPointerCapture(e.pointerId); } catch {}
          applyDirectTextScale(scaleFromClientX(e.clientX), { snapPresets: true });
        });
        addTrackedListener(ruler, "pointermove", (e) => {
          if (!rulerDrag || e.pointerId !== rulerPtr) return;
          e.stopPropagation();
          e.preventDefault();
          applyDirectTextScale(scaleFromClientX(e.clientX), { snapPresets: true });
        });
        const endRuler = (e) => {
          if (!rulerDrag || e.pointerId !== rulerPtr) return;
          rulerDrag = false;
          rulerPtr = null;
          ruler.classList.remove("is-scrubbing");
          try { ruler.releasePointerCapture(e.pointerId); } catch {}
        };
        addTrackedListener(ruler, "pointerup", endRuler);
        addTrackedListener(ruler, "pointercancel", endRuler);
        addTrackedListener(ruler, "wheel", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
          const step = clamp(delta * 0.0012, -0.08, 0.08);
          applyDirectTextScale(uiState.textScale + step);
        }, { passive: false });
      }
    }

    // Wire Sky Key Search Bar
    if (els.skyKeySearchInput && !els.skyKeySearchInput.dataset.mBound) {
      els.skyKeySearchInput.dataset.mBound = "1";
      addTrackedListener(els.skyKeySearchInput, "pointerdown", (e) => e.stopPropagation());
      addTrackedListener(els.skyKeySearchInput, "input", () => {
        uiState.skyKeySearchQuery = els.skyKeySearchInput.value || "";
        refreshSkyKeySearchResults();
      });
      addTrackedListener(els.skyKeySearchInput, "keydown", (e) => {
        if (e.key === "Escape") {
          clearSkyKeySearch();
          els.skyKeySearchInput.blur();
        } else if (e.key === "Enter") {
          const firstRow = els.skyKeySearchResults?.querySelector(".m-skykey-search-row");
          if (firstRow) {
            e.preventDefault();
            firstRow.click();
          }
        }
      });
    }
    if (els.skyKeySearchClear && !els.skyKeySearchClear.dataset.mBound) {
      els.skyKeySearchClear.dataset.mBound = "1";
      addTrackedListener(els.skyKeySearchClear, "click", (e) => {
        e.stopPropagation();
        clearSkyKeySearch();
        els.skyKeySearchInput?.focus?.();
      });
    }

    if (!decBtn.dataset.mBound) {
      decBtn.dataset.mBound = "1";
      addTrackedListener(decBtn, "click", (e) => {
        e.stopPropagation();
        handleStepTextScale(-1);
      });
    }
    if (!incBtn.dataset.mBound) {
      incBtn.dataset.mBound = "1";
      addTrackedListener(incBtn, "click", (e) => {
        e.stopPropagation();
        handleStepTextScale(1);
      });
    }
    if (!srcBtn.dataset.mBound) {
      srcBtn.dataset.mBound = "1";
      srcBtn.dataset.mSourcesBound = "1";
      addTrackedListener(srcBtn, "click", (e) => {
        e.stopPropagation();
        if (!sourcesDrawerMounted) mountSourcesDrawer();
        if (uiState.sourcesOpen) closeSourcesDrawer();
        else {
          openSourcesDrawer();
          deps.onOpenSources?.();
        }
      });
    }

    renderSheetInlineCompassBar();
  }

  function mountSheetEnhancements({ sheetBodyEl, copyBtnEl, scrollCueEl, sheetHeadEl, textDecEl, textIncEl, sourcesBtnEl } = {}) {
    els.sheetBody = sheetBodyEl || null;
    els.copyBtn = copyBtnEl || null;
    els.scrollCue = scrollCueEl || null;

    if (typeof document !== "undefined") {
      els.sheetEl = sheetBodyEl?.closest?.("#mobile-sheet") || document.getElementById("mobile-sheet");
      ensureSheetHeaderControls(sheetHeadEl, { textDecEl, textIncEl, sourcesBtnEl });

      // Hydrate initial CSS text scale if already applied on :root
      const inlineScale = toFiniteNumberOrNull(
        document.documentElement?.style?.getPropertyValue?.("--heavens-text-scale")
      );
      if (inlineScale !== null) {
        syncTextScale(inlineScale);
      } else {
        syncTextScale(uiState.textScale, uiState.textScaleLabel);
      }

      // Observe ONLY panel swaps on #mobile-sheet (never subtree/class mutations!) so drag & spring frames have zero DOM thrash
      if (els.sheetEl && typeof MutationObserver !== "undefined") {
        let lastPanel = els.sheetEl.dataset?.panel || "";
        const sheetObs = new MutationObserver(() => {
          const panelNow = els.sheetEl.dataset?.panel || "";
          if (!els.sheetEl.hidden && panelNow && panelNow !== lastPanel) {
            refreshScrollCue();
          }
          lastPanel = panelNow;
        });
        sheetObs.observe(els.sheetEl, {
          attributes: true,
          attributeFilter: ["data-panel"],
        });
        cleanupFns.push(() => sheetObs.disconnect());
      }

      // Lazily ensure magical chalkboard instruments exist even before explicit app.js mount calls
      if (!dockMounted && document.getElementById("mobile-glyph-dock")) {
        mountCollapsibleDock();
      }
      if (!edgeTimelineMounted) {
        mountEdgeTimeline();
      }
      if (!sourcesDrawerMounted) {
        mountSourcesDrawer({ triggerEl: els.sourcesBtn });
      }
    }

    if (copyBtnEl && !copyBtnEl.dataset.mBound) {
      copyBtnEl.dataset.mBound = "1";
      addTrackedListener(copyBtnEl, "click", (e) => {
        e.stopPropagation();
        copyActiveSheetText();
      });
    }

    if (scrollCueEl && sheetBodyEl && !scrollCueEl.dataset.mBound) {
      scrollCueEl.dataset.mBound = "1";
      addTrackedListener(scrollCueEl, "click", () => {
        const step = Math.max(120, Math.round(sheetBodyEl.clientHeight * 0.62));
        sheetBodyEl.scrollBy({ top: step, behavior: "smooth" });
      });
    }

    if (sheetBodyEl) {
      const handleSheetBodyScroll = () => {
        refreshScrollCue();
        const sheetRoot = els.sheetEl || sheetBodyEl.closest?.("#mobile-sheet");
        if (!sheetRoot) return;
        const isReading = sheetRoot.dataset.panel === "reading";
        if (!isReading) {
          sheetRoot.classList.remove("is-reading-scrolled");
          return;
        }
        const st = sheetBodyEl.scrollTop || 0;
        if (st > 16) sheetRoot.classList.add("is-reading-scrolled");
        else if (st <= 6) sheetRoot.classList.remove("is-reading-scrolled");
      };
      addTrackedListener(sheetBodyEl, "scroll", handleSheetBodyScroll, { passive: true });
      let layoutCueRaf = 0;
      let layoutCueTimer = null;
      const scheduleRefreshScrollCue = () => {
        if (layoutCueRaf || layoutCueTimer) return;
        layoutCueRaf = requestAnimationFrame(() => {
          layoutCueRaf = 0;
          layoutCueTimer = setTimeout(() => {
            layoutCueTimer = null;
            refreshScrollCue();
          }, 48);
        });
      };
      cleanupFns.push(() => {
        if (layoutCueRaf) {
          cancelAnimationFrame(layoutCueRaf);
          layoutCueRaf = 0;
        }
        if (layoutCueTimer) {
          clearTimeout(layoutCueTimer);
          layoutCueTimer = null;
        }
      });
      addTrackedListener(sheetBodyEl, "toggle", scheduleRefreshScrollCue, { capture: true });
      if (typeof window !== "undefined") {
        addTrackedListener(window, "heavens:sheet-layout-changed", scheduleRefreshScrollCue);
      }
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => {
          const sheetRoot = els.sheetEl || sheetBodyEl.closest?.("#mobile-sheet");
          if (sheetRoot && (sheetRoot.classList.contains("is-dragging") || sheetRoot.classList.contains("is-animating"))) {
            return;
          }
          scheduleRefreshScrollCue();
        });
        ro.observe(sheetBodyEl);
        cleanupFns.push(() => ro.disconnect());
      }
      refreshScrollCue();
    }

    return {
      refreshScrollCue,
      copyActiveSheetText,
      syncTextScale,
    };
  }

  // ---------------------------------------------------------------------------
  // 9. COLLAPSIBLE SINGLE-GLYPH BOTTOM INSTRUMENT DOCK
  //    (`#mobile-glyph-dock` + `#btn-mobile-dock-glyph`)
  // ---------------------------------------------------------------------------

  function buildDockSigilSvg() {
    return `
      <svg class="m-dock-sigil-svg" viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
        <circle cx="14" cy="14" r="10.2" fill="none" stroke="currentColor" stroke-width="0.95" opacity="0.72" />
        <circle cx="14" cy="14" r="6.1" fill="none" stroke="currentColor" stroke-width="0.7" stroke-dasharray="1.8 2.2" opacity="0.62" />
        <path d="M14 4.4 L15.4 12.6 L23.6 14 L15.4 15.4 L14 23.6 L12.6 15.4 L4.4 14 L12.6 12.6 Z" fill="currentColor" opacity="0.9" />
        <circle cx="14" cy="14" r="1.45" fill="var(--m-chalk-surface-solid, #050d15)" />
      </svg>
    `.trim();
  }

  function applyDockCollapsedState(_collapsed, { animate = false } = {}) {
    // Bottom dock stays always visible on mobile (no collapse circle tap required)
    uiState.dockCollapsed = false;
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("is-mobile-dock-collapsed");
    }
    if (els.dockGlyphBtn) {
      els.dockGlyphBtn.setAttribute("aria-expanded", "true");
    }
    if (animate && els.dockEl) {
      triggerChalkboardTwinkle(els.dockEl);
    }
    return true;
  }

  function expandDock() {
    return applyDockCollapsedState(false, { animate: true });
  }

  function collapseDock() {
    return applyDockCollapsedState(true, { animate: true });
  }

  function toggleDock() {
    return uiState.dockCollapsed ? expandDock() : collapseDock();
  }

  function mountCollapsibleDock({ dockEl, glyphBtnEl } = {}) {
    if (typeof document === "undefined") return null;
    const dock = dockEl || els.dockEl || document.getElementById("mobile-glyph-dock");
    if (!dock) return null;
    els.dockEl = dock;

    let glyphBtn = glyphBtnEl || els.dockGlyphBtn || document.getElementById("btn-mobile-dock-glyph");
    if (!glyphBtn) {
      glyphBtn = document.createElement("button");
      glyphBtn.id = "btn-mobile-dock-glyph";
      glyphBtn.type = "button";
      glyphBtn.className = "m-dock-sigil-btn";
      glyphBtn.setAttribute("aria-label", "Open celestial instruments");
      glyphBtn.setAttribute("aria-controls", "mobile-glyph-dock");
      glyphBtn.setAttribute("aria-expanded", "false");
      glyphBtn.title = "Open celestial instruments";
      glyphBtn.innerHTML = buildDockSigilSvg();
      const stageHost = dock.parentElement || document.getElementById("stage") || document.body;
      stageHost.appendChild(glyphBtn);
    } else if (!glyphBtn.querySelector("svg")) {
      glyphBtn.innerHTML = buildDockSigilSvg();
    }
    els.dockGlyphBtn = glyphBtn;

    let collapseBtn = dock.querySelector("[data-dock-action='collapse']");
    if (!collapseBtn) {
      collapseBtn = document.createElement("button");
      collapseBtn.type = "button";
      collapseBtn.className = "mobile-dock-btn mobile-dock-btn--collapse";
      collapseBtn.dataset.dockAction = "collapse";
      collapseBtn.setAttribute("aria-label", "Hide instrument dock");
      collapseBtn.title = "Tuck instruments into sigil";
      collapseBtn.innerHTML = `<span class="m-dock-collapse-x" aria-hidden="true">&times;</span><span class="mobile-dock-label">Hide</span>`;
      dock.appendChild(collapseBtn);
    }
    els.dockCollapseBtn = collapseBtn;

    if (!glyphBtn.dataset.mDockBound) {
      glyphBtn.dataset.mDockBound = "1";
      addTrackedListener(glyphBtn, "click", (e) => {
        e.stopPropagation();
        expandDock();
      });
    }

    if (!collapseBtn.dataset.mDockBound) {
      collapseBtn.dataset.mDockBound = "1";
      addTrackedListener(collapseBtn, "click", (e) => {
        e.stopPropagation();
        const sheet = document.getElementById("mobile-sheet");
        if (sheet && !sheet.hidden) {
          if (typeof deps.onCloseSheet === "function") {
            deps.onCloseSheet();
          } else {
            document.getElementById("btn-mobile-sheet-close")?.click?.();
          }
        }
        collapseDock();
      });
    }

    if (!dock.dataset.mPressBound) {
      dock.dataset.mPressBound = "1";
      let pressedDockBtn = null;
      const clearPressedDockBtn = () => {
        if (pressedDockBtn) {
          pressedDockBtn.classList.remove("is-pressed");
          pressedDockBtn = null;
        }
      };
      addTrackedListener(dock, "pointerdown", (e) => {
        const btn = e.target?.closest?.(".mobile-dock-btn");
        if (!btn) return;
        if (pressedDockBtn && pressedDockBtn !== btn) {
          pressedDockBtn.classList.remove("is-pressed");
        }
        pressedDockBtn = btn;
        btn.classList.add("is-pressed");
      });
      addTrackedListener(dock, "pointerup", clearPressedDockBtn);
      addTrackedListener(dock, "pointercancel", clearPressedDockBtn);
      addTrackedListener(dock, "pointerleave", clearPressedDockBtn);
    }

    applyDockCollapsedState(false, { animate: false });
    dockMounted = true;

    return {
      expandDock,
      collapseDock,
      toggleDock,
    };
  }

  // ---------------------------------------------------------------------------
  // 10. HORIZONTAL ALWAYS-ON TIMELINE SCRUBBER WITH INTEGRATED LOCATION & TIME
  //     (`#mobile-edge-timeline` + `#mobile-edge-timeline-panel`)
  // ---------------------------------------------------------------------------

  function renderEdgeTimelineSync() {
    const st = uiState.timelineState;
    const ctx = uiState.skyContext;
    const clampedFrac = clamp(toFiniteNumberOrNull(st.fraction) ?? 0.5, 0, 1);

    if (els.edgeTimelineBead && !els.edgeTimelineRail?.classList?.contains("is-scrubbing")) {
      // Left = 4% .. Right = 96% along the horizontal engraved Vernier hairline
      const pct = 4 + clampedFrac * 92;
      els.edgeTimelineBead.style.left = `${pct.toFixed(1)}%`;
      els.edgeTimelineBead.style.top = "50%";
    }
    if (els.edgeTimelineScrub) {
      els.edgeTimelineScrub.value = String(Math.round(clampedFrac * 1000));
    }
    const timeText = st.timeLabel || ctx.dateTimeLabel || "Live Sky";
    if (els.edgeTimelineTimeLabel) {
      els.edgeTimelineTimeLabel.textContent = timeText;
    }
    if (els.edgeTimelineScrubHint) {
      els.edgeTimelineScrubHint.textContent = timeText;
    }
    if (els.edgeTimelineLocBtn) {
      const isBirth = ctx.mode === "birth";
      const locText = ctx.locationLabel || (isBirth ? "Birth Place" : "Local Horizon");
      const textNode = els.edgeTimelineLocBtn.querySelector(".m-edge-loc-text");
      if (textNode) textNode.textContent = locText;
      els.edgeTimelineLocBtn.title = isBirth ? "Edit birth location & time" : "Change observation location";
    }
    if (els.edgeTimelineTimeBtn) {
      const textNode = els.edgeTimelineTimeBtn.querySelector(".m-edge-time-text");
      if (textNode && textNode.textContent !== timeText) {
        textNode.textContent = timeText;
      }
    }
    if (els.edgeTimelineMoonBtn) {
      const isBirth = ctx.mode === "birth";
      const hasMoon = !isBirth && Boolean(ctx.moon || ctx.moonSign);
      if (hasMoon) {
        const lunar = formatLunarPhaseGlyph(ctx.moon);
        const phaseName = lunar.label && lunar.label !== "Moon" ? lunar.label : "";
        const pctText = lunar.illumPct !== null ? `${lunar.illumPct}%` : "";
        const signText = ctx.moonSign ? String(ctx.moonSign).trim() : "";
        const compactMoonText = [phaseName, pctText, signText].filter(Boolean).join(" ");
        const nextMoonSig = `${lunar.label}|${pctText}|${signText}`;
        els.edgeTimelineMoonBtn.hidden = false;
        if (els.edgeTimelineMoonDot) els.edgeTimelineMoonDot.hidden = false;
        if (els.edgeTimelineMoonBtn.dataset.mMoonSig !== nextMoonSig) {
          els.edgeTimelineMoonBtn.dataset.mMoonSig = nextMoonSig;
          els.edgeTimelineMoonBtn.title = `Locate the Moon (${lunar.label}${pctText ? ` ${pctText}` : ""})`;
          els.edgeTimelineMoonBtn.innerHTML = `${lunar.svg}${compactMoonText ? `<span class="m-edge-moon-text">${escapeHtml(compactMoonText)}</span>` : ""}`;
        }
      } else {
        els.edgeTimelineMoonBtn.hidden = true;
        if (els.edgeTimelineMoonDot) els.edgeTimelineMoonDot.hidden = true;
      }
    }
    if (els.edgeTimelineSpanBtn) {
      const spanMatch = EDGE_TIMELINE_SPANS.find((s) => s.id === st.span);
      const nextSpanLabel = spanMatch ? spanMatch.label : "Now";
      if (els.edgeTimelineSpanBtn.textContent !== nextSpanLabel) {
        els.edgeTimelineSpanBtn.textContent = nextSpanLabel;
      }
      els.edgeTimelineSpanBtn.classList.toggle("is-active", uiState.edgeTimelineOpen);
      els.edgeTimelineSpanBtn.setAttribute("aria-expanded", uiState.edgeTimelineOpen ? "true" : "false");
    }
    const syncPlayEl = (btn) => {
      if (!btn) return;
      const isPlayingNow = Boolean(st.isPlaying);
      const nextIconState = isPlayingNow ? "playing" : "paused";
      btn.classList.toggle("is-playing", isPlayingNow);
      btn.setAttribute("aria-pressed", isPlayingNow ? "true" : "false");
      btn.setAttribute("aria-label", isPlayingNow ? "Pause sky motion" : "Play sky motion");
      // Guard innerHTML rewrite behind state change so live ticks NEVER detach the SVG target mid-tap on iOS WebKit!
      if (btn.dataset.mPlayIcon !== nextIconState) {
        btn.dataset.mPlayIcon = nextIconState;
        btn.innerHTML = isPlayingNow
          ? `<svg class="m-edge-play-svg" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="3.4" y="2.8" width="3" height="10.4" rx="0.6" fill="currentColor"/><rect x="9.6" y="2.8" width="3" height="10.4" rx="0.6" fill="currentColor"/></svg>`
          : `<svg class="m-edge-play-svg" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.2 2.6L13.2 8L4.2 13.4Z" fill="currentColor"/></svg>`;
      }
    };
    syncPlayEl(els.edgeTimelinePlayBtn);
    syncPlayEl(els.edgeTimelineInlinePlayBtn);

    if (els.edgeTimelinePanel) {
      els.edgeTimelinePanel.querySelectorAll("[data-m-tl-span]").forEach((btn) => {
        const isActive = btn.dataset.mTlSpan === st.span;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
    }
    if (els.edgeTimelineRail) {
      els.edgeTimelineRail.classList.toggle("is-open", uiState.edgeTimelineOpen);
      els.edgeTimelineRail.classList.toggle("is-playing", Boolean(st.isPlaying));
      els.edgeTimelineRail.setAttribute("aria-expanded", uiState.edgeTimelineOpen ? "true" : "false");
    }
  }

  function syncTimelineState({ span, isPlaying, timeLabel, fraction } = {}) {
    if (typeof span === "string" && span.trim()) {
      uiState.timelineState.span = span.trim().toLowerCase();
    }
    if (typeof isPlaying === "boolean") {
      uiState.timelineState.isPlaying = isPlaying;
    }
    if (typeof timeLabel === "string" && timeLabel.trim()) {
      uiState.timelineState.timeLabel = timeLabel.trim();
    }
    const parsedFrac = toFiniteNumberOrNull(fraction);
    if (parsedFrac !== null) {
      uiState.timelineState.fraction = clamp(parsedFrac, 0, 1);
    }
    renderEdgeTimelineSync();
    return { ...uiState.timelineState };
  }

  function openEdgeTimeline() {
    closeAllPopovers("edgeTimeline");
    uiState.edgeTimelineOpen = true;
    if (els.edgeTimelinePanel) {
      els.edgeTimelinePanel.hidden = false;
      els.edgeTimelinePanel.classList.add("is-open");
      triggerChalkboardTwinkle(els.edgeTimelinePanel);
    }
    renderEdgeTimelineSync();
    deps.onDrawerStateChange?.({ drawer: "timeline", open: true });
  }

  function closeEdgeTimeline() {
    const wasOpen = uiState.edgeTimelineOpen;
    uiState.edgeTimelineOpen = false;
    if (els.edgeTimelinePanel) {
      els.edgeTimelinePanel.classList.remove("is-open");
      els.edgeTimelinePanel.hidden = true;
    }
    renderEdgeTimelineSync();
    if (wasOpen) deps.onDrawerStateChange?.({ drawer: "timeline", open: false });
  }

  function toggleEdgeTimeline() {
    if (uiState.edgeTimelineOpen) closeEdgeTimeline();
    else openEdgeTimeline();
  }

  function buildEdgeTimelineTicksSvg() {
    const lines = [];
    for (let i = 0; i <= 16; i += 1) {
      const x = 10 + (i * 220) / 16;
      const isMajor = i % 4 === 0;
      const y1 = isMajor ? 2.5 : 5.5;
      const y2 = isMajor ? 13.5 : 10.5;
      lines.push(`<line x1="${x.toFixed(1)}" y1="${y1}" x2="${x.toFixed(1)}" y2="${y2}" class="${isMajor ? "m-edge-tick m-edge-tick--major" : "m-edge-tick"}" />`);
    }
    return `
      <svg class="m-edge-rail-svg" viewBox="0 0 240 16" preserveAspectRatio="none" aria-hidden="true">
        <line x1="8" y1="8" x2="232" y2="8" class="m-edge-rail-line" />
        ${lines.join("")}
      </svg>
    `.trim();
  }

  function mountEdgeTimeline({ railEl, panelEl } = {}) {
    if (typeof document === "undefined") return null;
    const stageHost = document.getElementById("stage") || document.body;

    let rail = railEl || els.edgeTimelineRail || document.getElementById("mobile-edge-timeline");
    if (!rail) {
      rail = document.createElement("div");
      rail.id = "mobile-edge-timeline";
      stageHost.appendChild(rail);
    }
    let panel = panelEl || els.edgeTimelinePanel || document.getElementById("mobile-edge-timeline-panel");
    if (!panel) {
      panel = document.createElement("aside");
      panel.id = "mobile-edge-timeline-panel";
      stageHost.appendChild(panel);
    }
    if (edgeTimelineMounted && els.edgeTimelineRail === rail && els.edgeTimelinePanel === panel) {
      renderEdgeTimelineSync();
      return { openEdgeTimeline, closeEdgeTimeline, toggleEdgeTimeline, syncTimelineState };
    }
    rail.classList.add("mobile-edge-timeline");
    rail.setAttribute("role", "region");
    rail.setAttribute("aria-label", "Location, Date, and Sky Timeline scrubber");
    rail.innerHTML = `
      <div class="m-edge-meta-bar m-edge-meta-bar--condensed">
        <button type="button" class="m-edge-loc-btn" data-m-edge-action="location" title="Change observation location">
          <span class="m-edge-loc-glyph" aria-hidden="true">&#x25CE;</span>
          <span class="m-edge-loc-text">${escapeHtml(uiState.skyContext.locationLabel || "Local Horizon")}</span>
        </button>
        <span class="m-edge-meta-dot" aria-hidden="true">&middot;</span>
        <button type="button" class="m-edge-time-btn m-edge-time-btn--serif" data-m-edge-action="toggle-panel" title="Open timeline spans &amp; playback">
          <span class="m-edge-time-text">${escapeHtml(uiState.timelineState.timeLabel || "Live Sky")}</span>
        </button>
        <span class="m-edge-meta-dot m-edge-moon-dot" aria-hidden="true" hidden>&middot;</span>
        <button type="button" class="m-edge-moon-btn" data-m-edge-action="locate-moon" aria-label="Locate the Moon on the sky" title="Locate the Moon" hidden></button>
      </div>
      <div class="m-edge-scrub-shell">
        <button type="button" class="m-edge-inline-play" data-m-edge-action="play" aria-pressed="false" aria-label="Play sky motion">&#x25B8;</button>
        <div class="m-edge-track" role="slider" tabindex="0" aria-label="Scrub sky time horizontally" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" title="Slide left or right to scrub sky time">
          ${buildEdgeTimelineTicksSvg()}
          <span class="m-edge-bead" aria-hidden="true"></span>
          <span class="m-edge-scrub-readout" aria-hidden="true">${escapeHtml(uiState.timelineState.timeLabel)}</span>
        </div>
        <button type="button" class="m-edge-span-pill" data-m-edge-action="span" aria-controls="mobile-edge-timeline-panel" aria-expanded="false" title="Choose timeline range">Now</button>
      </div>
    `;
    panel.classList.add("mobile-edge-timeline-panel");
    panel.hidden = !uiState.edgeTimelineOpen;
    panel.setAttribute("aria-label", "Sky Timeline");

    const spanButtonsHtml = EDGE_TIMELINE_SPANS.map(
      (sp) => `<button type="button" class="m-edge-span-btn" data-m-tl-span="${sp.id}" aria-pressed="${uiState.timelineState.span === sp.id ? "true" : "false"}">${escapeHtml(sp.label)}</button>`
    ).join("");

    panel.innerHTML = `
      <header class="m-edge-panel-head">
        <span class="m-edge-panel-kicker">TIMELINE</span>
        <span class="m-edge-time-label">${escapeHtml(uiState.timelineState.timeLabel)}</span>
        <button type="button" class="m-edge-close" data-m-edge-close aria-label="Close Sky Timeline">&times;</button>
      </header>
      <div class="m-edge-span-row" role="group" aria-label="Timeline horizon">
        ${spanButtonsHtml}
      </div>
      <div class="m-edge-scrub-row">
        <button type="button" class="m-edge-play-btn" data-m-edge-play aria-pressed="false" aria-label="Play sky motion">&#x25B8;</button>
        <input type="range" class="m-edge-scrub-range" min="0" max="1000" step="1" value="500" aria-label="Scrub sky time" />
      </div>
    `;

    els.edgeTimelineRail = rail;
    els.edgeTimelineTrack = rail.querySelector(".m-edge-track");
    els.edgeTimelineLocBtn = rail.querySelector(".m-edge-loc-btn");
    els.edgeTimelineTimeBtn = rail.querySelector(".m-edge-time-btn");
    els.edgeTimelineMoonDot = rail.querySelector(".m-edge-moon-dot");
    els.edgeTimelineMoonBtn = rail.querySelector(".m-edge-moon-btn");
    els.edgeTimelineSpanBtn = rail.querySelector(".m-edge-span-pill");
    els.edgeTimelineInlinePlayBtn = rail.querySelector(".m-edge-inline-play");
    els.edgeTimelinePanel = panel;
    els.edgeTimelineBead = rail.querySelector(".m-edge-bead");
    els.edgeTimelineScrubHint = rail.querySelector(".m-edge-scrub-readout");
    els.edgeTimelineScrub = panel.querySelector(".m-edge-scrub-range");
    els.edgeTimelinePlayBtn = panel.querySelector("[data-m-edge-play]");
    els.edgeTimelineTimeLabel = panel.querySelector(".m-edge-time-label");

    const applyEdgeScrubFraction = (rawFrac) => {
      const frac = clamp(rawFrac, 0, 1);
      uiState.timelineState.fraction = frac;
      if (els.edgeTimelineBead) {
        els.edgeTimelineBead.style.left = `${(4 + frac * 92).toFixed(1)}%`;
        els.edgeTimelineBead.style.top = "50%";
      }
      if (els.edgeTimelineTrack) {
        els.edgeTimelineTrack.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
      }
      if (els.edgeTimelineScrub) {
        els.edgeTimelineScrub.value = String(Math.round(frac * 1000));
      }
      if (typeof deps.onScrubFraction === "function") {
        deps.onScrubFraction(frac);
      } else {
        const fallbackRange = document.querySelector(".chronometer-bar input[type='range'], #time-scrubber");
        if (fallbackRange) {
          const minV = toFiniteNumberOrNull(fallbackRange.min) ?? 0;
          const maxV = toFiniteNumberOrNull(fallbackRange.max) ?? 100;
          fallbackRange.value = String(minV + frac * (maxV - minV));
          fallbackRange.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    };

    if (!rail.dataset.mTlBound) {
      rail.dataset.mTlBound = "1";

      const invokeEdgeAction = (act) => {
        if (act === "location") {
          if (uiState.skyContext.mode === "birth" && typeof deps.onOpenBirthEditor === "function") {
            deps.onOpenBirthEditor();
          } else {
            deps.onOpenLocationPicker?.();
          }
        } else if (act === "locate-moon") {
          deps.onLocateMoon?.();
        } else if (act === "play") {
          const wasPlaying = Boolean(uiState.timelineState.isPlaying);
          if (typeof deps.onTogglePlay === "function") {
            deps.onTogglePlay();
            // Instant visual toggle if host did not synchronously call syncTimelineState
            if (Boolean(uiState.timelineState.isPlaying) === wasPlaying) {
              syncTimelineState({ isPlaying: !wasPlaying });
            }
          } else {
            const fallbackPlay = document.getElementById("btn-play-pause");
            if (fallbackPlay) fallbackPlay.click();
            syncTimelineState({ isPlaying: !wasPlaying });
          }
        } else if (act === "toggle-panel" || act === "span") {
          toggleEdgeTimeline();
        }
      };

      // Crisp 1-tap iOS WebKit action handling on Play, Span, Location, Date & Moon controls:
      // activates reliably on pointerup (<= 14px slop) and deduplicates the trailing synthetic click
      // so zero taps are swallowed or double-toggled!
      let activeActionTap = null;
      addTrackedListener(rail, "pointerdown", (e) => {
        const actionBtn = e.target?.closest?.(".m-edge-loc-btn, [data-m-edge-action]");
        if (!actionBtn) return;
        e.stopPropagation();
        activeActionTap = {
          btn: actionBtn,
          act: actionBtn.dataset.mEdgeAction || "location",
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
        };
      });

      addTrackedListener(rail, "pointerup", (e) => {
        if (!activeActionTap || e.pointerId !== activeActionTap.pointerId) return;
        const tap = activeActionTap;
        activeActionTap = null;
        e.stopPropagation();
        const movedPx = Math.hypot((e.clientX ?? tap.startX) - tap.startX, (e.clientY ?? tap.startY) - tap.startY);
        if (movedPx > 14) return;
        // Arm deterministic single-use click suppression BEFORE invoking the action so
        // even a slow handler under 4x-6x CPU throttling can NEVER expire and double-toggle!
        tap.btn._mSuppressNextClick = true;
        if (tap.btn._mSuppressClickTimer) clearTimeout(tap.btn._mSuppressClickTimer);
        invokeEdgeAction(tap.act);
        tap.btn._mLastPtrActAt = typeof performance !== "undefined" ? performance.now() : Date.now();
        tap.btn._mSuppressClickTimer = setTimeout(() => {
          tap.btn._mSuppressNextClick = false;
          tap.btn._mSuppressClickTimer = null;
        }, 1500);
      });

      addTrackedListener(rail, "pointercancel", (e) => {
        if (activeActionTap && (e.pointerId == null || e.pointerId === activeActionTap.pointerId)) {
          activeActionTap = null;
        }
      });

      addTrackedListener(rail, "click", (e) => {
        const actionBtn = e.target?.closest?.("[data-m-edge-action]");
        if (!actionBtn) return;
        e.stopPropagation();
        if (actionBtn._mSuppressNextClick) {
          actionBtn._mSuppressNextClick = false;
          if (actionBtn._mSuppressClickTimer) {
            clearTimeout(actionBtn._mSuppressClickTimer);
            actionBtn._mSuppressClickTimer = null;
          }
          return;
        }
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (actionBtn._mLastPtrActAt && (now - actionBtn._mLastPtrActAt) < 420) {
          return;
        }
        invokeEdgeAction(actionBtn.dataset.mEdgeAction);
      });

      const track = els.edgeTimelineTrack || rail;
      const scrubShell = rail.querySelector(".m-edge-scrub-shell") || track;
      let scrubActive = false;
      let scrubMoved = false;
      let scrubPointerId = null;
      let scrubStartX = 0;

      const fracFromClientX = (clientX) => {
        const rect = track.getBoundingClientRect();
        const pad = Math.max(6, rect.width * 0.04);
        const spanPx = Math.max(12, rect.width - pad * 2);
        return clamp((clientX - rect.left - pad) / spanPx, 0, 1);
      };

      // Bind scrubbing to `.m-edge-scrub-shell` EXCLUDING Play & Span buttons so tapping
      // Play or Span on iOS WebKit is NEVER swallowed, delayed, or captured by scrubbing!
      addTrackedListener(scrubShell, "pointerdown", (e) => {
        if (e.target?.closest?.("[data-m-edge-action], .m-edge-inline-play, .m-edge-span-pill")) {
          return;
        }
        e.stopPropagation();
        scrubActive = true;
        scrubMoved = false;
        scrubPointerId = e.pointerId;
        scrubStartX = e.clientX;
        try { scrubShell.setPointerCapture(e.pointerId); } catch {}
        rail.classList.add("is-scrubbing");
        deps.onScrubStart?.();
        applyEdgeScrubFraction(fracFromClientX(e.clientX));
      });

      addTrackedListener(scrubShell, "pointermove", (e) => {
        if (!scrubActive || e.pointerId !== scrubPointerId) return;
        e.stopPropagation();
        if (!scrubMoved && Math.abs(e.clientX - scrubStartX) >= 3) {
          scrubMoved = true;
        }
        e.preventDefault();
        applyEdgeScrubFraction(fracFromClientX(e.clientX));
      });

      const endEdgeScrub = (e) => {
        if (!scrubActive || e.pointerId !== scrubPointerId) return;
        e.stopPropagation();
        scrubActive = false;
        scrubPointerId = null;
        rail.classList.remove("is-scrubbing");
        try { scrubShell.releasePointerCapture(e.pointerId); } catch {}
        deps.onScrubEnd?.();
      };

      addTrackedListener(scrubShell, "pointerup", endEdgeScrub);
      addTrackedListener(scrubShell, "pointercancel", endEdgeScrub);

      let wheelScrubTimer = null;
      addTrackedListener(scrubShell, "wheel", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!wheelScrubTimer) deps.onScrubStart?.();
        clearTimeout(wheelScrubTimer);
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const step = clamp(delta * 0.0012, -0.08, 0.08);
        applyEdgeScrubFraction((toFiniteNumberOrNull(uiState.timelineState.fraction) ?? 0.5) + step);
        wheelScrubTimer = setTimeout(() => {
          wheelScrubTimer = null;
          deps.onScrubEnd?.();
        }, 260);
      }, { passive: false });
    }

    if (!panel.dataset.mTlBound) {
      panel.dataset.mTlBound = "1";
      addTrackedListener(panel, "pointerdown", (e) => e.stopPropagation());
      addTrackedListener(panel, "click", (e) => {
        e.stopPropagation();
        if (e.target?.closest?.("[data-m-edge-close]")) {
          closeEdgeTimeline();
          return;
        }
        const playBtn = e.target?.closest?.("[data-m-edge-play]");
        if (playBtn) {
          if (typeof deps.onTogglePlay === "function") {
            deps.onTogglePlay();
          } else {
            const fallbackPlay = document.getElementById("btn-play-pause");
            if (fallbackPlay) fallbackPlay.click();
            syncTimelineState({ isPlaying: !uiState.timelineState.isPlaying });
          }
          return;
        }
        const spanBtn = e.target?.closest?.("[data-m-tl-span]");
        if (spanBtn) {
          const span = spanBtn.dataset.mTlSpan;
          syncTimelineState({ span, ...(span === "now" ? { fraction: 0.5, timeLabel: "Live Sky" } : {}) });
          if (span === "now") {
            if (typeof deps.onJumpNow === "function") deps.onJumpNow();
            else document.getElementById("btn-time-now")?.click?.();
          } else if (typeof deps.onSelectTimelineSpan === "function") {
            deps.onSelectTimelineSpan(span);
          } else {
            const fallbackSpan = document.querySelector(`[data-time-span="${span}"], [data-span="${span}"]`);
            fallbackSpan?.click?.();
          }
        }
      });
    }

    if (els.edgeTimelineScrub && !els.edgeTimelineScrub.dataset.mTlBound) {
      els.edgeTimelineScrub.dataset.mTlBound = "1";
      addTrackedListener(els.edgeTimelineScrub, "input", (e) => {
        const raw = toFiniteNumberOrNull(e.target?.value);
        if (raw === null) return;
        const frac = clamp(raw / 1000, 0, 1);
        uiState.timelineState.fraction = frac;
        if (els.edgeTimelineBead) {
          els.edgeTimelineBead.style.left = `${(4 + frac * 92).toFixed(1)}%`;
          els.edgeTimelineBead.style.top = "50%";
        }
        if (typeof deps.onScrubFraction === "function") {
          deps.onScrubFraction(frac);
        } else {
          const fallbackRange = document.querySelector(".chronometer-bar input[type='range'], #time-scrubber");
          if (fallbackRange) {
            const minV = toFiniteNumberOrNull(fallbackRange.min) ?? 0;
            const maxV = toFiniteNumberOrNull(fallbackRange.max) ?? 100;
            fallbackRange.value = String(minV + frac * (maxV - minV));
            fallbackRange.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }
      });
    }

    if (!edgeTimelineMounted) {
      addTrackedListener(document, "pointerdown", (e) => {
        if (
          uiState.edgeTimelineOpen &&
          els.edgeTimelinePanel &&
          !els.edgeTimelinePanel.contains(e.target) &&
          (!els.edgeTimelineRail || !els.edgeTimelineRail.contains(e.target))
        ) {
          closeEdgeTimeline();
        }
      });
    }

    edgeTimelineMounted = true;
    renderEdgeTimelineSync();
    renderTopChalkboardReadout();

    return {
      openEdgeTimeline,
      closeEdgeTimeline,
      toggleEdgeTimeline,
      syncTimelineState,
    };
  }

  // ---------------------------------------------------------------------------
  // 11. BROWSABLE "SOURCES & LINEAGE" CHALKBOARD VIEW (`#mobile-sources-drawer`)
  // ---------------------------------------------------------------------------

  function formatCitationEra(year) {
    const y = toFiniteNumberOrNull(year);
    if (y === null) return "";
    if (y <= 500) return `c. ${Math.round(y)} CE`;
    return String(Math.round(y));
  }

  function sanitizeUserFacingScope(rawScope) {
    return String(rawScope || "")
      .replace(/\bin\s+heavens\/src\/ephemeris\/ephemeris\.js\b/gi, "in the built-in analytical ephemeris")
      .replace(/\bin\s+heavens\/data\/sky_meta\.json\b/gi, "in the built-in IAU sky catalog")
      .replace(/\bin\s+heavens\/src\/data\/sky-events-catalog\.js\b/gi, "in the built-in meteor shower calendar")
      .replace(/\bin\s+sky-events-catalog\.js\b/gi, "in the built-in meteor shower calendar")
      .replace(/\bheavens\/[A-Za-z0-9_./-]+\.(?:js|mjs|json)\b/gi, "the built-in astronomy engine");
  }

  function renderCitationEntryHtml(citation) {
    if (!citation) return "";
    const era = formatCitationEra(citation.year);
    const cleanScope = sanitizeUserFacingScope(citation.verifiedScope);
    return `
      <article class="m-source-entry">
        <div class="m-source-top">
          <strong class="m-source-author">${escapeHtml(citation.author)}</strong>
          ${era ? `<span class="m-source-era">${escapeHtml(era)}</span>` : ""}
        </div>
        <div class="m-source-work">${escapeHtml(citation.title)}</div>
        <p class="m-source-scope">${escapeHtml(cleanScope)}</p>
        <details class="m-source-more">
          <summary>Principles</summary>
          <p class="m-source-principles">${escapeHtml(citation.principlesSummary)}</p>
        </details>
      </article>
    `;
  }

  function buildSourcesDrawerMarkup() {
    const astroEntries = ASTRONOMY_CITATION_IDS
      .map((id) => SOURCE_CITATIONS[id])
      .filter(Boolean)
      .map(renderCitationEntryHtml)
      .join("");

    const lineageEntries = ASTROLOGY_LINEAGE_CITATION_IDS
      .map((id) => SOURCE_CITATIONS[id])
      .filter(Boolean)
      .map(renderCitationEntryHtml)
      .join("");

    const studyItems = OWNER_EBOOK_WISHLIST.map(
      (book) => `
        <li class="m-study-item">
          <div class="m-study-head">
            <strong class="m-study-title">${escapeHtml(book.title)}</strong>
            <span class="m-study-author">${escapeHtml(book.author)}</span>
          </div>
          <div class="m-study-cat">${escapeHtml(book.category)}</div>
          <p class="m-study-why">${escapeHtml(book.whyUseful)}</p>
        </li>
      `
    ).join("");

    return `
      <header class="m-sources-head">
        <span class="m-sources-heading">SOURCES &amp; LINEAGE</span>
        <button type="button" class="m-sources-close" data-m-sources-close aria-label="Close Sources and Lineage">&times;</button>
      </header>
      <div class="m-sources-scroll">
        <p class="m-sources-intro">Positional astronomy computed directly from published standards; astrological synthesis grounded in classical and modern lineage.</p>
        <section class="m-sources-group" aria-label="Positional Astronomy and Ephemeris">
          <h3 class="m-sources-group-title">Positional Astronomy &amp; Ephemeris</h3>
          ${astroEntries}
        </section>
        <section class="m-sources-group" aria-label="Classical and Modern Astrological Lineage">
          <h3 class="m-sources-group-title">Classical &amp; Modern Astrological Lineage</h3>
          ${lineageEntries}
        </section>
        <details class="m-sources-wishlist">
          <summary class="m-sources-wishlist-summary">Study Library (${OWNER_EBOOK_WISHLIST.length} Reference Texts)</summary>
          <ul class="m-study-list">${studyItems}</ul>
        </details>
      </div>
      <div class="m-sources-scroll-hint" aria-hidden="true">&darr; Scroll for Classical Lineage &amp; Study Library</div>
    `;
  }

  function openSourcesDrawer() {
    if (!sourcesDrawerMounted && typeof document !== "undefined") {
      mountSourcesDrawer();
    }
    closeAllPopovers("sources");
    uiState.sourcesOpen = true;
    if (els.sourcesDrawer) {
      els.sourcesDrawer.hidden = false;
      els.sourcesDrawer.classList.add("is-open");
      triggerChalkboardTwinkle(els.sourcesDrawer);
    }
    if (els.sourcesTrigger) {
      els.sourcesTrigger.classList.add("is-active");
      els.sourcesTrigger.setAttribute("aria-expanded", "true");
    }
    if (els.sourcesBtn && els.sourcesBtn !== els.sourcesTrigger) {
      els.sourcesBtn.classList.add("is-active");
      els.sourcesBtn.setAttribute("aria-expanded", "true");
    }
    deps.onDrawerStateChange?.({ drawer: "sources", open: true });
  }

  function closeSourcesDrawer() {
    const wasOpen = uiState.sourcesOpen;
    uiState.sourcesOpen = false;
    if (els.sourcesDrawer) {
      els.sourcesDrawer.classList.remove("is-open");
      els.sourcesDrawer.hidden = true;
    }
    if (els.sourcesTrigger) {
      els.sourcesTrigger.classList.remove("is-active");
      els.sourcesTrigger.setAttribute("aria-expanded", "false");
    }
    if (els.sourcesBtn && els.sourcesBtn !== els.sourcesTrigger) {
      els.sourcesBtn.classList.remove("is-active");
      els.sourcesBtn.setAttribute("aria-expanded", "false");
    }
    if (wasOpen) deps.onDrawerStateChange?.({ drawer: "sources", open: false });
  }

  function mountSourcesDrawer({ triggerEl, drawerEl } = {}) {
    if (typeof document === "undefined") return null;
    const stageHost = document.getElementById("stage") || document.body;

    if (triggerEl) {
      els.sourcesTrigger = triggerEl;
      if (!triggerEl.dataset.mSourcesBound) {
        triggerEl.dataset.mSourcesBound = "1";
        addTrackedListener(triggerEl, "click", (e) => {
          e.stopPropagation();
          if (uiState.sourcesOpen) closeSourcesDrawer();
          else openSourcesDrawer();
        });
      }
    }

    let drawer = drawerEl || els.sourcesDrawer || document.getElementById("mobile-sources-drawer");
    if (!drawer) {
      drawer = document.createElement("aside");
      drawer.id = "mobile-sources-drawer";
      stageHost.appendChild(drawer);
    }
    if (sourcesDrawerMounted && els.sourcesDrawer === drawer) {
      return { openSourcesDrawer, closeSourcesDrawer };
    }
    drawer.classList.add("mobile-sources-drawer");
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-label", "Sources and Lineage");
    drawer.hidden = !uiState.sourcesOpen;
    drawer.innerHTML = buildSourcesDrawerMarkup();
    els.sourcesDrawer = drawer;

    if (!drawer.dataset.mSourcesBound) {
      drawer.dataset.mSourcesBound = "1";
      addTrackedListener(drawer, "pointerdown", (e) => e.stopPropagation());
      addTrackedListener(drawer, "click", (e) => {
        e.stopPropagation();
        if (e.target?.closest?.("[data-m-sources-close]")) {
          closeSourcesDrawer();
        }
      });
    }

    if (!sourcesDrawerMounted) {
      addTrackedListener(document, "pointerdown", (e) => {
        if (
          uiState.sourcesOpen &&
          els.sourcesDrawer &&
          !els.sourcesDrawer.contains(e.target) &&
          (!els.sourcesTrigger || !els.sourcesTrigger.contains(e.target)) &&
          (!els.sourcesBtn || !els.sourcesBtn.contains(e.target))
        ) {
          closeSourcesDrawer();
        }
      });
    }

    sourcesDrawerMounted = true;

    return {
      openSourcesDrawer,
      closeSourcesDrawer,
    };
  }

  // ---------------------------------------------------------------------------
  // 12. FIRST-TIME MOBILE GEOLOCATION PROMPT (`#mobile-geo-prompt`)
  // ---------------------------------------------------------------------------

  function readGeoPromptStatus() {
    try {
      return storage?.getItem?.(GEO_PROMPT_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  }

  function writeGeoPromptStatus(status) {
    try {
      storage?.setItem?.(GEO_PROMPT_STORAGE_KEY, String(status));
    } catch {}
  }

  function dismissGeoPrompt({ remember = true, status = "dismissed" } = {}) {
    if (remember) writeGeoPromptStatus(status);
    if (els.geoPrompt) {
      els.geoPrompt.hidden = true;
      els.geoPrompt.classList.remove("is-open", "is-locating");
    }
  }

  function maybeShowGeoPrompt({ force = false } = {}) {
    if (!els.geoPrompt) return false;
    if (!force && readGeoPromptStatus()) return false;
    if (typeof navigator !== "undefined" && !navigator.geolocation) return false;
    els.geoPrompt.hidden = false;
    els.geoPrompt.classList.add("is-open");
    triggerChalkboardTwinkle(els.geoPrompt);
    return true;
  }

  function mountGeoPrompt(el) {
    if (!el || typeof document === "undefined") return null;
    els.geoPrompt = el;
    el.classList.add("mobile-geo-prompt");
    el.hidden = true;
    el.innerHTML = `
      <div class="m-geo-copy">
        <span class="m-geo-glyph" aria-hidden="true">&#x25CE;</span>
        <div class="m-geo-copy-stack">
          <span class="m-geo-kicker">Local Horizon</span>
          <span class="m-geo-text">Align today&rsquo;s sky directly over your coordinates?</span>
        </div>
      </div>
      <div class="m-geo-actions">
        <button type="button" class="m-geo-btn m-geo-btn--primary" data-m-geo="allow">Use My Sky</button>
        <button type="button" class="m-geo-btn" data-m-geo="city">Choose City</button>
        <button type="button" class="m-geo-btn m-geo-btn--muted" data-m-geo="dismiss" aria-label="Not now">Not Now</button>
      </div>
    `;
    if (!el.dataset.mGeoBound) {
      el.dataset.mGeoBound = "1";
      addTrackedListener(el, "pointerdown", (e) => {
        if (e.target?.closest?.(".m-geo-btn, [data-m-geo]")) {
          e.stopPropagation();
        }
      });
      addTrackedListener(el, "click", async (e) => {
        const btn = e.target?.closest?.("[data-m-geo]");
        if (!btn) return;
        e.stopPropagation();
        const act = btn.dataset.mGeo;
        if (act === "dismiss") {
          dismissGeoPrompt({ remember: true, status: "dismissed" });
          return;
        }
        if (act === "city") {
          dismissGeoPrompt({ remember: true, status: "manual" });
          deps.onOpenLocationPicker?.();
          return;
        }
        if (act === "allow") {
          const allowBtn = el.querySelector("[data-m-geo='allow']");
          const origLabel = allowBtn?.textContent || "Use My Sky";
          el.classList.add("is-locating");
          if (allowBtn) {
            allowBtn.disabled = true;
            allowBtn.textContent = "Locating\u2026";
          }
          try {
            const ok = await deps.onRequestGeolocation?.();
            dismissGeoPrompt({ remember: true, status: ok ? "granted" : "failed" });
          } catch {
            if (allowBtn) {
              allowBtn.disabled = false;
              allowBtn.textContent = origLabel;
            }
            dismissGeoPrompt({ remember: true, status: "denied" });
          }
        }
      });
    }
    return { maybeShowGeoPrompt, dismissGeoPrompt };
  }

  // State-Bus integration: mirror mode, persona, theme, veil, layers, observer & compass updates!
  if (stateBus && typeof stateBus.subscribe === "function") {
    const unsubBus = stateBus.subscribe((busState) => {
      if (!busState) return;
      const isBirth = busState.activeMode === "birth";
      const nextMode = isBirth ? "birth" : "local";
      const layers = busState.layers || null;
      const livePlanetsOn = layers
        ? (isBirth ? Boolean(layers.showCyanMarkers) : Boolean(layers.showMyAspectsOnSky && layers.showCyanMarkers))
        : uiState.showLivePlanets;
      const natalGoldOn = layers
        ? Boolean(layers.showMyAspectsOnSky && layers.showGoldMarkers)
        : uiState.showNatalGold;
      const aspectsOn = layers
        ? Boolean(layers.showMyAspectsOnSky && layers.showAspectBeams)
        : uiState.showAspects;

      const viewPatch = {};
      if (busState.theme && uiState.presetId !== busState.theme) {
        viewPatch.presetId = busState.theme;
      }
      if (busState.veil) {
        const normVeil = normalizeVeilId(busState.veil);
        if (uiState.skyVeil !== normVeil) viewPatch.skyVeil = normVeil;
      }
      if (livePlanetsOn !== uiState.showLivePlanets) viewPatch.showLivePlanets = livePlanetsOn;
      if (natalGoldOn !== uiState.showNatalGold) viewPatch.showNatalGold = natalGoldOn;
      if (aspectsOn !== uiState.showAspects) viewPatch.showAspects = aspectsOn;
      if (Object.keys(viewPatch).length > 0) {
        syncViewState(viewPatch);
      }

      const ctxPatch = {};
      if (busState.activeMode && uiState.mode !== nextMode) {
        ctxPatch.mode = nextMode;
      }
      if (busState.activeProfile && typeof busState.activeProfile === "object") {
        const prof = busState.activeProfile;
        const isSample = Boolean(prof.isSample);
        if (uiState.skyContext.isSampleBirth !== isSample) {
          ctxPatch.isSampleBirth = isSample;
        }
        const firstName = isSample ? "" : String(prof.firstName || "").trim();
        const dateStr = isSample ? "" : String(prof.dateStr || "").trim();
        const cityLabel = isSample ? "" : String(prof.label || prof.locationName || "").trim();
        const isTimeUnknown = Boolean(prof.timeUnknown === true || busState.surfaces?.sidePanel?.timeUnknown === true);
        // Canonical format matching app.js formatBirthContextLabel({ includeTime: false }) — zero tick oscillation!
        const birthLabel = isSample
          ? ""
          : [firstName, dateStr, isTimeUnknown ? "Noon Chart" : "", cityLabel].filter(Boolean).join(" \u00b7 ");
        if (uiState.skyContext.birthLabel !== birthLabel) {
          ctxPatch.birthLabel = birthLabel;
        }
        if (uiState.skyContext.timeUnknown !== isTimeUnknown) {
          ctxPatch.timeUnknown = isTimeUnknown;
        }
        if (isBirth && !isSample && cityLabel && uiState.skyContext.locationLabel !== cityLabel) {
          ctxPatch.locationLabel = cityLabel;
        }
      }
      if (!isBirth && busState.observer && typeof busState.observer === "object") {
        const obsLabel = String(busState.observer.label || busState.observer.locationName || "").trim();
        if (obsLabel && uiState.skyContext.locationLabel !== obsLabel) {
          ctxPatch.locationLabel = obsLabel;
        }
      }
      if (Object.keys(ctxPatch).length > 0) {
        syncSkyContext(ctxPatch);
      }

      if (busState.compassState && typeof busState.compassState.active === "boolean") {
        if (uiState.compassActive !== busState.compassState.active) {
          setCompassActive(busState.compassState.active);
        }
      }
    });
    cleanupFns.push(unsubBus);
  }

  function destroy() {
    if (copyFeedbackTimer) {
      clearTimeout(copyFeedbackTimer);
      copyFeedbackTimer = null;
    }
    if (scrollCueRafId && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scrollCueRafId);
      scrollCueRafId = 0;
    }
    while (cleanupFns.length > 0) {
      const fn = cleanupFns.pop();
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    }
  }

  return {
    // Mount methods
    mountViewOrb,
    mountTopChalkboardReadout,
    mountFocusWhisper,
    mountGeoPrompt,
    mountStageBar,
    mountCompassStage,
    mountHorizonCollarHud,
    mountSavedMoments,
    mountUndoButton,
    mountLogMenu,
    mountSheetEnhancements,
    mountCollapsibleDock,
    mountEdgeTimeline,
    mountSourcesDrawer,

    // Sync & control API
    triggerChalkboardTwinkle,
    syncViewState,
    syncSkyContext,
    syncFocusContext,
    syncTextScale,
    syncTimelineState,
    updateCompassMeasurement,
    setCompassActive,
    syncApertureCollar,
    recordUndoSnapshot,
    triggerUndo,
    expandDock,
    collapseDock,
    toggleDock,
    openOrbitalView,
    closeOrbitalView,
    openSavedMoments,
    closeSavedMoments,
    refreshSavedMoments: renderSavedMomentsList,
    openLogMenu,
    closeLogMenu,
    openSourcesDrawer,
    closeSourcesDrawer,
    openEdgeTimeline,
    closeEdgeTimeline,
    toggleEdgeTimeline,
    setTextDialOpen,
    clearSkyKeySearch,
    refreshSkyKeySearchResults,
    maybeShowGeoPrompt,
    dismissGeoPrompt,
    closeAllPopovers,
    refreshScrollCue,
    destroy,

    // Introspection for tests / diagnostics
    undoStack,
  };
}
