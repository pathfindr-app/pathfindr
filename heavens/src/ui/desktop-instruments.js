/**
 * Map of the Heavens — Dedicated Desktop Chalkboard Instrument Architecture
 * =========================================================================
 * Pure ES module managing the 4 cohesive Desktop (>= 1040px) chalkboard instruments:
 *   1. Synth "One-Knob" Circular Orbital View & Theme Instrument (`#view-orb-instrument`)
 *   2. Sculpted Brass Compass Trigger & Right-Side Dynamic Compass Stage (`#desktop-compass-orb`, `#compass-dynamic-stage`)
 *   3. Minimal Saved Moments / Keepsake Drawer (`#saved-moments-trigger`, `#saved-moments-drawer`)
 *   4. Persistent Foundational Sky Context Strip (`#sky-context-strip`)
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 1: Real catalog/ephemeris data provenance only.
 *   - Law 2: `toFiniteNumberOrNull` on every nullable numeric astro/sky field (zero null->0 coercion).
 *   - Law 3: Strict Astronomy vs. Astrology separation — constellations, stars, and generic sky
 *            points NEVER receive ecliptic aspect badges or Δλ aspect readouts.
 *   - Law 4: Single deterministic engine (`compass-engine.js`) — zero duplicated aspect tables or math.
 */

import {
  evaluateCompassMeasurement,
  evaluateCompassAnchor,
  findIauConstellationForJ2000Vec,
  j2000VecToEquatorial,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
  computeGreatCircleSepDeg,
} from "../ephemeris/compass-engine.js";
import {
  TEXT_SCALE_PRESETS,
  clampTextScale,
  resolveTextScalePreset,
  createTextScaleController,
} from "./text-scale.js";
import {
  PLANET_GLYPHS,
  normalizeCanonicalBodyName,
  renderPlanetMedallionSvg,
} from "../data/celestial-tokens.js";
import { svgSkyVeilGlyph, svgUiGlyph } from "./esoteric-glyphs.js";
import { getDigitalDisplayPrice } from "./entitlements.js";

export const SAVED_MOMENTS_KEY = "pathfindr.heavens.savedMoments.v1";

/**
 * Curated 4 Hero Themes (front & center on the Primary Orbital Arc)
 * followed by all 6 remaining Antique & Cosmic Themes (unfolded via "All 10").
 */
export const HERO_THEME_IDS = Object.freeze([
  "ASA_SMITH_1850",
  "ROSE_AMETHYST",
  "GILDED_OBSIDIAN",
  "AHSOKA_HOLO",
]);

export const DESKTOP_THEME_CATALOG = Object.freeze([
  Object.freeze({
    id: "ASA_SMITH_1850",
    label: "Archival",
    fullLabel: "Archival 1850",
    sealClass: "theme-seal--archival",
    hero: true,
    swatch: Object.freeze(["#f5ebd4", "#c8b387", "#6f5d3e"]),
  }),
  Object.freeze({
    id: "ROSE_AMETHYST",
    label: "Rose",
    fullLabel: "Archival Rose",
    sealClass: "theme-seal--rose",
    hero: true,
    swatch: Object.freeze(["#f8dce7", "#a97389", "#5b3746"]),
  }),
  Object.freeze({
    id: "GILDED_OBSIDIAN",
    label: "Gilded",
    fullLabel: "Gilded Obsidian",
    sealClass: "theme-seal--obsidian",
    hero: true,
    swatch: Object.freeze(["#f8d77f", "#8f6c28", "#110f0c"]),
  }),
  Object.freeze({
    id: "AHSOKA_HOLO",
    label: "Indigo",
    fullLabel: "Indigo Holo",
    sealClass: "theme-seal--indigo",
    hero: true,
    swatch: Object.freeze(["#7ceeff", "#143652", "#040b11"]),
  }),
  Object.freeze({
    id: "ARCHIVAL_SUN",
    label: "Sun",
    fullLabel: "Archival Sun",
    sealClass: "theme-seal--sun",
    hero: false,
    swatch: Object.freeze(["#fffbe0", "#edd97e", "#b89c42"]),
  }),
  Object.freeze({
    id: "DUNE_TAROT",
    label: "Dune",
    fullLabel: "Dune Tarot",
    sealClass: "theme-seal--dune",
    hero: false,
    swatch: Object.freeze(["#ffe3a3", "#c97c2c", "#241308"]),
  }),
  Object.freeze({
    id: "CELESTIAL_EMERALD",
    label: "Emerald",
    fullLabel: "Celestial Emerald",
    sealClass: "theme-seal--emerald",
    hero: false,
    swatch: Object.freeze(["#dff2e8", "#6ba88e", "#3f6e5b"]),
  }),
  Object.freeze({
    id: "CELESTIAL_SKY",
    label: "Sky",
    fullLabel: "Archival Sky",
    sealClass: "theme-seal--sky",
    hero: false,
    swatch: Object.freeze(["#eef8ff", "#74b4dc", "#315f82"]),
  }),
  Object.freeze({
    id: "COSMIC_ROSE",
    label: "Orchid",
    fullLabel: "Cosmic Orchid",
    sealClass: "theme-seal--cosmic-rose",
    hero: false,
    swatch: Object.freeze(["#fff8fc", "#c46bb2", "#311531"]),
  }),
  Object.freeze({
    id: "COSMIC_EMERALD",
    label: "Jade",
    fullLabel: "Cosmic Jade",
    sealClass: "theme-seal--cosmic-emerald",
    hero: false,
    swatch: Object.freeze(["#8ff5d4", "#166a50", "#051610"]),
  }),
]);

const THEME_BY_ID = new Map(DESKTOP_THEME_CATALOG.map((t) => [t.id, t]));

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
  Object.freeze({ id: "relief3d", label: "3D Foil", title: "Toggle 3D celestial relief" }),
  Object.freeze({ id: "tarot", label: "Tarot", title: "View framed Tarot poster card" }),
]);

// =============================================================================
// 1. PURE SPHERICAL GEOMETRY & TRAVERSED IAU CONSTELLATIONS (LAWS 1–4)
// =============================================================================

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeVec3(vec) {
  if (!vec || (!Array.isArray(vec) && !ArrayBuffer.isView(vec)) || vec.length < 3) {
    return null;
  }
  const x = toFiniteNumberOrNull(vec[0]);
  const y = toFiniteNumberOrNull(vec[1]);
  const z = toFiniteNumberOrNull(vec[2]);
  if (x === null || y === null || z === null) return null;
  const len = Math.hypot(x, y, z);
  if (!Number.isFinite(len) || len < 1e-12) return null;
  return [x / len, y / len, z / len];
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

/**
 * Exact J2000 spherical linear interpolation (SLERP) along the shortest great-circle arc
 * from normalized `vecA` to `vecB` using `atan2(|a x b|, a · b)`.
 *
 * Calls `findIauConstellationForJ2000Vec(sampleVec, catalogs)` at each step and returns
 * the deduplicated ordered list of real IAU constellations the sightline cuts through.
 *
 * @param {number[]|Float32Array} vecA J2000 direction vector A
 * @param {number[]|Float32Array} vecB J2000 direction vector B
 * @param {object} skyMeta Raw `sky_meta.json` (`{ boundaries, constellations }`) or `catalogs` object
 * @param {number} [samples=24] Number of great-circle intervals
 * @returns {Array<{ entityIndex: number, iauCode: string|null, name: string|null }>}
 */
export function computeTraversedConstellations(vecA, vecB, skyMeta, samples = 24) {
  const a = normalizeVec3(vecA);
  const b = normalizeVec3(vecB);
  const catalogs = normalizeSkyCatalogs(skyMeta);
  if (!a || !b || !catalogs) return [];

  const nSamplesRaw = toFiniteNumberOrNull(samples);
  const steps = nSamplesRaw !== null ? Math.max(2, Math.min(256, Math.round(nSamplesRaw))) : 24;

  const cx = a[1] * b[2] - a[2] * b[1];
  const cy = a[2] * b[0] - a[0] * b[2];
  const cz = a[0] * b[1] - a[1] * b[0];
  const crossLen = Math.hypot(cx, cy, cz);
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1.0, 1.0);
  const omega = Math.atan2(crossLen, dot);

  const traversed = [];
  const seenByKey = new Map();

  const recordHit = (vec, tParam) => {
    const hit = findIauConstellationForJ2000Vec(vec, catalogs);
    if (!hit) return;
    const key = Number.isInteger(hit.entityIndex)
      ? `e:${hit.entityIndex}`
      : (hit.iauCode ? `c:${hit.iauCode}` : null);
    if (!key) return;
    const tClamped = clamp(toFiniteNumberOrNull(tParam) ?? 0, 0, 1);
    const existing = seenByKey.get(key);
    if (existing) {
      if (tClamped < existing.tStart) existing.tStart = tClamped;
      if (tClamped > existing.tEnd) existing.tEnd = tClamped;
      existing.tMid = (existing.tStart + existing.tEnd) * 0.5;
      return;
    }
    const entry = {
      entityIndex: hit.entityIndex,
      iauCode: hit.iauCode || null,
      name: hit.name || hit.iauCode || null,
      tStart: tClamped,
      tEnd: tClamped,
      tMid: tClamped,
    };
    seenByKey.set(key, entry);
    traversed.push(entry);
  };

  if (omega < 1e-7) {
    recordHit(a, 0.5);
    return traversed;
  }

  const sinOmega = Math.sin(omega);

  if (Math.abs(sinOmega) < 1e-6) {
    // Antipodal fallback: construct a deterministic unit vector orthogonal to `a`
    const ref = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const ux = a[1] * ref[2] - a[2] * ref[1];
    const uy = a[2] * ref[0] - a[0] * ref[2];
    const uz = a[0] * ref[1] - a[1] * ref[0];
    const u = normalizeVec3([ux, uy, uz]);
    if (!u) {
      recordHit(a, 0);
      recordHit(b, 1);
      return traversed;
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * omega;
      const ca = Math.cos(theta);
      const su = Math.sin(theta);
      const sample = normalizeVec3([
        ca * a[0] + su * u[0],
        ca * a[1] + su * u[1],
        ca * a[2] + su * u[2],
      ]);
      if (sample) recordHit(sample, t);
    }
    return traversed;
  }

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wA = Math.sin((1.0 - t) * omega) / sinOmega;
    const wB = Math.sin(t * omega) / sinOmega;
    const sample = normalizeVec3([
      wA * a[0] + wB * b[0],
      wA * a[1] + wB * b[1],
      wA * a[2] + wB * b[2],
    ]);
    if (sample) recordHit(sample, t);
  }

  return traversed;
}

// =============================================================================
// 2. SAVED MOMENTS PERSISTENCE (SSR / NODE-SAFE)
// =============================================================================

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

function sanitizeMomentRecord(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && raw.id.trim()
    ? raw.id.trim()
    : `moment_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const timestampIso = typeof raw.timestampIso === "string" && raw.timestampIso.trim()
    ? raw.timestampIso.trim()
    : new Date().toISOString();
  const savedAtIso = typeof raw.savedAtIso === "string" && raw.savedAtIso.trim()
    ? raw.savedAtIso.trim()
    : new Date().toISOString();
  const mode = raw.mode === "birth" ? "birth" : "local";
  const presetId = typeof raw.presetId === "string" && THEME_BY_ID.has(raw.presetId)
    ? raw.presetId
    : "ASA_SMITH_1850";
  const rawVeil = typeof raw.skyVeil === "string" ? raw.skyVeil.trim().toLowerCase() : "figures";
  const skyVeil = rawVeil || "figures";
  const locationLabel = typeof raw.locationLabel === "string" && raw.locationLabel.trim()
    ? raw.locationLabel.trim()
    : "Observer Sky";
  const latDeg = toFiniteNumberOrNull(raw.latDeg);
  const lonDeg = toFiniteNumberOrNull(raw.lonDeg);
  const ianaTz = typeof raw.ianaTz === "string" && raw.ianaTz.trim() ? raw.ianaTz.trim() : null;
  const isPaused = Boolean(raw.isPaused);
  const summary = typeof raw.summary === "string" ? raw.summary.trim() : "";
  const dateStr = typeof raw.dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.dateStr.trim())
    ? raw.dateStr.trim()
    : null;
  const timeStr = typeof raw.timeStr === "string" && /^\d{2}:\d{2}/.test(raw.timeStr.trim())
    ? raw.timeStr.trim().slice(0, 5)
    : null;
  const exactTime = typeof raw.exactTime === "boolean" ? raw.exactTime : Boolean(timeStr);
  const focusedConstellations = Array.isArray(raw.focusedConstellations)
    ? Array.from(new Set(raw.focusedConstellations.map((c) => String(c || "").trim()).filter(Boolean))).slice(0, 6)
    : [];
  const printTier = ["clean", "spotlight", "work"].includes(String(raw.printTier || "").toLowerCase())
    ? String(raw.printTier).toLowerCase()
    : null;
  const defaultTitle = mode === "birth"
    ? `${locationLabel} Birth Sky`
    : `${locationLabel} Sky`;
  const title = typeof raw.title === "string" && raw.title.trim()
    ? raw.title.trim().slice(0, 72)
    : defaultTitle;

  return {
    id,
    title,
    savedAtIso,
    timestampIso,
    dateStr,
    timeStr,
    exactTime,
    mode,
    locationLabel,
    latDeg,
    lonDeg,
    ianaTz,
    presetId,
    skyVeil,
    focusedConstellations,
    printTier,
    isPaused,
    summary,
  };
}

export function loadSavedMoments(storage = resolveDefaultStorage()) {
  if (!storage || typeof storage.getItem !== "function") return [];
  try {
    const rawText = storage.getItem(SAVED_MOMENTS_KEY);
    if (!rawText) return [];
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeMomentRecord)
      .filter(Boolean)
      .sort((a, b) => String(b.savedAtIso).localeCompare(String(a.savedAtIso)));
  } catch {
    return [];
  }
}

export function saveSkyMoment(momentInput, storage = resolveDefaultStorage()) {
  const existing = loadSavedMoments(storage);
  const record = sanitizeMomentRecord({
    ...momentInput,
    savedAtIso: momentInput?.savedAtIso || new Date().toISOString(),
  });
  if (!record) return { moment: null, moments: existing };
  const next = [record, ...existing.filter((m) => m.id !== record.id)].slice(0, 40);
  if (storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(SAVED_MOMENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  return { moment: record, moments: next };
}

export function deleteSavedMoment(momentId, storage = resolveDefaultStorage()) {
  const existing = loadSavedMoments(storage);
  const next = existing.filter((m) => m.id !== momentId);
  if (storage && typeof storage.setItem === "function") {
    try {
      storage.setItem(SAVED_MOMENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors gracefully
    }
  }
  return next;
}

// =============================================================================
// 3. LIVE SVG CELESTIAL CROSS-SECTION / DIVIDER DIAL (PURE RENDERER)
// =============================================================================

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shortLabel(text, maxLen = 14) {
  const clean = String(text || "").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}\u2026`;
}

function altToSvgY(altDeg) {
  const a = toFiniteNumberOrNull(altDeg);
  if (a === null) return 82;
  if (a >= 0) {
    return 122 - (clamp(a, 0, 90) / 90) * 86;
  }
  return 122 + (clamp(-a, 0, 90) / 90) * 36;
}

function normalizeAz360(deg) {
  const n = toFiniteNumberOrNull(deg);
  if (n === null) return null;
  let r = n % 360;
  if (r < 0) r += 360;
  return Object.is(r, -0) ? 0 : r;
}

const COMPASS_8_POINTS = Object.freeze(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);

function azToCardinal(deg) {
  const az = normalizeAz360(deg);
  if (az === null) return "";
  return COMPASS_8_POINTS[Math.round(az / 45) % 8];
}

function projectHorizToPlot(azDeg, altDeg, cx, spanPx, effBearing) {
  const az = normalizeAz360(azDeg);
  if (az === null) return null;
  const alt = toFiniteNumberOrNull(altDeg);
  // Looking UP zenith parity: North up (Az=0), East LEFT (Az=90), West RIGHT (Az=270), rotated by bearingDeg
  const rad = ((effBearing - az) * Math.PI) / 180;
  const rH = alt !== null
    ? clamp(Math.cos((clamp(alt, -90, 90) * Math.PI) / 180), 0.16, 1.0)
    : 0.85;
  const sx = Math.sin(rad) * rH; // [-1, +1]: -1 = LEFT (East at bearing 0), +1 = RIGHT (West at bearing 0)
  const sy = -Math.cos(rad) * rH; // [-1, +1]: -1 = TOP (North at bearing 0), +1 = BOTTOM (South at bearing 0)
  return {
    x: clamp(cx + sx * spanPx, 62, 258),
    sx,
    sy,
    rH,
    azDeg: az,
  };
}

function computePlotCoords(measurement, labelA, labelB, options = {}) {
  const astroA = measurement?.astroA || measurement?.astro || null;
  const astroB = measurement?.astroB || null;
  const horizA = astroA?.horizontal || null;
  const horizB = astroB?.horizontal || null;
  const isNatalA = Boolean(
    options?.isNatalA === true
    || astroA?.isNatal === true
    || astroA?.kind === "natal"
    || astroA?.taxonomy === "natal_body"
  );
  const kindA = options?.kindA || astroA?.kind || (isNatalA ? "natal" : "sky");
  const isNatalB = Boolean(
    options?.isNatalB === true
    || astroB?.isNatal === true
    || astroB?.kind === "natal"
    || astroB?.taxonomy === "natal_body"
  );
  const kindB = options?.kindB || astroB?.kind || (isNatalB ? "natal" : "sky");
  const sepDeg = toFiniteNumberOrNull(measurement?.sepDeg);
  const effBearing = normalizeAz360(toFiniteNumberOrNull(options?.bearingDeg) ?? 0) ?? 0;
  const cx = 160;
  const horizonY = 122;

  const altA = toFiniteNumberOrNull(horizA?.altDeg);
  const altB = toFiniteNumberOrNull(horizB?.altDeg);
  const azA = toFiniteNumberOrNull(horizA?.azDeg);
  const azB = toFiniteNumberOrNull(horizB?.azDeg);

  // Single-anchor positioning (supports both Point A only and Point B only)
  const isSingle = Boolean(options?.singleAnchor) || (!labelB && Boolean(labelA)) || (!labelA && Boolean(labelB));
  if (isSingle) {
    const singleHoriz = horizA || horizB;
    const singleAlt = altA !== null ? altA : altB;
    const singleAz = azA !== null ? azA : azB;
    const isSlotB = options?.slotLabel === "B" || (!labelA && Boolean(labelB));
    const singleIsNatal = isSlotB ? (astroB ? isNatalB : isNatalA) : isNatalA;
    const singleKind = isSlotB ? (astroB ? kindB : kindA) : kindA;
    const ySingle = singleAlt !== null ? altToSvgY(singleAlt) : 78;
    const proj = projectHorizToPlot(singleAz, singleAlt, cx, 82, effBearing);
    const xSingle = proj ? proj.x : 112;
    const pt = {
      x: xSingle,
      y: ySingle,
      altDeg: singleAlt,
      azDeg: proj ? proj.azDeg : singleAz,
      sx: proj ? proj.sx : null,
      sy: proj ? proj.sy : null,
      horiz: singleHoriz,
      isNatal: singleIsNatal,
      kind: singleKind,
    };
    return {
      ptA: isSlotB ? null : pt,
      ptB: isSlotB ? pt : null,
      effBearing,
    };
  }

  // True live sky projection matching main circular sky disc orientation
  const projA = projectHorizToPlot(azA, altA, cx, 92, effBearing);
  const projB = projectHorizToPlot(azB, altB, cx, 92, effBearing);

  if (projA && projB) {
    let xA = projA.x;
    let xB = projB.x;
    const dx = xB - xA;
    if (Math.abs(dx) < 24) {
      // Nudge symmetrically apart while strictly preserving left/right visual order
      let sign = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
      if (sign === 0) {
        const rawDiff = projB.sx - projA.sx;
        sign = rawDiff < 0 ? -1 : 1;
      }
      const mid = clamp((xA + xB) * 0.5, 74, 246);
      xA = clamp(mid - sign * 12, 62, 258);
      xB = clamp(mid + sign * 12, 62, 258);
    }
    return {
      ptA: { x: xA, y: altToSvgY(altA), altDeg: altA, azDeg: projA.azDeg, sx: projA.sx, sy: projA.sy, horiz: horizA, isNatal: isNatalA, kind: kindA },
      ptB: { x: xB, y: altToSvgY(altB), altDeg: altB, azDeg: projB.azDeg, sx: projB.sx, sy: projB.sy, horiz: horizB, isNatal: isNatalB, kind: kindB },
      effBearing,
    };
  }

  // Fallback when horizontal Az/Alt is absent (e.g., pure J2000 catalog evaluation without skyMatrix)
  let halfSpanPx = 54;
  if (sepDeg !== null) {
    halfSpanPx = clamp(24 + (sepDeg / 180) * 42, 26, 66);
  }

  const yA = altA !== null ? altToSvgY(altA) : horizonY - Math.max(24, Math.cos((halfSpanPx / 118) * 1.1) * 62);
  const yB = altB !== null ? altToSvgY(altB) : horizonY - Math.max(24, Math.cos((halfSpanPx / 118) * 1.1) * 62);
  return {
    ptA: { x: cx - halfSpanPx, y: yA, altDeg: altA, azDeg: azA, sx: null, sy: null, horiz: horizA, isNatal: isNatalA, kind: kindA },
    ptB: { x: cx + halfSpanPx, y: yB, altDeg: altB, azDeg: azB, sx: null, sy: null, horiz: horizB, isNatal: isNatalB, kind: kindB },
    effBearing,
  };
}

function resolveCompassAnchorRole(pt, rawLabel = "") {
  const lbl = String(rawLabel || "").trim();
  if (pt?.isNatal || pt?.kind === "natal" || /^(?:Natal|Birth)\b/i.test(lbl)) {
    return "natal";
  }
  const kind = String(pt?.kind || "").toLowerCase();
  if (kind === "constellation" || kind === "star" || kind === "fixed_star" || kind === "sky_point") {
    return "astronomy";
  }
  return "live";
}

function compassAnchorRoleSymbol(role) {
  if (role === "natal") return "\u25C6";
  if (role === "astronomy") return "\u2726";
  return "\u25CE";
}

function buildZenithDiscInsetMarkup(ptA, ptB, effBearing, isAspect, roleA = "live", roleB = "live") {
  const ix = 22;
  const iy = 23;
  const ir = 9.5;
  const northRad = (effBearing * Math.PI) / 180;
  const nTipX = ix + Math.sin(northRad) * (ir + 0.8);
  const nTipY = iy - Math.cos(northRad) * (ir + 0.8);
  const nBaseX = ix + Math.sin(northRad) * (ir - 3.6);
  const nBaseY = iy - Math.cos(northRad) * (ir - 3.6);
  const nLblX = ix + Math.sin(northRad) * (ir + 4.4);
  const nLblY = iy - Math.cos(northRad) * (ir + 4.4) + 2.1;

  const projectInset = (pt) => {
    if (!pt || pt.sx === null || pt.sy === null) return null;
    const len = Math.hypot(pt.sx, pt.sy);
    const scale = len > 1 ? 1 / len : 1;
    const below = pt.altDeg !== null && pt.altDeg < 0;
    const rFactor = below ? (ir + 0.6) : (ir - 1.6);
    return {
      x: ix + pt.sx * scale * rFactor,
      y: iy + pt.sy * scale * rFactor,
      below,
    };
  };

  const dA = projectInset(ptA);
  const dB = projectInset(ptB);
  const chord = dA && dB
    ? `<line class="cds-sightline-arc${isAspect ? " is-aspect" : ""}" x1="${dA.x.toFixed(1)}" y1="${dA.y.toFixed(1)}" x2="${dB.x.toFixed(1)}" y2="${dB.y.toFixed(1)}" stroke-width="0.9" opacity="0.85" />`
    : "";
  const dotA = dA
    ? `<g class="cds-marker cds-marker--a"><circle class="${dA.below ? "cds-marker-halo" : "cds-marker-dot"}" data-compass-role="${roleA}" cx="${dA.x.toFixed(1)}" cy="${dA.y.toFixed(1)}" r="1.9" /></g>`
    : "";
  const dotB = dB
    ? `<g class="cds-marker cds-marker--b"><circle class="${dB.below ? "cds-marker-halo" : "cds-marker-dot"}" data-compass-role="${roleB}" cx="${dB.x.toFixed(1)}" cy="${dB.y.toFixed(1)}" r="1.9" /></g>`
    : "";

  return `
    <g class="cds-zenith-inset" aria-hidden="true">
      <circle class="cds-dome-arc" cx="${ix}" cy="${iy}" r="${ir}" fill="none" opacity="0.72" />
      <circle class="cds-dome-arc cds-dome-arc--mid" cx="${ix}" cy="${iy}" r="4.6" fill="none" stroke-dasharray="1.4 1.8" opacity="0.48" />
      <line class="cds-meridian-line" x1="${(ix - ir).toFixed(1)}" y1="${iy}" x2="${(ix + ir).toFixed(1)}" y2="${iy}" opacity="0.32" />
      <line class="cds-meridian-line" x1="${ix}" y1="${(iy - ir).toFixed(1)}" x2="${ix}" y2="${(iy + ir).toFixed(1)}" opacity="0.32" />
      <line class="cds-arc-tick" x1="${nBaseX.toFixed(1)}" y1="${nBaseY.toFixed(1)}" x2="${nTipX.toFixed(1)}" y2="${nTipY.toFixed(1)}" stroke-width="1.25" />
      <text class="cds-axis-label" x="${nLblX.toFixed(1)}" y="${nLblY.toFixed(1)}" font-size="6.4" text-anchor="middle">N</text>
      ${chord}
      ${dotA}
      ${dotB}
    </g>
  `;
}

function buildHorizonAzimuthBarMarkup(effBearing) {
  const cx = 160;
  const horizonY = 122;
  const span = 122;
  const tickLines = [];

  // Crisp rotating azimuth ticks projected onto the front horizon chord
  for (let az = 0; az < 360; az += 30) {
    const rad = ((effBearing - az) * Math.PI) / 180;
    if (Math.cos(rad) < -0.05) continue; // Front hemisphere facing top of zenith disc
    const tx = cx + Math.sin(rad) * span;
    const isCardinal = az % 90 === 0;
    const halfH = isCardinal ? 3.8 : 2.1;
    tickLines.push(
      `<line class="${isCardinal ? "cds-arc-tick" : "cds-meridian-line"}" x1="${tx.toFixed(1)}" y1="${(horizonY - halfH).toFixed(1)}" x2="${tx.toFixed(1)}" y2="${(horizonY + halfH).toFixed(1)}" opacity="${isCardinal ? "0.72" : "0.45"}" />`
    );
  }

  const leftCard = azToCardinal(effBearing + 90);
  const topCard = azToCardinal(effBearing);
  const botCard = azToCardinal(effBearing + 180);
  const rightCard = azToCardinal(effBearing + 270);

  return `
    <g class="cds-azimuth-bar" aria-hidden="true">
      ${tickLines.join("")}
      <text class="cds-axis-label cds-cardinal-label" x="38" y="172" text-anchor="middle">\u25C2 ${escapeXml(leftCard)}</text>
      <text class="cds-axis-label cds-cardinal-label" x="160" y="172" text-anchor="middle">${escapeXml(topCard)}/${escapeXml(botCard)}</text>
      <text class="cds-axis-label cds-cardinal-label" x="282" y="172" text-anchor="middle">${escapeXml(rightCard)} \u25B8</text>
    </g>
  `;
}

/**
 * Pure SVG generator for the Right-Side Compass Celestial Cross-Section / Divider Dial.
 * `viewBox="0 0 320 176"` — strictly obeys Law 3 (aspect badge ONLY in `astrological_aspect` mode).
 */
export function renderCompassCrossSectionSvg(measurement, options = {}) {
  const {
    labelA = "Point A",
    labelB = null,
    isMirror = false,
    singleAnchor = false,
    slotLabel = null,
    bearingDeg = 0,
    timestampMs = null,
    traverseProgress = null,
    traverseLabel = "",
    hideZenithInset = false,
  } = options;

  const effSlot = slotLabel === "B" || (singleAnchor && !labelA && Boolean(labelB)) ? "B" : "A";
  const sepDeg = toFiniteNumberOrNull(measurement?.sepDeg);
  const isAstroMode = measurement?.mode === "astrological_aspect";
  const eclDelta = isAstroMode ? toFiniteNumberOrNull(measurement?.eclDelta) : null;
  const aspectMatch = isAstroMode ? (measurement?.aspectMatch || null) : null;
  const isAspectHit = Boolean(isAstroMode && aspectMatch);

  // Build single crisp, non-repetitive angle headline (strict Law 3!)
  let topBadge = "";
  if (singleAnchor) {
    topBadge = effSlot === "B" ? "POINT B \u00B7 PICK A" : "POINT A \u00B7 PICK B";
  } else if (isAstroMode) {
    const parts = [];
    if (sepDeg !== null) parts.push(`${sepDeg.toFixed(1)}\u00B0`);
    if (eclDelta !== null && aspectMatch) {
      parts.push(`${aspectMatch.symbol ? `${aspectMatch.symbol} ` : ""}${aspectMatch.name.toUpperCase()} \u00B7 \u0394\u03BB ${eclDelta.toFixed(1)}\u00B0`);
    } else if (eclDelta !== null) {
      parts.push(`\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0`);
    }
    topBadge = parts.join(" \u00B7 ") || "ASPECT";
  } else if (sepDeg !== null) {
    topBadge = `${sepDeg.toFixed(1)}\u00B0`;
  } else {
    topBadge = isMirror ? "LIVE ARC" : "COMPASS";
  }

  const { ptA, ptB, effBearing } = computePlotCoords(
    measurement,
    singleAnchor ? (effSlot === "A" ? (labelA || "Point A") : null) : labelA,
    singleAnchor ? (effSlot === "B" ? (labelB || "Point B") : null) : labelB,
    { bearingDeg, singleAnchor, slotLabel: effSlot }
  );

  // Smooth live dash shimmer phase driven by sky bearing, target azimuths, and live timestamp
  const tsVal = toFiniteNumberOrNull(timestampMs);
  const azAVal = toFiniteNumberOrNull(ptA?.azDeg);
  const azBVal = toFiniteNumberOrNull(ptB?.azDeg);
  const phaseSeed = (effBearing * 0.45)
    + (azAVal !== null ? azAVal * 0.22 : 0)
    + (azBVal !== null ? azBVal * 0.22 : 0)
    + (tsVal !== null ? ((tsVal / 60000) % 1440) * 0.65 : 0);
  const dashOffset = -(phaseSeed % 18);

  // Build engraved radial protractor graduation ticks along the outer celestial dome arc
  const domeTickEls = [];
  for (let deg = 15; deg <= 165; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const isMajor = deg % 30 === 0;
    const xOut = 160 + cosR * 122;
    const yOut = 122 - sinR * 86;
    const inward = isMajor ? 5.2 : 3.0;
    const xIn = 160 + cosR * (122 - inward);
    const yIn = 122 - sinR * (86 - inward * 0.72);
    domeTickEls.push(
      `<line class="cds-dome-tick" x1="${xIn.toFixed(1)}" y1="${yIn.toFixed(1)}" x2="${xOut.toFixed(1)}" y2="${yOut.toFixed(1)}"${isMajor ? "" : ' opacity="0.52"'} />`
    );
  }

  // Build quadratic great-circle sightline arc + degree ticks + traveler bead between A and B
  let arcMarkup = "";
  let arcMetaAttrs = "";
  let travelerMarkup = "";
  if (ptA && ptB) {
    const midX = (ptA.x + ptB.x) * 0.5;
    const dist = Math.hypot(ptB.x - ptA.x, ptB.y - ptA.y);
    const lift = clamp(dist * 0.26, 16, 42);
    const ctrlY = Math.max(36, Math.min(ptA.y, ptB.y) - lift);
    const dPath = `M ${ptA.x.toFixed(1)} ${ptA.y.toFixed(1)} Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${ptB.x.toFixed(1)} ${ptB.y.toFixed(1)}`;
    arcMetaAttrs = ` data-arc-ax="${ptA.x.toFixed(2)}" data-arc-ay="${ptA.y.toFixed(2)}" data-arc-cx="${midX.toFixed(2)}" data-arc-cy="${ctrlY.toFixed(2)}" data-arc-bx="${ptB.x.toFixed(2)}" data-arc-by="${ptB.y.toFixed(2)}"`;

    // 5 subtle brass divider ticks along the quadratic Bézier
    const tickEls = [];
    for (let i = 1; i <= 5; i++) {
      const t = i / 6;
      const mt = 1 - t;
      const bx = mt * mt * ptA.x + 2 * mt * t * midX + t * t * ptB.x;
      const by = mt * mt * ptA.y + 2 * mt * t * ctrlY + t * t * ptB.y;
      const tx = 2 * mt * (midX - ptA.x) + 2 * t * (ptB.x - midX);
      const ty = 2 * mt * (ctrlY - ptA.y) + 2 * t * (ptB.y - ctrlY);
      const tLen = Math.hypot(tx, ty) || 1;
      const nx = -ty / tLen;
      const ny = tx / tLen;
      const half = i === 3 ? 4.4 : 2.6;
      tickEls.push(
        `<line class="cds-arc-tick" x1="${(bx - nx * half).toFixed(1)}" y1="${(by - ny * half).toFixed(1)}" x2="${(bx + nx * half).toFixed(1)}" y2="${(by + ny * half).toFixed(1)}" />`
      );
    }

    // Center divider vertex legs subtly echoing a brass nautical divider
    const vertexX = midX.toFixed(1);
    const vertexY = Math.max(35, ctrlY - 3).toFixed(1);
    const arcClass = isAspectHit ? "cds-sightline-arc is-aspect" : "cds-sightline-arc";

    arcMarkup = `
      <g class="cds-divider-legs" opacity="0.32">
        <line x1="${vertexX}" y1="${vertexY}" x2="${ptA.x.toFixed(1)}" y2="${ptA.y.toFixed(1)}" stroke-dasharray="2 3" />
        <line x1="${vertexX}" y1="${vertexY}" x2="${ptB.x.toFixed(1)}" y2="${ptB.y.toFixed(1)}" stroke-dasharray="2 3" />
        <circle cx="${vertexX}" cy="${vertexY}" r="2.4" fill="none" />
      </g>
      <path class="${arcClass} cds-sightline-glow" d="${dPath}" fill="none" />
      <path class="${arcClass}" d="${dPath}" fill="none" />
      <path class="${arcClass} cds-sightline-shimmer" d="${dPath}" fill="none" stroke-dasharray="2.5 6.5" stroke-dashoffset="${dashOffset.toFixed(1)}" stroke-opacity="0.78">
        <animate attributeName="stroke-dashoffset" from="${dashOffset.toFixed(1)}" to="${(dashOffset - 18).toFixed(1)}" dur="4.2s" repeatCount="indefinite" />
      </path>
      ${tickEls.join("")}
    `;

    // Interactive Constellations Traversed traveler bead (positioned along Bézier at `t` during playback/inspection)
    const travT = toFiniteNumberOrNull(traverseProgress);
    const hasTrav = travT !== null;
    const clampedT = hasTrav ? clamp(travT, 0, 1) : 0;
    const mt = 1 - clampedT;
    const txPos = mt * mt * ptA.x + 2 * mt * clampedT * midX + clampedT * clampedT * ptB.x;
    const tyPos = mt * mt * ptA.y + 2 * mt * clampedT * ctrlY + clampedT * clampedT * ptB.y;
    const travLbl = hasTrav && traverseLabel ? escapeXml(shortLabel(traverseLabel, 14)) : "";
    travelerMarkup = `
      <g class="cds-traveler" transform="translate(${txPos.toFixed(1)} ${tyPos.toFixed(1)})"${hasTrav ? "" : ' style="opacity:0" aria-hidden="true"'}>
        <circle class="cds-traveler-ring" cx="0" cy="0" r="6.8" />
        <polygon class="cds-traveler-core" points="0,-3.6 3.6,0 0,3.6 -3.6,0" />
        <text class="cds-traveler-label" x="0" y="-11" text-anchor="middle">${travLbl}</text>
      </g>
    `;
  } else if (ptA || ptB) {
    const activePt = ptA || ptB;
    const ghostX = activePt.x <= 160 ? 226 : 94;
    const ghostY = 78;
    const ghostText = ptB && !ptA ? "POINT A" : "POINT B";
    arcMarkup = `
      <line class="cds-sightline-armed" x1="${activePt.x.toFixed(1)}" y1="${activePt.y.toFixed(1)}" x2="${ghostX}" y2="${ghostY}" stroke-dasharray="3 4" stroke-dashoffset="${dashOffset.toFixed(1)}" />
      <circle class="cds-target-ghost" cx="${ghostX}" cy="${ghostY}" r="4.5" fill="none" stroke-dasharray="2 2" />
      <text class="cds-marker-sub" x="${ghostX}" y="${ghostY - 10}" text-anchor="middle">${ghostText}</text>
    `;
  }

  const fmtAltBadge = (altDeg) => {
    if (altDeg === null) return "";
    const rounded = Math.round(altDeg);
    const clean = Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
    return `${clean >= 0 ? "+" : ""}${clean}\u00B0`;
  };

  const labelSpan = (pos) => (pos.anchor === "end"
    ? [pos.x - 76, pos.x]
    : [pos.x, pos.x + 76]);

  // Zenith crown exclusion box around "+90° ZENITH" (x=160, y=29, text-anchor="middle") and dome apex (y=36).
  // Baseline y >= 54 keeps marker text cap-height (~10px) strictly clear of both zenith text and apex arc.
  const ZENITH_CROWN_X0 = 112;
  const ZENITH_CROWN_X1 = 208;
  const ZENITH_CLEAR_Y = 54;
  const isNearZenith = (pt) => Boolean(pt && ((pt.altDeg !== null && pt.altDeg >= 70) || pt.y <= 56));
  const overlapsZenithCrown = (pos) => {
    if (!pos || pos.y >= ZENITH_CLEAR_Y - 2) return false;
    const [s0, s1] = labelSpan(pos);
    return Math.min(s1, ZENITH_CROWN_X1) > Math.max(s0, ZENITH_CROWN_X0);
  };

  // Position endpoint labels strictly clear of horizon line (y=122), zenith crown (+90° ZENITH at x=160,y=29),
  // right-edge horizon labels (ABOVE y=46, BELOW y=158), AND pairwise de-collided against each other and marker dots!
  const placeMarkerLabel = (pt, otherPt) => {
    const nearZenith = isNearZenith(pt);
    let isLeftSide = otherPt ? pt.x <= otherPt.x : pt.x <= 160;
    if (pt.x > 218 || (!nearZenith && pt.y < 58 && pt.x > 155) || (pt.y >= 122 && pt.x > 175)) isLeftSide = true;
    else if (pt.x < 92) isLeftSide = false;
    let x = isLeftSide
      ? clamp(pt.x - 10, 14, 218)
      : clamp(pt.x + 10, 102, 296);
    const anchor = isLeftSide ? "end" : "start";
    let y;
    if (nearZenith) {
      // High-altitude target (>= +70°): offset cleanly below zenith crown & marker medallion, clear of meridian
      y = clamp(pt.y + 14, ZENITH_CLEAR_Y, 104);
      x = isLeftSide
        ? clamp(Math.min(pt.x - 11, 148), 14, 150)
        : clamp(Math.max(pt.x + 11, 172), 170, 296);
    } else if (pt.y < 122) {
      y = clamp(pt.y - 6, 42, 104);
    } else {
      y = clamp(pt.y + 14, 140, 150);
    }
    const pos = { x, y, anchor };
    if (overlapsZenithCrown(pos)) {
      pos.y = clamp(Math.max(pt.y + 14, ZENITH_CLEAR_Y), ZENITH_CLEAR_Y, 104);
    }
    return pos;
  };

  const labelPosA = ptA ? placeMarkerLabel(ptA, ptB) : null;
  const labelPosB = ptB ? placeMarkerLabel(ptB, ptA) : null;

  if (ptA && ptB && labelPosA && labelPosB) {
    const [a0, a1] = labelSpan(labelPosA);
    const [b0, b1] = labelSpan(labelPosB);
    const horizOverlap = Math.min(a1, b1) - Math.max(a0, b0) > -6;
    const vertGap = Math.abs(labelPosA.y - labelPosB.y);
    // Check if either label sits directly across the other marker dot
    const labelHitsDot = (pos, dot) => {
      const [s0, s1] = labelSpan(pos);
      return dot.x >= s0 - 8 && dot.x <= s1 + 8 && Math.abs((pos.y - 4) - dot.y) < 12;
    };
    const aHitsB = labelHitsDot(labelPosA, ptB);
    const bHitsA = labelHitsDot(labelPosB, ptA);
    if ((horizOverlap && vertGap < 16) || aHitsB || bHitsA) {
      const aIsHigher = ptA.y <= ptB.y;
      const topPos = aIsHigher ? labelPosA : labelPosB;
      const botPos = aIsHigher ? labelPosB : labelPosA;
      const topPt = aIsHigher ? ptA : ptB;
      const botPt = aIsHigher ? ptB : ptA;
      // Place higher marker's label cleanly clear of both zenith crown and its dot, and stagger lower label below
      if (isNearZenith(topPt)) {
        topPos.y = clamp(Math.max(topPt.y + 14, ZENITH_CLEAR_Y), ZENITH_CLEAR_Y, 92);
      } else {
        topPos.y = clamp(Math.min(topPt.y - 11, topPos.y), 40, 92);
        if (overlapsZenithCrown(topPos)) {
          topPos.y = clamp(Math.max(topPt.y + 14, ZENITH_CLEAR_Y), ZENITH_CLEAR_Y, 92);
        }
      }
      if (botPt.y < 122 && botPt.y > 106) {
        // Low-altitude dot sitting right on/above horizon: tuck its label cleanly below horizon (y=136) clear of upper dot!
        botPos.y = 136;
        botPos.x = clamp(botPt.x + 10, 18, 224);
        botPos.anchor = "start";
      } else if (botPt.y < 122) {
        botPos.y = clamp(Math.max(botPt.y + 13, topPos.y + 18), 58, 113);
      } else {
        botPos.y = clamp(Math.max(botPt.y + 15, topPos.y + 18), 140, 152);
      }
      // If top label still intersects right-edge ABOVE HORIZON (x > 224, y ~ 46), flip it left
      if (topPos.anchor === "start" && topPos.x > 195 && topPos.y < 54) {
        topPos.anchor = "end";
        topPos.x = clamp(topPt.x - 10, 14, 218);
      }
    }
    // Final zenith-crown safety pass after pairwise de-collision
    if (overlapsZenithCrown(labelPosA)) {
      labelPosA.y = clamp(Math.max(ptA.y + 14, ZENITH_CLEAR_Y), ZENITH_CLEAR_Y, 104);
    }
    if (overlapsZenithCrown(labelPosB)) {
      labelPosB.y = clamp(Math.max(ptB.y + 14, ZENITH_CLEAR_Y), ZENITH_CLEAR_Y, 104);
    }
  }
  const displayLabelA = labelA || ptA?.label || ptA?.name || "Point A";
  const displayLabelB = labelB || ptB?.label || ptB?.name || "Point B";

  const resolveCompassPointMedallion = (pt, rawLabel, fallbackRole) => {
    if (!pt) return null;
    const stripped = String(rawLabel || "").replace(/^(?:Natal|Birth|Live)\s+/i, "").trim();
    const canon = normalizeCanonicalBodyName(stripped);
    if (!canon || !PLANET_GLYPHS[canon]) return null;
    const isNatalPt = Boolean(pt.isNatal || pt.kind === "natal" || /^(?:Natal|Birth)\b/i.test(String(rawLabel || "")));
    const role = isNatalPt ? "natal" : fallbackRole;
    return renderPlanetMedallionSvg(canon, {
      role,
      size: 16,
      cx: pt.x,
      cy: pt.y,
      focused: true,
      inline: true,
    });
  };

  const roleA = resolveCompassAnchorRole(ptA, displayLabelA);
  const roleB = resolveCompassAnchorRole(ptB, displayLabelB);
  const medallionA = resolveCompassPointMedallion(ptA, displayLabelA, "live");
  const medallionB = resolveCompassPointMedallion(ptB, displayLabelB, "live");

  const markerA = ptA && labelPosA
    ? `
      <g class="cds-marker cds-marker--a">
        <line class="cds-drop-line" x1="${ptA.x.toFixed(1)}" y1="${ptA.y.toFixed(1)}" x2="${ptA.x.toFixed(1)}" y2="122" />
        <circle class="cds-marker-halo cds-marker-pulse" data-compass-role="${roleA}" cx="${ptA.x.toFixed(1)}" cy="${ptA.y.toFixed(1)}" r="7.5" style="fill:none">
          <animate attributeName="r" values="7.2;11.4;7.2" dur="3.0s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.52;0.08;0.52" dur="3.0s" repeatCount="indefinite" />
        </circle>
        ${medallionA || `<circle class="cds-marker-halo" data-compass-role="${roleA}" cx="${ptA.x.toFixed(1)}" cy="${ptA.y.toFixed(1)}" r="7.2" />${roleA === "natal" ? `<polygon class="cds-marker-dot" data-compass-role="${roleA}" points="${ptA.x.toFixed(1)},${(ptA.y - 4.4).toFixed(1)} ${(ptA.x + 4.4).toFixed(1)},${ptA.y.toFixed(1)} ${ptA.x.toFixed(1)},${(ptA.y + 4.4).toFixed(1)} ${(ptA.x - 4.4).toFixed(1)},${ptA.y.toFixed(1)}" />` : `<circle class="cds-marker-dot" data-compass-role="${roleA}" cx="${ptA.x.toFixed(1)}" cy="${ptA.y.toFixed(1)}" r="3.8" />`}`}
        <text class="cds-marker-label" x="${labelPosA.x.toFixed(1)}" y="${labelPosA.y.toFixed(1)}" text-anchor="${labelPosA.anchor}">${escapeXml(shortLabel(displayLabelA, 12))}${ptA.altDeg !== null ? ` ${escapeXml(fmtAltBadge(ptA.altDeg))}` : ""}</text>
      </g>
    `
    : "";

  const markerB = ptB && labelPosB
    ? `
      <g class="cds-marker cds-marker--b">
        <line class="cds-drop-line" x1="${ptB.x.toFixed(1)}" y1="${ptB.y.toFixed(1)}" x2="${ptB.x.toFixed(1)}" y2="122" />
        <circle class="cds-marker-halo cds-marker-pulse" data-compass-role="${roleB}" cx="${ptB.x.toFixed(1)}" cy="${ptB.y.toFixed(1)}" r="7.5" style="fill:none">
          <animate attributeName="r" values="7.2;11.4;7.2" dur="3.0s" begin="0.5s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.52;0.08;0.52" dur="3.0s" begin="0.5s" repeatCount="indefinite" />
        </circle>
        ${medallionB || `<circle class="cds-marker-halo" data-compass-role="${roleB}" cx="${ptB.x.toFixed(1)}" cy="${ptB.y.toFixed(1)}" r="7.2" />${roleB === "natal" ? `<polygon class="cds-marker-dot" data-compass-role="${roleB}" points="${ptB.x.toFixed(1)},${(ptB.y - 4.4).toFixed(1)} ${(ptB.x + 4.4).toFixed(1)},${ptB.y.toFixed(1)} ${ptB.x.toFixed(1)},${(ptB.y + 4.4).toFixed(1)} ${(ptB.x - 4.4).toFixed(1)},${ptB.y.toFixed(1)}" />` : `<circle class="cds-marker-dot" data-compass-role="${roleB}" cx="${ptB.x.toFixed(1)}" cy="${ptB.y.toFixed(1)}" r="3.8" />`}`}
        <text class="cds-marker-label" x="${labelPosB.x.toFixed(1)}" y="${labelPosB.y.toFixed(1)}" text-anchor="${labelPosB.anchor}">${escapeXml(shortLabel(displayLabelB, 12))}${ptB.altDeg !== null ? ` ${escapeXml(fmtAltBadge(ptB.altDeg))}` : ""}</text>
      </g>
    `
    : "";

  const zenithInsetMarkup = hideZenithInset
    ? ""
    : buildZenithDiscInsetMarkup(ptA, ptB, effBearing, isAspectHit, roleA, roleB);
  const horizonAzBarMarkup = buildHorizonAzimuthBarMarkup(effBearing);

  return `
    <svg class="cds-cross-section-svg" viewBox="0 0 320 176"${arcMetaAttrs} role="img" aria-label="Celestial cross-section sightline: ${escapeXml(topBadge)}">
      <!-- Live 2D Zenith / Sky-Disc Orientation Inset -->
      ${zenithInsetMarkup}
      <!-- Engraved double-ring altitude dome & radial protractor ticks (topY=36, horizonY=122, bottomY=158) -->
      <path class="cds-dome-arc" d="M 38 122 A 122 86 0 0 1 282 122" fill="none" />
      <path class="cds-dome-arc cds-dome-arc--inner" d="M 41.5 122 A 118.5 83.2 0 0 1 278.5 122" fill="none" />
      ${domeTickEls.join("")}
      <path class="cds-dome-arc cds-dome-arc--mid" d="M 78 122 A 82 56 0 0 1 242 122" fill="none" stroke-dasharray="2.5 3.5" />
      <path class="cds-dome-arc cds-dome-arc--nadir" d="M 58 122 A 102 36 0 0 0 262 122" fill="none" stroke-dasharray="2.5 4" />
      <!-- Zenith meridian hairline -->
      <line class="cds-meridian-line" x1="160" y1="34" x2="160" y2="160" stroke-dasharray="2.5 4" />
      <!-- Horizon plane (0 deg altitude) & live rotating azimuth compass bar -->
      <line class="cds-horizon-line" x1="16" y1="122" x2="304" y2="122" />
      ${horizonAzBarMarkup}
      <text class="cds-axis-label cds-axis-label--above" x="304" y="46" text-anchor="end">ABOVE HORIZON</text>
      <text class="cds-axis-label cds-axis-label--below" x="304" y="158" text-anchor="end">BELOW HORIZON</text>
      <text class="cds-axis-label" x="308" y="119" text-anchor="end">0\u00B0</text>
      <text class="cds-axis-label cds-axis-label--zenith" x="160" y="29" text-anchor="middle">+90\u00B0 ZENITH</text>
      <!-- Active sightline arc, markers & traversal traveler -->
      ${arcMarkup}
      ${markerA}
      ${markerB}
      ${travelerMarkup}
      <!-- Single clean engraved angle headline -->
      <text class="cds-top-badge" x="160" y="13" text-anchor="middle">${escapeXml(topBadge)}</text>
    </svg>
  `.trim();
}

// =============================================================================
// 4. ORBITAL POSITION GEOMETRY FOR THEME & VIEW INSTRUMENT
// =============================================================================

function polarToOffsetPx(angleDeg, radiusPx) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.cos(rad) * radiusPx,
    y: Math.sin(rad) * radiusPx,
  };
}

function normalizeVeilId(veil) {
  const v = String(veil || "figures").trim().toLowerCase();
  if (v === "figures" || v === "all") return "figures";
  if (v === "veiled") return "veiled";
  if (v === "stars") return "stars";
  return v;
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
// 5. MAIN CONTROLLER FACTORY: createDesktopInstruments(deps)
// =============================================================================

/**
 * Create the Desktop Chalkboard Instruments Controller.
 *
 * Expected DOM mount containers (child markup is auto-created inside each):
 *   - `#view-orb-instrument` (top-right chalkboard zone)
 *   - `#desktop-compass-orb` (mid-right chalkboard zone)
 *   - `#compass-dynamic-stage` (inside `#compass-drawer`)
 *   - `#saved-moments-trigger` (lower-right chalkboard zone)
 *   - `#saved-moments-drawer` (right margin drawer)
 *   - `#sky-context-strip` (top-center/upper-left foundational sky context strip)
 *
 * @param {object} [deps]
 */
export function createDesktopInstruments(deps = {}) {
  const storage = deps.storage || resolveDefaultStorage();
  const stateBus = deps.stateBus || null;
  let textScaleController = deps.textScaleController || null;

  const uiState = {
    themeMenuOpen: false,
    viewOrbOpen: false,
    viewOrbExpanded: false,
    compactThemesOpen: false,
    savedDrawerOpen: false,
    compassDrawerOpen: false,
    hasActiveCompassLock: false,
    presetId: "ASA_SMITH_1850",
    skyVeil: "veiled",
    showLivePlanets: true,
    showNatalGold: true,
    showAspects: false,
    rxActive: false,
    appView: "sky",
    mode: "local",
    themesLocked: false,
    compassClockText: "",
    textScale: clampTextScale(deps.initialTextScale ?? textScaleController?.getScale?.()) ?? 1.0,
    context: {
      mode: "local",
      clockText: "",
      dateTimeLabel: "Live Sky",
      locationLabel: "Local Horizon",
      birthLabel: "Birth Chart",
      timeUnknown: false,
      isUnsavedBirth: false,
      hasRetrograde: false,
    },
  };

  const els = {
    themeRoot: null,
    themeTrigger: null,
    themeMenu: null,
    viewOrbRoot: null,
    viewOrbHub: null,
    viewOrbStage: null,
    orbTextRuler: null,
    orbTextThumb: null,
    orbTextReadout: null,
    orbTextDec: null,
    orbTextInc: null,
    compassTrigger: null,
    compassAngleBadge: null,
    compassStage: null,
    compassLiveClock: null,
    savedTrigger: null,
    savedCountBadge: null,
    savedDrawer: null,
    savedList: null,
    savedTitleInput: null,
    contextRoot: null,
    veilToolbar: null,
  };

  const cleanupFns = [];

  function addTrackedListener(target, type, handler, opts) {
    if (!target || typeof target.addEventListener !== "function") return;
    target.addEventListener(type, handler, opts);
    cleanupFns.push(() => target.removeEventListener(type, handler, opts));
  }

  function bindToolsDockPressFeedback() {
    if (typeof document === "undefined") return;
    const dock = document.getElementById("fs-tools-dock");
    if (!dock || dock.dataset.dPressBound) return;
    dock.dataset.dPressBound = "1";
    let pressedBtn = null;
    const clearPressed = () => {
      if (pressedBtn) {
        pressedBtn.classList.remove("is-pressed");
        pressedBtn = null;
      }
    };
    addTrackedListener(dock, "pointerdown", (e) => {
      const btn = e.target?.closest?.(".fs-tool-glyph-btn");
      if (!btn) return;
      if (pressedBtn && pressedBtn !== btn) {
        pressedBtn.classList.remove("is-pressed");
      }
      pressedBtn = btn;
      btn.classList.add("is-pressed");
    });
    addTrackedListener(dock, "pointerup", clearPressed);
    addTrackedListener(dock, "pointercancel", clearPressed);
    addTrackedListener(dock, "pointerleave", clearPressed);
  }
  bindToolsDockPressFeedback();

  // ---------------------------------------------------------------------------
  // INSTRUMENT 1: Synth "One-Knob" Circular Orbital View & Theme Instrument
  // ---------------------------------------------------------------------------

  function isCompassCurrentlyOpen() {
    if (uiState.compassDrawerOpen) return true;
    if (typeof document !== "undefined") {
      if (document.body?.classList?.contains("is-compass-open")) return true;
      const drawer = document.getElementById("compass-drawer");
      if (drawer && !drawer.hidden) return true;
    }
    return false;
  }

  function updateViewOrbLayout() {
    if (!els.viewOrbRoot || !els.viewOrbStage) return;

    const isCompact = isCompassCurrentlyOpen();
    if (!isCompact && uiState.compactThemesOpen) {
      uiState.compactThemesOpen = false;
    }
    const expanded = uiState.viewOrbExpanded;
    const compactThemesActive = isCompact && uiState.viewOrbOpen && uiState.compactThemesOpen;

    els.viewOrbRoot.classList.toggle("is-open", uiState.viewOrbOpen);
    els.viewOrbRoot.classList.toggle("is-expanded", expanded);
    els.viewOrbRoot.classList.toggle("is-compass-compact", isCompact);
    els.viewOrbRoot.classList.toggle("is-compact-themes-open", compactThemesActive);
    els.viewOrbRoot.classList.toggle("is-themes-open", compactThemesActive);
    els.viewOrbStage.setAttribute("aria-hidden", uiState.viewOrbOpen ? "false" : "true");
    if ("inert" in els.viewOrbStage) {
      els.viewOrbStage.inert = !uiState.viewOrbOpen;
    }
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.toggle("is-compact-themes-open", compactThemesActive);
    }
    if (els.viewOrbHub) {
      els.viewOrbHub.setAttribute("aria-expanded", uiState.viewOrbOpen ? "true" : "false");
    }

    const extraWrap = els.viewOrbStage.querySelector(".d-orb-extra-themes");
    if (extraWrap) {
      extraWrap.hidden = !expanded;
    }
    const extraNodes = Array.from(els.viewOrbStage.querySelectorAll("[data-orb-ring='extra-themes']"));
    for (const node of extraNodes) {
      node.hidden = !expanded;
      node.style.display = expanded ? "" : "none";
    }
  }

  const syncViewOrbLayout = updateViewOrbLayout;

  function syncViewState(next = {}) {
    if (next.presetId && THEME_BY_ID.has(next.presetId)) {
      uiState.presetId = next.presetId;
    }
    if (next.skyVeil !== undefined) {
      uiState.skyVeil = normalizeVeilId(next.skyVeil);
    }
    if (typeof next.showNatalGold === "boolean") {
      uiState.showNatalGold = next.showNatalGold;
    }
    if (typeof next.showLivePlanets === "boolean") {
      uiState.showLivePlanets = next.showLivePlanets;
    }
    if (typeof next.showAspects === "boolean") {
      uiState.showAspects = next.showAspects;
    }
    if (typeof next.rxActive === "boolean") {
      uiState.rxActive = next.rxActive;
    }
    if (typeof next.showWheelOverlay === "boolean") {
      uiState.showWheelOverlay = next.showWheelOverlay;
    }
    if (typeof next.appView === "string" && next.appView) {
      uiState.appView = next.appView;
    }
    if (typeof next.mode === "string" && next.mode) {
      uiState.mode = next.mode;
    }
    if (typeof next.themesLocked === "boolean") {
      uiState.themesLocked = next.themesLocked;
    }

    const activeTheme = THEME_BY_ID.get(uiState.presetId) || DESKTOP_THEME_CATALOG[0];

    if (els.themeTrigger) {
      const seal = els.themeTrigger.querySelector(".d-theme-current-seal");
      const labelEl = els.themeTrigger.querySelector(".d-theme-current-label");
      if (seal) seal.className = `d-theme-current-seal theme-seal ${activeTheme.sealClass}`;
      if (labelEl) labelEl.textContent = activeTheme.label;
      els.themeTrigger.setAttribute("title", `Sky Theme \u00B7 ${activeTheme.fullLabel}`);
      els.themeTrigger.setAttribute("aria-label", `Sky Theme: ${activeTheme.fullLabel}`);
    }

    if (els.themeMenu) {
      els.themeMenu.querySelectorAll("[data-desktop-theme]").forEach((btn) => {
        const active = btn.dataset.desktopTheme === uiState.presetId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      const lockNote = els.themeMenu.querySelector("[data-desktop-theme-lock-note]");
      if (lockNote) {
        lockNote.hidden = !uiState.themesLocked;
      }
    }

    if (els.viewOrbHub) {
      els.viewOrbHub.style.setProperty("--orb-swatch-a", activeTheme.swatch[0]);
      els.viewOrbHub.style.setProperty("--orb-swatch-b", activeTheme.swatch[1]);
      els.viewOrbHub.style.setProperty("--orb-swatch-c", activeTheme.swatch[2]);
      els.viewOrbHub.setAttribute(
        "title",
        "View Options \u00B7 Veil, Planets, Views & Text Size"
      );
      const swatchEl = els.viewOrbHub.querySelector(".view-orb-hub-swatch");
      if (swatchEl) {
        swatchEl.className = `view-orb-hub-swatch theme-seal ${activeTheme.sealClass}`;
      }
    }

    if (els.viewOrbStage) {
      els.viewOrbStage.querySelectorAll("[data-orb-preset]").forEach((btn) => {
        const active = btn.dataset.orbPreset === uiState.presetId;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      const expandBtn = els.viewOrbStage.querySelector("[data-orb-action='toggle-all-themes']");
      if (expandBtn) {
        const isNonHeroActive = !HERO_THEME_IDS.includes(uiState.presetId);
        expandBtn.classList.toggle("is-active", uiState.viewOrbExpanded || isNonHeroActive);
        expandBtn.setAttribute("aria-expanded", uiState.viewOrbExpanded ? "true" : "false");
        const lbl = expandBtn.querySelector(".orb-node-label");
        if (lbl) lbl.textContent = uiState.viewOrbExpanded ? "4 Hero" : "All 10";
      }

      els.viewOrbStage.querySelectorAll("[data-orb-veil]").forEach((btn) => {
        const active = btn.dataset.orbVeil === uiState.skyVeil;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      const compactVeilBtn = els.viewOrbStage.querySelector("[data-orb-compact-veil]");
      if (compactVeilBtn) {
        const activeVeil = ORBITAL_VEIL_ITEMS.find((v) => v.id === uiState.skyVeil) || ORBITAL_VEIL_ITEMS[0];
        compactVeilBtn.textContent = `Veil \u00B7 ${activeVeil.label}`;
        compactVeilBtn.classList.toggle("is-active", activeVeil.id !== "figures");
        compactVeilBtn.setAttribute("title", `${activeVeil.title} (click to cycle)`);
      }

      els.viewOrbStage.querySelectorAll("[data-orb-layer]").forEach((btn) => {
        const key = btn.dataset.orbLayer;
        const active = key === "tonight"
          ? uiState.showLivePlanets
          : key === "birth"
            ? uiState.showNatalGold
            : key === "wheel"
              ? Boolean(uiState.showWheelOverlay)
              : (key === "rx" ? uiState.rxActive : uiState.showAspects);
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      els.viewOrbStage.querySelectorAll("[data-orb-view]").forEach((btn) => {
        const active = btn.dataset.orbView === uiState.appView;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      const orbLockNote = els.viewOrbStage.querySelector("[data-orb-theme-lock-note]");
      if (orbLockNote) {
        orbLockNote.hidden = !uiState.themesLocked;
      }

      if (uiState.viewOrbOpen && isCompassCurrentlyOpen()) {
        updateViewOrbLayout();
      }
    }

    if (els.veilToolbar) {
      els.veilToolbar.querySelectorAll("[data-desktop-veil]").forEach((btn) => {
        const active = btn.dataset.desktopVeil === uiState.skyVeil;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      els.veilToolbar.querySelectorAll("[data-desktop-layer]").forEach((btn) => {
        const k = btn.dataset.desktopLayer;
        const on = k === "tonight"
          ? uiState.showLivePlanets
          : k === "birth"
            ? uiState.showNatalGold
            : k === "wheel"
              ? Boolean(uiState.showWheelOverlay)
              : (k === "rx" ? uiState.rxActive : uiState.showAspects);
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    // Keep Sky Context Strip layer key states synchronized
    syncSkyContext({
      showLivePlanets: uiState.showLivePlanets,
      showNatalGold: uiState.showNatalGold,
      showAspects: uiState.showAspects,
      mode: uiState.mode,
    });
  }

  function openThemeMenu() {
    if (uiState.viewOrbOpen) closeViewOrb();
    if (uiState.savedDrawerOpen) closeSavedMoments();
    deps.onOpenThemeMenu?.();
    uiState.themeMenuOpen = true;
    if (els.themeRoot) els.themeRoot.classList.add("is-open");
    if (els.themeTrigger) els.themeTrigger.setAttribute("aria-expanded", "true");
    if (els.themeMenu) {
      els.themeMenu.hidden = false;
      els.themeMenu.setAttribute("aria-hidden", "false");
    }
  }

  function closeThemeMenu() {
    if (!uiState.themeMenuOpen) return;
    uiState.themeMenuOpen = false;
    if (els.themeRoot) els.themeRoot.classList.remove("is-open");
    if (els.themeTrigger) els.themeTrigger.setAttribute("aria-expanded", "false");
    if (els.themeMenu) {
      els.themeMenu.hidden = true;
      els.themeMenu.setAttribute("aria-hidden", "true");
    }
  }

  function toggleThemeMenu() {
    if (uiState.themeMenuOpen) closeThemeMenu();
    else openThemeMenu();
  }

  function mountThemeSelector(containerEl) {
    if (!containerEl) return null;
    els.themeRoot = containerEl;
    containerEl.classList.add("desktop-theme-dropdown");
    containerEl.innerHTML = "";

    const activeTheme = THEME_BY_ID.get(uiState.presetId) || DESKTOP_THEME_CATALOG[0];

    const triggerBtn = document.createElement("button");
    triggerBtn.id = "btn-desktop-theme-picker";
    triggerBtn.type = "button";
    triggerBtn.className = "d-theme-trigger";
    triggerBtn.setAttribute("aria-haspopup", "true");
    triggerBtn.setAttribute("aria-expanded", "false");
    triggerBtn.setAttribute("aria-controls", "desktop-theme-menu");
    triggerBtn.setAttribute("title", `Sky Theme \u00B7 ${activeTheme.fullLabel}`);
    triggerBtn.innerHTML = `
      <span class="d-theme-current-seal theme-seal ${activeTheme.sealClass}" aria-hidden="true"></span>
      <span class="d-theme-current-label">${escapeXml(activeTheme.label)}</span>
      <span class="d-theme-caret" aria-hidden="true">&#x25BE;</span>
    `;

    const menu = document.createElement("div");
    menu.id = "desktop-theme-menu";
    menu.className = "d-theme-menu";
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", "Choose sky theme");
    menu.setAttribute("aria-hidden", "true");
    menu.hidden = true;
    menu.addEventListener("click", (e) => e.stopPropagation());

    const head = document.createElement("div");
    head.className = "d-orb-section-head d-theme-menu-head";
    head.innerHTML = `<span class="d-orb-kicker">Sky Theme</span>`;

    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.className = "d-orb-lock-btn";
    lockBtn.dataset.desktopThemeLockNote = "true";
    lockBtn.hidden = !uiState.themesLocked;
    const lockShortPrice = getDigitalDisplayPrice("heavens_full_folio").shortPrice;
    const lockCtaText = lockShortPrice ? `All 10 (${escapeXml(lockShortPrice)}) &rarr;` : "All 10 &rarr;";
    lockBtn.innerHTML = `<span class="vo-lock-copy">Preview</span> &middot; <span class="vo-lock-cta" data-theme-lock-cta="all10">${lockCtaText}</span>`;
    lockBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeThemeMenu();
      deps.onOpenUpgrade?.({ featureKey: "all_finishes" });
    });
    head.appendChild(lockBtn);
    menu.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "d-theme-grid";

    for (const theme of DESKTOP_THEME_CATALOG) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "d-theme-option";
      btn.dataset.desktopTheme = theme.id;
      btn.setAttribute("aria-pressed", theme.id === uiState.presetId ? "true" : "false");
      btn.setAttribute("title", `${theme.fullLabel} theme`);
      btn.innerHTML = `
        <span class="d-theme-swatch theme-seal ${theme.sealClass}" aria-hidden="true"></span>
        <span class="d-theme-opt-label">${escapeXml(theme.label)}</span>
      `;
      btn.addEventListener("pointerenter", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetStart?.(theme.id);
        }
      });
      btn.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse") {
          deps.onPreviewPresetEnd?.(theme.id);
        }
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const accepted = typeof deps.onSelectPreset === "function"
          ? deps.onSelectPreset(theme.id)
          : true;
        if (accepted !== false) {
          syncViewState({ presetId: theme.id });
        }
      });
      grid.appendChild(btn);
    }
    menu.appendChild(grid);

    triggerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleThemeMenu();
    });

    containerEl.appendChild(triggerBtn);
    containerEl.appendChild(menu);

    els.themeTrigger = triggerBtn;
    els.themeMenu = menu;

    if (typeof document !== "undefined") {
      addTrackedListener(document, "pointerdown", (e) => {
        if (e.target?.closest?.("#ob-app-tour, .ob-tour-card")) return;
        if (uiState.themeMenuOpen && els.themeRoot && !els.themeRoot.contains(e.target)) {
          closeThemeMenu();
        }
      });
      addTrackedListener(document, "keydown", (e) => {
        if (e.key === "Escape" && uiState.themeMenuOpen) {
          closeThemeMenu();
        }
      });
    }

    syncViewState();

    return {
      openThemeMenu,
      closeThemeMenu,
      toggleThemeMenu,
      syncViewState,
    };
  }

  function openViewOrb() {
    if (uiState.themeMenuOpen) {
      closeThemeMenu();
    }
    if (uiState.savedDrawerOpen) {
      closeSavedMoments();
    }
    deps.onOpenViewOrb?.();
    uiState.viewOrbOpen = true;
    updateViewOrbLayout();
  }

  function closeViewOrb() {
    if (!uiState.viewOrbOpen) return;
    uiState.viewOrbOpen = false;
    uiState.compactThemesOpen = false;
    updateViewOrbLayout();
  }

  function toggleViewOrb() {
    if (uiState.viewOrbOpen) {
      closeViewOrb();
    } else {
      openViewOrb();
    }
  }

  function mountViewOrb(containerEl) {
    if (!containerEl) return null;
    els.viewOrbRoot = containerEl;
    containerEl.classList.add("view-orb-instrument");
    containerEl.innerHTML = "";

    const hubBtn = document.createElement("button");
    hubBtn.id = "btn-view-orb-hub";
    hubBtn.type = "button";
    hubBtn.className = "view-orb-hub";
    hubBtn.setAttribute("aria-haspopup", "true");
    hubBtn.setAttribute("aria-expanded", "false");
    hubBtn.setAttribute("aria-label", "View Options");
    hubBtn.setAttribute("title", "View Options \u00B7 Veil, Planets, Views & Text Size");
    hubBtn.innerHTML = `
      <span class="d-orb-eye-wrap" aria-hidden="true">
        <img class="d-orb-eye-img" src="./assets/icons/mobile-third-eye.png" width="22" height="22" alt="" decoding="async" />
      </span>
      <span class="d-orb-hub-label">View</span>
    `;

    const stage = document.createElement("div");
    stage.className = "view-orb-stage d-orb-panel";
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "Sky veil, planetary layers, views, and text size");
    stage.addEventListener("click", (e) => e.stopPropagation());

    // Helper for clean stacked chalkboard rows (Veil, Layers, Views, Text)
    const buildStackedRow = (kickerText, rowClass = "") => {
      const row = document.createElement("div");
      row.className = `d-orb-row${rowClass ? ` ${rowClass}` : ""}`;
      const kicker = document.createElement("span");
      kicker.className = "d-orb-kicker";
      kicker.textContent = kickerText;
      const group = document.createElement("div");
      group.className = "d-orb-row-group";
      row.appendChild(kicker);
      row.appendChild(group);
      return { row, group };
    };

    // 1. Sky Veil Row (`Figures · Veiled · Stars`)
    const veilRow = buildStackedRow("Veil");
    for (const veil of ORBITAL_VEIL_ITEMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "view-orb-chip d-orb-btn";
      btn.dataset.orbRing = "outer";
      btn.dataset.orbVeil = veil.id;
      btn.setAttribute("aria-pressed", uiState.skyVeil === veil.id ? "true" : "false");
      btn.setAttribute("title", veil.title);
      btn.textContent = veil.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const prevVeil = uiState.skyVeil;
        const accepted = typeof deps.onSelectVeil === "function"
          ? deps.onSelectVeil(veil.id, { canonicalVeil: veil.canonical })
          : true;
        if (accepted === false) {
          const activeVeil = stateBus?.getState?.()?.veil || prevVeil;
          syncViewState({ skyVeil: activeVeil });
        } else {
          syncViewState({ skyVeil: veil.id });
        }
      });
      veilRow.group.appendChild(btn);
    }
    stage.appendChild(veilRow.row);

    // 2. Planetary Layers Row (`Planets · Natal · Rx`) — Natal Wheel lives cleanly in dedicated Plate Views (`Wheel`)
    const layersRow = buildStackedRow("Layers");
    const desktopPanelLayers = [
      { key: "tonight", glyph: "\u25CE", label: "Planets", title: "Show or hide all planets (including Uranus, Neptune & Pluto)" },
      { key: "birth", glyph: "\u25C6", label: "Natal", title: "Toggle Natal Birth Planets (gold medallions)" },
      { key: "rx", glyph: "\u211E", label: "Rx", title: "Highlight retrograde planets & orbital loop" },
    ];
    for (const layer of desktopPanelLayers) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `view-orb-chip d-orb-btn d-orb-btn--${layer.key}`;
      btn.dataset.orbRing = "outer";
      btn.dataset.orbLayer = layer.key;
      btn.setAttribute("aria-pressed", (layer.key === "rx" || layer.key === "wheel") ? "false" : "true");
      btn.setAttribute("title", layer.title);
      btn.innerHTML = `<span class="orb-chip-glyph" aria-hidden="true">${layer.glyph}</span><span>${escapeXml(layer.label)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextVal = layer.key === "tonight"
          ? !uiState.showLivePlanets
          : layer.key === "birth"
            ? !uiState.showNatalGold
            : layer.key === "wheel"
              ? !uiState.showWheelOverlay
              : (layer.key === "rx" ? !uiState.rxActive : !uiState.showAspects);
        if (layer.key === "tonight") uiState.showLivePlanets = nextVal;
        else if (layer.key === "birth") uiState.showNatalGold = nextVal;
        else if (layer.key === "wheel") uiState.showWheelOverlay = nextVal;
        else if (layer.key === "rx") uiState.rxActive = nextVal;
        else uiState.showAspects = nextVal;
        syncViewState();
        if (typeof deps.onToggleLayer === "function") {
          deps.onToggleLayer(layer.key, nextVal);
        }
      });
      layersRow.group.appendChild(btn);
    }
    stage.appendChild(layersRow.row);

    // 5. Views Row (`Wheel · 3D Foil · Tarot`)
    const viewRow = buildStackedRow("Views");
    for (const view of ORBITAL_VIEW_ITEMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "view-orb-chip d-orb-btn";
      btn.dataset.orbRing = "outer";
      btn.dataset.orbView = view.id;
      btn.setAttribute("aria-pressed", uiState.appView === view.id ? "true" : "false");
      btn.setAttribute("title", view.title);
      btn.textContent = view.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!uiState.viewOrbOpen) return;
        const nextView = uiState.appView === view.id ? "sky" : view.id;
        syncViewState({ appView: nextView });
        if (typeof deps.onSelectView === "function") {
          deps.onSelectView(nextView);
        }
        closeViewOrb();
      });
      viewRow.group.appendChild(btn);
    }
    stage.appendChild(viewRow.row);

    // 6. Text Size Scrubber Row (`A- [hairline ruler] A+ 100%`)
    const textRow = buildStackedRow("Text", "d-orb-row--text");
    textRow.group.classList.add("d-orb-text-controls");
    textRow.group.innerHTML = `
      <button type="button" class="d-orb-text-step" data-d-orb-text-step="-1" aria-label="Smaller reading text">A&minus;</button>
      <div class="d-orb-text-ruler" role="slider" tabindex="0" aria-label="Reading text size" aria-valuemin="85" aria-valuemax="150" aria-valuenow="100">
        <span class="d-orb-text-track" aria-hidden="true"></span>
        <span class="d-orb-text-thumb" aria-hidden="true"></span>
      </div>
      <button type="button" class="d-orb-text-step" data-d-orb-text-step="1" aria-label="Larger reading text">A+</button>
      <span class="d-orb-text-pct">100%</span>
    `;
    els.orbTextRuler = textRow.group.querySelector(".d-orb-text-ruler");
    els.orbTextThumb = textRow.group.querySelector(".d-orb-text-thumb");
    els.orbTextReadout = textRow.group.querySelector(".d-orb-text-pct");
    els.orbTextDec = textRow.group.querySelector("[data-d-orb-text-step='-1']");
    els.orbTextInc = textRow.group.querySelector("[data-d-orb-text-step='1']");

    const applyDesktopTextScale = (rawScale) => {
      const clamped = clampTextScale(rawScale);
      if (clamped === null) return;
      if (textScaleController && typeof textScaleController.setScale === "function") {
        textScaleController.setScale(clamped);
      } else {
        syncTextScale(clamped);
      }
    };

    els.orbTextDec?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleStepTextScale(-1);
    });
    els.orbTextInc?.addEventListener("click", (e) => {
      e.stopPropagation();
      handleStepTextScale(1);
    });
    if (els.orbTextRuler) {
      let draggingText = false;
      let dragPointerId = null;
      const minScale = TEXT_SCALE_PRESETS[0].value;
      const maxScale = TEXT_SCALE_PRESETS[TEXT_SCALE_PRESETS.length - 1].value;
      const applyFromClientX = (clientX) => {
        const rect = els.orbTextRuler.getBoundingClientRect();
        if (!rect || rect.width < 12) return;
        const frac = clamp((clientX - rect.left) / rect.width, 0, 1);
        const raw = minScale + frac * (maxScale - minScale);
        applyDesktopTextScale(raw);
      };
      els.orbTextRuler.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        draggingText = true;
        dragPointerId = e.pointerId;
        els.orbTextRuler.classList.add("is-scrubbing");
        try { els.orbTextRuler.setPointerCapture(e.pointerId); } catch {}
        applyFromClientX(e.clientX);
      });
      els.orbTextRuler.addEventListener("pointermove", (e) => {
        if (!draggingText || e.pointerId !== dragPointerId) return;
        e.stopPropagation();
        applyFromClientX(e.clientX);
      });
      const finishTextDrag = (e) => {
        if (!draggingText || (e.pointerId != null && e.pointerId !== dragPointerId)) return;
        draggingText = false;
        dragPointerId = null;
        els.orbTextRuler.classList.remove("is-scrubbing");
        try { els.orbTextRuler.releasePointerCapture(e.pointerId); } catch {}
      };
      els.orbTextRuler.addEventListener("pointerup", finishTextDrag);
      els.orbTextRuler.addEventListener("pointercancel", finishTextDrag);
      els.orbTextRuler.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          handleStepTextScale(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          handleStepTextScale(-1);
        }
      });
    }
    stage.appendChild(textRow.row);

    hubBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleViewOrb();
    });

    containerEl.appendChild(stage);
    containerEl.appendChild(hubBtn);

    els.viewOrbHub = hubBtn;
    els.viewOrbStage = stage;

    updateViewOrbLayout();
    syncViewState();
    syncTextScale(uiState.textScale);

    // Outside click & Escape dismissal (ignore interactions inside active guided tour card)
    if (typeof document !== "undefined") {
      addTrackedListener(document, "pointerdown", (e) => {
        if (e.target?.closest?.("#ob-app-tour, .ob-tour-card")) return;
        if (uiState.viewOrbOpen && els.viewOrbRoot && !els.viewOrbRoot.contains(e.target)) {
          closeViewOrb();
        }
      });
      addTrackedListener(document, "keydown", (e) => {
        if (e.key === "Escape") {
          if (uiState.viewOrbOpen) closeViewOrb();
          if (uiState.savedDrawerOpen) closeSavedMoments();
        }
      });
    }

    return {
      openViewOrb,
      closeViewOrb,
      toggleViewOrb,
      syncViewState,
      syncViewOrbLayout,
    };
  }

  // ---------------------------------------------------------------------------
  // INSTRUMENT 2: Brass Compass Trigger & Right-Side Dynamic Compass Stage
  // ---------------------------------------------------------------------------

  function hasExactMinuteTime(text) {
    return typeof text === "string" && /\b\d{1,2}:\d{2}\b/.test(text);
  }

  function formatShortTimeHm(isoStr, ianaTz = null, tzOffsetMin = null, lonDeg = null) {
    if (!isoStr) return "";
    try {
      const dt = new Date(isoStr);
      if (!Number.isFinite(dt.getTime())) return "";
      const opts = { hour: "numeric", minute: "2-digit" };
      if (ianaTz) {
        opts.timeZone = ianaTz;
        return new Intl.DateTimeFormat("en-US", opts).format(dt);
      }
      const offMin = resolveTzOffsetMinFallback(isoStr, tzOffsetMin, lonDeg);
      const shifted = new Date(dt.getTime() + offMin * 60000);
      opts.timeZone = "UTC";
      return new Intl.DateTimeFormat("en-US", opts).format(shifted);
    } catch {
      return "";
    }
  }

  function formatCompactClockText(rawText, mode = "local", snap = {}) {
    const clean = String(rawText || "").trim();
    if (clean) {
      // Preserve explicit caller clockText verbatim when already concise; strip redundant 4-digit year for tight header fit
      const compact = clean.replace(/,\s*\b\d{4}\b/, "");
      if (hasExactMinuteTime(compact)) return compact;
      const hm = formatShortTimeHm(snap.timestampIso, snap.ianaTz, snap.tzOffsetMin, snap.lonDeg);
      if (hm) return `${compact} \u00B7 ${hm}`;
      return compact;
    }
    if (snap.timestampIso) {
      const formatted = formatShortMomentDate(snap.timestampIso, snap.ianaTz, snap.tzOffsetMin, snap.lonDeg).replace(/,\s*\b\d{4}\b/, "");
      if (formatted) return mode === "birth" ? `Birth \u00B7 ${formatted}` : formatted;
    }
    return "";
  }

  function resolveCompassClockText(explicitClockText = null, snap = {}) {
    if (typeof explicitClockText === "string" && explicitClockText.trim()) {
      return explicitClockText.trim();
    }
    if (typeof snap.clockText === "string" && snap.clockText.trim()) {
      return snap.clockText.trim();
    }
    if (typeof uiState.context.clockText === "string" && uiState.context.clockText.trim()) {
      return uiState.context.clockText.trim();
    }
    const mode = snap.mode || uiState.context.mode || uiState.mode || "local";
    const candidate = uiState.context.dateTimeLabel || snap.summary || "";
    const formatted = formatCompactClockText(candidate, mode, snap);
    if (formatted) return formatted;
    return uiState.compassClockText || "";
  }

  function syncCompassClockDom(clockText = null) {
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const resolved = resolveCompassClockText(clockText, snap);
    if (resolved) uiState.compassClockText = resolved;
    const targetEl = els.compassLiveClock
      || (typeof document !== "undefined" ? document.getElementById("compass-live-clock") : null);
    if (targetEl) {
      els.compassLiveClock = targetEl;
      targetEl.textContent = uiState.compassClockText || "";
      targetEl.hidden = !uiState.compassClockText;
    }
  }

  function resolveSnapshotBearingDeg(ctx = {}, snap = {}) {
    return toFiniteNumberOrNull(
      ctx?.bearingDeg
        ?? ctx?.compassBearingDeg
        ?? snap?.bearingDeg
        ?? snap?.compassBearingDeg
        ?? snap?.apertureState?.compassBearingDeg
        ?? snap?.apertureState?.bearingDeg
    ) ?? 0;
  }

  function resolveSnapshotTimestampMs(ctx = {}, snap = {}) {
    const rawMs = toFiniteNumberOrNull(ctx?.timestampMs ?? snap?.timestampMs);
    if (rawMs !== null) return rawMs;
    const iso = ctx?.timestampIso || snap?.timestampIso;
    if (typeof iso === "string" && iso) {
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }

  function formatHorizonCell(label, astroInfo) {
    const horiz = astroInfo?.horizontal || null;
    const eq = astroInfo?.equatorial || null;
    if (!horiz && !eq) {
      return {
        primary: "\u2014",
        secondary: label || "",
        above: null,
      };
    }
    const primary = horiz
      ? `${horiz.aboveHorizon ? "Above" : "Below"} Horizon \u00B7 ${horiz.altDeg >= 0 ? "+" : ""}${horiz.altDeg.toFixed(1)}\u00B0 ${horiz.compassDir}`
      : `${eq.raFormatted}, ${eq.decFormatted}`;
    const secondary = horiz && eq
      ? `Az ${horiz.azDeg.toFixed(0)}\u00B0 \u00B7 ${eq.raFormatted}, ${eq.decFormatted}`
      : (horiz ? `Az ${horiz.azDeg.toFixed(0)}\u00B0` : "J2000 Equatorial");
    return {
      primary,
      secondary,
      above: horiz ? horiz.aboveHorizon : null,
    };
  }

  // Interactive "Constellations Traversed" playback & click-to-illuminate controller
  const traversalState = {
    playing: false,
    rafId: null,
    startedAtMs: 0,
    durationMs: 6000,
    t: null,
    pinnedIndex: null,
    activeIndex: -1,
    traversed: [],
    pairSig: "",
    canSweep: false,
  };

  const PLAY_GLYPH_SVG = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.15" /><polygon points="5.6,4.2 10.3,7 5.6,9.8" fill="currentColor" /></svg>`;
  const PAUSE_GLYPH_SVG = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" stroke-width="1.15" /><rect x="4.8" y="4.3" width="1.5" height="5.4" fill="currentColor" /><rect x="7.7" y="4.3" width="1.5" height="5.4" fill="currentColor" /></svg>`;

  function resolveTraversedIndexForT(list, tVal) {
    if (!Array.isArray(list) || list.length === 0) return -1;
    const t = clamp(toFiniteNumberOrNull(tVal) ?? 0, 0, 1);
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      const s = toFiniteNumberOrNull(c.tStart);
      const e = toFiniteNumberOrNull(c.tEnd);
      if (s !== null && e !== null && t >= s - 1e-4 && t <= e + 1e-4) {
        return i;
      }
    }
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i += 1) {
      const fallbackMid = list.length > 1 ? i / (list.length - 1) : 0.5;
      const mid = toFiniteNumberOrNull(list[i].tMid) ?? fallbackMid;
      const d = Math.abs(t - mid);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function syncTraversalDomVisuals() {
    if (!els.compassStage) return;
    const isActive = traversalState.t !== null;
    const activeIdx = traversalState.pinnedIndex !== null
      ? traversalState.pinnedIndex
      : (isActive ? traversalState.activeIndex : -1);
    const activeCon = activeIdx >= 0 ? (traversalState.traversed[activeIdx] || null) : null;

    // 1. Update SVG traveler bead along exact quadratic Bézier in-place (zero DOM thrash!)
    const svgEl = els.compassStage.querySelector(".cds-cross-section-svg");
    const travelerEl = svgEl?.querySelector(".cds-traveler");
    if (svgEl && travelerEl) {
      if (isActive) {
        const ax = toFiniteNumberOrNull(svgEl.dataset.arcAx);
        const ay = toFiniteNumberOrNull(svgEl.dataset.arcAy);
        const cx = toFiniteNumberOrNull(svgEl.dataset.arcCx);
        const cy = toFiniteNumberOrNull(svgEl.dataset.arcCy);
        const bx = toFiniteNumberOrNull(svgEl.dataset.arcBx);
        const by = toFiniteNumberOrNull(svgEl.dataset.arcBy);
        if (ax !== null && ay !== null && cx !== null && cy !== null && bx !== null && by !== null) {
          const t = clamp(traversalState.t, 0, 1);
          const mt = 1 - t;
          const px = mt * mt * ax + 2 * mt * t * cx + t * t * bx;
          const py = mt * mt * ay + 2 * mt * t * cy + t * t * by;
          travelerEl.setAttribute("transform", `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
          travelerEl.style.opacity = "1";
          travelerEl.removeAttribute("aria-hidden");
          const lblEl = travelerEl.querySelector(".cds-traveler-label");
          if (lblEl) {
            lblEl.textContent = activeCon?.name ? shortLabel(activeCon.name, 14) : "";
          }
        }
      } else {
        travelerEl.style.opacity = "0";
        travelerEl.setAttribute("aria-hidden", "true");
      }
    }

    // 2. Illuminate active traversed constellation & smoothly dim passed ones
    const chips = els.compassStage.querySelectorAll(".cds-con-chip");
    chips.forEach((chip, idx) => {
      const isAct = isActive && idx === activeIdx;
      const isPassed = isActive && (
        traversalState.pinnedIndex !== null
          ? idx !== activeIdx
          : idx < activeIdx
      );
      const isUpcoming = isActive && traversalState.pinnedIndex === null && idx > activeIdx;
      chip.classList.toggle("is-traversed-active", isAct);
      chip.classList.toggle("is-traversed-passed", isPassed);
      chip.classList.toggle("is-traversed-upcoming", isUpcoming);
      chip.setAttribute("aria-pressed", isAct ? "true" : "false");
    });

    // 3. Sync Play/Pause engraved button & live constellation readout
    const playBtn = els.compassStage.querySelector(".cds-traversed-play-btn");
    if (playBtn) {
      playBtn.classList.toggle("is-playing", traversalState.playing);
      playBtn.setAttribute("aria-pressed", traversalState.playing ? "true" : "false");
      playBtn.disabled = !traversalState.canSweep;
      const glyphHost = playBtn.querySelector(".cds-traversed-play-glyph");
      if (glyphHost) {
        glyphHost.innerHTML = traversalState.playing ? PAUSE_GLYPH_SVG : PLAY_GLYPH_SVG;
      }
    }
    const statusEl = els.compassStage.querySelector(".cds-traversed-status");
    if (statusEl) {
      statusEl.textContent = isActive && activeCon?.name ? activeCon.name : "";
    }
  }

  function emitTraversalProgress() {
    if (typeof deps.onTraversalProgress !== "function") return;
    const isActive = traversalState.t !== null;
    const activeIdx = traversalState.pinnedIndex !== null
      ? traversalState.pinnedIndex
      : (isActive ? traversalState.activeIndex : -1);
    const activeCon = activeIdx >= 0 ? (traversalState.traversed[activeIdx] || null) : null;
    deps.onTraversalProgress({
      active: isActive,
      playing: traversalState.playing,
      t: isActive ? traversalState.t : null,
      index: activeIdx,
      constellation: activeCon,
      traversed: traversalState.traversed,
    });
  }

  function stopTraversalPlayback({ keepPin = false, silent = false } = {}) {
    if (traversalState.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(traversalState.rafId);
    }
    traversalState.rafId = null;
    const wasActive = traversalState.playing || traversalState.t !== null || traversalState.pinnedIndex !== null;
    traversalState.playing = false;
    if (!keepPin) {
      traversalState.t = null;
      traversalState.pinnedIndex = null;
      traversalState.activeIndex = -1;
    }
    syncTraversalDomVisuals();
    if (!silent && wasActive) {
      emitTraversalProgress();
    }
  }

  function startTraversalPlayback() {
    if (!traversalState.canSweep || traversalState.traversed.length === 0) return;
    if (traversalState.playing) {
      stopTraversalPlayback();
      return;
    }
    if (traversalState.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(traversalState.rafId);
      traversalState.rafId = null;
    }
    traversalState.pinnedIndex = null;
    traversalState.playing = true;
    traversalState.t = 0;
    traversalState.activeIndex = resolveTraversedIndexForT(traversalState.traversed, 0);
    traversalState.durationMs = clamp(traversalState.traversed.length * 1250, 4200, 9600);
    const nowFn = typeof performance !== "undefined" && typeof performance.now === "function"
      ? () => performance.now()
      : () => Date.now();
    traversalState.startedAtMs = nowFn();
    syncTraversalDomVisuals();
    emitTraversalProgress();

    const step = (ts) => {
      if (!traversalState.playing) return;
      const elapsed = Math.max(0, (ts || nowFn()) - traversalState.startedAtMs);
      const rawT = clamp(elapsed / traversalState.durationMs, 0, 1);
      // Gentle ease-in/out along the arc so departure from A and arrival at B feel crafted
      const smoothT = rawT < 0.5
        ? 2 * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
      traversalState.t = smoothT;
      traversalState.activeIndex = resolveTraversedIndexForT(traversalState.traversed, smoothT);
      syncTraversalDomVisuals();
      emitTraversalProgress();
      if (rawT >= 1) {
        traversalState.rafId = null;
        // Brief pause on arrival at B before returning smoothly to resting A <-> B spotlight
        traversalState.playing = false;
        syncTraversalDomVisuals();
        setTimeout(() => {
          if (!traversalState.playing && traversalState.pinnedIndex === null && traversalState.t !== null && traversalState.t >= 0.99) {
            stopTraversalPlayback();
          }
        }, 750);
        return;
      }
      if (typeof requestAnimationFrame === "function") {
        traversalState.rafId = requestAnimationFrame(step);
      }
    };

    if (typeof requestAnimationFrame === "function") {
      traversalState.rafId = requestAnimationFrame(step);
    }
  }

  function jumpToTraversedConstellation(con, idx) {
    if (!con || !Number.isInteger(idx)) return;
    if (traversalState.pinnedIndex === idx && !traversalState.playing) {
      stopTraversalPlayback();
      return;
    }
    if (traversalState.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(traversalState.rafId);
      traversalState.rafId = null;
    }
    traversalState.playing = false;
    traversalState.pinnedIndex = idx;
    traversalState.activeIndex = idx;
    const fallbackMid = traversalState.traversed.length > 1
      ? idx / (traversalState.traversed.length - 1)
      : 0.5;
    traversalState.t = clamp(toFiniteNumberOrNull(con.tMid) ?? fallbackMid, 0, 1);
    syncTraversalDomVisuals();
    emitTraversalProgress();
    if (typeof deps.onSelectConstellation === "function") {
      deps.onSelectConstellation(con);
    }
  }

  let lastTraversedDomSig = "";
  let lastSvgDomSig = "";
  let lastMetricsDomSig = "";
  let currentDialBearingDeg = 0;

  function syncBearingDialVisuals(bearingDeg, activeData = null, isSingle = false, effSlot = "A", labelA = "", labelB = "") {
    if (!els.compassStage) return;
    const dialWrap = els.compassStage.querySelector(".cds-bearing-dial-wrap");
    if (!dialWrap) return;
    const normBear = normalizeAz360(bearingDeg) ?? 0;
    currentDialBearingDeg = normBear;

    const dialEl = dialWrap.querySelector(".cds-bearing-dial");
    const rotorEl = dialWrap.querySelector(".cds-dial-rotor");
    const dotsLayer = dialWrap.querySelector(".cds-dial-dots");
    const readoutEl = dialWrap.querySelector(".cds-dial-readout");
    const resetBtn = dialWrap.querySelector(".cds-dial-reset");

    if (rotorEl) {
      rotorEl.setAttribute("transform", `rotate(${normBear.toFixed(1)} 30 30)`);
    }
    if (dialEl) {
      const rounded = Math.round(normBear) % 360;
      dialEl.setAttribute("aria-valuenow", String(rounded));
      dialEl.setAttribute("aria-valuetext", `${rounded}\u00B0 ${azToCardinal(rounded)}`);
      dialEl.classList.toggle("is-rotated", rounded !== 0);
    }
    if (readoutEl) {
      const rounded = Math.round(normBear) % 360;
      readoutEl.textContent = `${rounded}\u00B0 ${azToCardinal(rounded)}`;
    }
    if (resetBtn) {
      const isOffNorth = (Math.round(normBear) % 360) !== 0;
      resetBtn.hidden = !isOffNorth;
    }

    // Update live top-down A & B sky dots + chord inside the interactive zenith dial
    if (dotsLayer) {
      const { ptA, ptB } = computePlotCoords(
        activeData,
        isSingle ? (effSlot === "A" ? (labelA || "Point A") : null) : (labelA || "Point A"),
        isSingle ? (effSlot === "B" ? (labelB || "Point B") : null) : (labelB || null),
        { bearingDeg: normBear, singleAnchor: isSingle, slotLabel: effSlot }
      );
      const isAspect = Boolean(activeData?.mode === "astrological_aspect" && activeData?.aspectMatch);
      const cx = 30;
      const cy = 30;
      const ir = 15.5;
      const projDot = (pt) => {
        if (!pt || pt.sx === null || pt.sy === null) return null;
        const len = Math.hypot(pt.sx, pt.sy);
        const sc = len > 1 ? 1 / len : 1;
        const below = pt.altDeg !== null && pt.altDeg < 0;
        const rf = below ? (ir + 0.8) : (ir - 2.4);
        return { x: cx + pt.sx * sc * rf, y: cy + pt.sy * sc * rf, below };
      };
      const dA = projDot(ptA);
      const dB = projDot(ptB);
      const dialRoleA = resolveCompassAnchorRole(ptA, labelA);
      const dialRoleB = resolveCompassAnchorRole(ptB, labelB);
      const parts = [];
      if (dA && dB) {
        parts.push(`<line class="cds-dial-chord${isAspect ? " is-aspect" : ""}" x1="${dA.x.toFixed(1)}" y1="${dA.y.toFixed(1)}" x2="${dB.x.toFixed(1)}" y2="${dB.y.toFixed(1)}" />`);
      }
      if (dA) {
        parts.push(`<circle class="cds-dial-dot cds-dial-dot--a is-role-${dialRoleA}${dA.below ? " is-below" : ""}" cx="${dA.x.toFixed(1)}" cy="${dA.y.toFixed(1)}" r="2.3" />`);
      }
      if (dB) {
        parts.push(`<circle class="cds-dial-dot cds-dial-dot--b is-role-${dialRoleB}${dB.below ? " is-below" : ""}" cx="${dB.x.toFixed(1)}" cy="${dB.y.toFixed(1)}" r="2.3" />`);
      }
      dotsLayer.innerHTML = parts.join("");
    }
  }

  function renderCompassStageDom({
    measurement,
    anchorEval = null,
    labelA = "",
    labelB = "",
    slotLabel = "A",
    traversed = [],
    isMirror = false,
    mirrorCaption = "",
    bearingDeg = 0,
    clockText = null,
    timestampMs = null,
  }) {
    if (!els.compassStage) return;

    const svgWrap = els.compassStage.querySelector(".cds-cross-section-host") || els.compassStage.querySelector(".cds-svg-wrap");
    const hasInteractiveDial = Boolean(els.compassStage.querySelector(".cds-bearing-dial-wrap"));
    const headerMode = els.compassStage.querySelector(".cds-mode-tag");
    const headerDomain = els.compassStage.querySelector(".cds-domain-tag");
    const metricsGrid = els.compassStage.querySelector(".cds-metrics");
    const traversedWrap = els.compassStage.querySelector(".cds-traversed");
    const traversedList = els.compassStage.querySelector(".cds-traversed-list");

    const isSingle = !measurement && Boolean(anchorEval);
    const activeData = measurement || anchorEval;
    const effSlot = slotLabel === "B" ? "B" : "A";
    const singleLabel = effSlot === "B"
      ? (labelB || labelA || "Point B")
      : (labelA || labelB || "Point A");

    const nextTraversed = Array.isArray(traversed) ? traversed : [];
    const nextPairSig = `${labelA || ""}|${labelB || ""}|${nextTraversed.map((c) => c.iauCode || c.entityIndex).join(",")}`;
    if (nextPairSig !== traversalState.pairSig) {
      traversalState.pairSig = nextPairSig;
      stopTraversalPlayback({ silent: false });
    }
    traversalState.traversed = nextTraversed;
    traversalState.canSweep = Boolean(measurement && nextTraversed.length > 0 && !isMirror);

    if (headerMode) {
      headerMode.textContent = isMirror
        ? (mirrorCaption || "LIVE ARC")
        : (isSingle ? (effSlot === "B" ? "POINT B" : "POINT A") : "");
      headerMode.hidden = !headerMode.textContent;
    }

    syncCompassClockDom(clockText);
    syncBearingDialVisuals(bearingDeg, activeData, isSingle, effSlot, labelA, labelB);

    if (headerDomain) {
      if (measurement?.mode === "astrological_aspect") {
        headerDomain.textContent = "ASPECT";
        headerDomain.dataset.domain = "astrology";
      } else if (activeData) {
        headerDomain.textContent = "SKY ARC";
        headerDomain.dataset.domain = "astronomy";
      } else {
        headerDomain.textContent = "IAU SKY";
        headerDomain.dataset.domain = "neutral";
      }
    }

    const activeTravIdx = traversalState.pinnedIndex !== null
      ? traversalState.pinnedIndex
      : (traversalState.t !== null ? traversalState.activeIndex : -1);
    const activeTravCon = activeTravIdx >= 0 ? (nextTraversed[activeTravIdx] || null) : null;

    if (svgWrap) {
      const q = (v, step = 0.5) => {
        const n = toFiniteNumberOrNull(v);
        return n === null ? "n" : String(Math.round(n / step) * step);
      };
      const svgSig = [
        isMirror ? "m" : "l",
        isSingle ? effSlot : "ab",
        labelA || "",
        labelB || "",
        activeData?.mode || "",
        q(activeData?.sepDeg, 0.1),
        q(activeData?.eclDelta, 0.1),
        activeData?.aspectMatch?.name || "",
        q(activeData?.astroA?.horizontal?.altDeg, 0.5),
        q(activeData?.astroA?.horizontal?.azDeg, 1.0),
        q(activeData?.astroB?.horizontal?.altDeg, 0.5),
        q(activeData?.astroB?.horizontal?.azDeg, 1.0),
        q(bearingDeg, 1.0),
      ].join("|");
      if (svgSig !== lastSvgDomSig || !svgWrap.firstElementChild) {
        lastSvgDomSig = svgSig;
        svgWrap.innerHTML = renderCompassCrossSectionSvg(activeData, {
          labelA: isSingle ? (effSlot === "A" ? singleLabel : null) : (labelA || "Point A"),
          labelB: isSingle ? (effSlot === "B" ? singleLabel : null) : (labelB || null),
          isMirror,
          singleAnchor: isSingle,
          slotLabel: effSlot,
          bearingDeg,
          timestampMs,
          traverseProgress: traversalState.t,
          traverseLabel: activeTravCon?.name || "",
          hideZenithInset: hasInteractiveDial,
        });
        syncTraversalDomVisuals();
      }
    }

    if (metricsGrid) {
      const qm = (v) => {
        const n = toFiniteNumberOrNull(v);
        return n === null ? "n" : n.toFixed(1);
      };
      const metricsSig = measurement
        ? [
            "ab",
            labelA,
            labelB,
            measurement.mode,
            qm(measurement.eclDelta),
            measurement.aspectMatch?.name || "",
            qm(measurement.aspectMatch?.orb),
            qm(measurement.astroA?.horizontal?.altDeg),
            qm(measurement.astroA?.horizontal?.azDeg),
            qm(measurement.astroB?.horizontal?.altDeg),
            qm(measurement.astroB?.horizontal?.azDeg),
          ].join("|")
        : (anchorEval
            ? ["s", effSlot, singleLabel, qm(anchorEval.astroA?.horizontal?.altDeg), qm(anchorEval.astroA?.horizontal?.azDeg)].join("|")
            : "empty");

      if (metricsSig !== lastMetricsDomSig || !metricsGrid.firstElementChild) {
        lastMetricsDomSig = metricsSig;
        metricsGrid.innerHTML = "";

        if (measurement) {
          const rows = [];

          // 1. Aspect row — STRICTLY ONLY when mode === "astrological_aspect" (Law 3!)
          //    Spans full width above A | B so Point A and Point B ALWAYS sit side-by-side on one row!
          if (measurement.mode === "astrological_aspect") {
            const eclDelta = toFiniteNumberOrNull(measurement.eclDelta);
            const match = measurement.aspectMatch;
            const nearest = measurement.nearestAspect;
            const nearGap = toFiniteNumberOrNull(measurement.nearestGap);
            rows.push({
              kicker: "Tropical Aspect",
              value: match
                ? `${match.symbol} ${match.name} (${match.orb.toFixed(1)}\u00B0 orb)`
                : (eclDelta !== null ? `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0` : "\u2014"),
              sub: match && eclDelta !== null
                ? `\u0394\u03BB ${eclDelta.toFixed(1)}\u00B0 \u00B7 ${match.tone}`
                : (nearest && nearGap !== null
                    ? `Near ${nearest.name} (${nearGap.toFixed(1)}\u00B0 away)`
                    : "Ecliptic \u0394\u03BB"),
              tone: match ? "aspect" : "neutral",
              fullWidth: true,
            });
          }

          // 2. Point A & Point B cleanly side-by-side on the EXACT same row (colored strictly by canonical role: Natal=Gold ◆, Live=Cyan ◎, Astronomy=Archival ✦)
          const roleA = resolveCompassAnchorRole(measurement.astroA, labelA);
          const cellA = formatHorizonCell(labelA, measurement.astroA);
          rows.push({
            kicker: `${compassAnchorRoleSymbol(roleA)} A \u00B7 ${labelA}`,
            value: cellA.primary,
            sub: cellA.secondary,
            tone: cellA.above === true ? "above" : (cellA.above === false ? "below" : "neutral"),
            slotClass: `cds-metric-item--a is-role-${roleA}`,
          });

          const roleB = resolveCompassAnchorRole(measurement.astroB, labelB);
          const cellB = formatHorizonCell(labelB, measurement.astroB);
          rows.push({
            kicker: `${compassAnchorRoleSymbol(roleB)} B \u00B7 ${labelB}`,
            value: cellB.primary,
            sub: cellB.secondary,
            tone: cellB.above === true ? "above" : (cellB.above === false ? "below" : "neutral"),
            slotClass: `cds-metric-item--b is-role-${roleB}`,
          });

          for (const r of rows) {
            const item = document.createElement("div");
            const classes = ["cds-metric-item", `cds-metric-item--${r.tone}`];
            if (r.slotClass) classes.push(...String(r.slotClass).split(/\s+/).filter(Boolean));
            if (r.fullWidth) classes.push("cds-metric-item--full");
            item.className = classes.join(" ");
            item.innerHTML = `
              <span class="cds-metric-kicker">${escapeXml(r.kicker)}</span>
              <strong class="cds-metric-val">${escapeXml(r.value)}</strong>
              <span class="cds-metric-sub">${escapeXml(r.sub)}</span>
            `;
            metricsGrid.appendChild(item);
          }
        } else if (anchorEval) {
          const singleRole = resolveCompassAnchorRole(anchorEval.astroA, singleLabel);
          const cellSingle = formatHorizonCell(singleLabel, anchorEval.astroA);
          const item = document.createElement("div");
          item.className = `cds-metric-item cds-metric-item--full ${effSlot === "B" ? "cds-metric-item--b" : "cds-metric-item--a"} is-role-${singleRole}`;
          item.innerHTML = `
            <span class="cds-metric-kicker">${compassAnchorRoleSymbol(singleRole)} ${effSlot} \u00B7 ${escapeXml(singleLabel)}</span>
            <strong class="cds-metric-val">${escapeXml(cellSingle.primary)}</strong>
            <span class="cds-metric-sub">${escapeXml(cellSingle.secondary)}</span>
          `;
          metricsGrid.appendChild(item);
        } else {
          const empty = document.createElement("div");
          empty.className = "cds-metric-empty";
          empty.textContent = "Pick any two targets in the sky.";
          metricsGrid.appendChild(empty);
        }
      }
    }

    // Constellations Traversed strip (memoized DOM so chips NEVER detach mid-click during 60fps sky animation!)
    if (traversedWrap && traversedList) {
      if (nextTraversed.length > 0) {
        traversedWrap.hidden = false;
        const travSig = nextTraversed.map((c) => `${c.entityIndex ?? ""}:${c.iauCode ?? c.name ?? ""}`).join("|");
        if (travSig !== lastTraversedDomSig || !traversedList.firstElementChild) {
          lastTraversedDomSig = travSig;
          traversedList.innerHTML = "";
          nextTraversed.forEach((con, idx) => {
            if (idx > 0) {
              const sep = document.createElement("span");
              sep.className = "cds-con-sep";
              sep.setAttribute("aria-hidden", "true");
              sep.textContent = "\u00B7";
              traversedList.appendChild(sep);
            }
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "cds-con-chip";
            if (Number.isInteger(con.entityIndex)) {
              chip.dataset.conEntity = String(con.entityIndex);
            }
            if (con.iauCode) {
              chip.dataset.iauCode = con.iauCode;
            }
            chip.textContent = con.name || con.iauCode || "IAU";
            chip.title = `Illuminate ${con.name || con.iauCode} along the compass arc`;
            chip.addEventListener("click", (ev) => {
              ev.stopPropagation();
              jumpToTraversedConstellation(con, idx);
            });
            traversedList.appendChild(chip);
          });
        }
        syncTraversalDomVisuals();
      } else {
        lastTraversedDomSig = "";
        traversedList.innerHTML = "";
        traversedWrap.hidden = true;
      }
    }

    // Update right-margin Compass trigger live active-angle badge
    if (els.compassAngleBadge) {
      const sepDeg = toFiniteNumberOrNull(measurement?.sepDeg);
      if (sepDeg !== null && !isMirror) {
        els.compassAngleBadge.textContent = `${sepDeg.toFixed(1)}\u00B0`;
        els.compassAngleBadge.hidden = false;
      } else {
        els.compassAngleBadge.textContent = "";
        els.compassAngleBadge.hidden = true;
      }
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
    const bearingDeg = resolveSnapshotBearingDeg(ctx, snap);
    const clockText = ctx.clockText ?? null;
    const timestampMs = resolveSnapshotTimestampMs(ctx, snap);

    if (ptA && ptB) {
      uiState.hasActiveCompassLock = true;
      const measurement = evaluateCompassMeasurement(ptA, ptB, mergedCtx);
      const vecA = measurement?.astroA?.vec || ptA.vec || null;
      const vecB = measurement?.astroB?.vec || ptB.vec || null;
      const traversed = (vecA && vecB && skyMeta)
        ? computeTraversedConstellations(vecA, vecB, skyMeta, 24)
        : [];
      renderCompassStageDom({
        measurement,
        labelA: String(ptA.label || ptA.name || "Point A").trim(),
        labelB: String(ptB.label || ptB.name || "Point B").trim(),
        traversed,
        isMirror: false,
        bearingDeg,
        clockText,
        timestampMs,
      });
      return { measurement, traversed };
    }

    const singlePt = (ptA && !ptB) ? ptA : (!ptA && ptB ? ptB : null);
    if (singlePt) {
      const slotLabel = ptA ? "A" : "B";
      uiState.hasActiveCompassLock = true;
      const anchorEval = evaluateCompassAnchor(singlePt, { ...mergedCtx, slotLabel });
      const vecSingle = anchorEval?.astroA?.vec || singlePt.vec || null;
      const host = (vecSingle && skyMeta)
        ? findIauConstellationForJ2000Vec(vecSingle, normalizeSkyCatalogs(skyMeta))
        : null;
      const singleLabel = String(singlePt.label || singlePt.name || (slotLabel === "B" ? "Point B" : "Point A")).trim();
      renderCompassStageDom({
        measurement: null,
        anchorEval,
        labelA: slotLabel === "A" ? singleLabel : "",
        labelB: slotLabel === "B" ? singleLabel : "",
        slotLabel,
        traversed: host ? [host] : [],
        isMirror: false,
        bearingDeg,
        clockText,
        timestampMs,
      });
      return { anchorEval, traversed: host ? [host] : [], slotLabel };
    }

    uiState.hasActiveCompassLock = false;
    syncCompassClockDom(clockText);
    // Revert seamlessly to Live Arc mirror
    syncCompassMirrorFromSnapshot();
    return null;
  }

  function updateCompassMirror(mirrorPayload = null) {
    if (uiState.hasActiveCompassLock) return null;
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const bearingDeg = resolveSnapshotBearingDeg(mirrorPayload, snap);
    const clockText = mirrorPayload?.clockText ?? null;
    const timestampMs = resolveSnapshotTimestampMs(mirrorPayload, snap);

    if (!mirrorPayload) {
      renderCompassStageDom({
        measurement: null,
        anchorEval: null,
        traversed: [],
        isMirror: true,
        mirrorCaption: "LIVE ARC",
        bearingDeg,
        clockText,
        timestampMs,
      });
      return null;
    }

    const mergedCtx = {
      skyMatrix: mirrorPayload.skyMatrix ?? snap.skyMatrix ?? null,
      catalogs: mirrorPayload.catalogs ?? snap.catalogs ?? (snap.skyMeta ? { meta: snap.skyMeta } : null),
    };
    const skyMeta = mirrorPayload.skyMeta ?? snap.skyMeta ?? mergedCtx.catalogs;

    if (mirrorPayload.ptA && mirrorPayload.ptB) {
      const measurement = evaluateCompassMeasurement(mirrorPayload.ptA, mirrorPayload.ptB, mergedCtx);
      const vecA = measurement?.astroA?.vec || mirrorPayload.ptA.vec || null;
      const vecB = measurement?.astroB?.vec || mirrorPayload.ptB.vec || null;
      const traversed = (vecA && vecB && skyMeta)
        ? computeTraversedConstellations(vecA, vecB, skyMeta, 24)
        : [];
      renderCompassStageDom({
        measurement,
        labelA: String(mirrorPayload.ptA.label || mirrorPayload.ptA.name || "Point A").trim(),
        labelB: String(mirrorPayload.ptB.label || mirrorPayload.ptB.name || "Point B").trim(),
        traversed,
        isMirror: true,
        mirrorCaption: mirrorPayload.caption || "LIVE ARC",
        bearingDeg,
        clockText,
        timestampMs,
      });
      return { measurement, traversed };
    }

    const singleMirrorPt = (mirrorPayload.ptA && !mirrorPayload.ptB)
      ? mirrorPayload.ptA
      : (!mirrorPayload.ptA && mirrorPayload.ptB ? mirrorPayload.ptB : null);
    if (singleMirrorPt) {
      const slotLabel = mirrorPayload.ptA ? "A" : "B";
      const anchorEval = evaluateCompassAnchor(singleMirrorPt, { ...mergedCtx, slotLabel });
      const vecSingle = anchorEval?.astroA?.vec || singleMirrorPt.vec || null;
      const host = (vecSingle && skyMeta)
        ? findIauConstellationForJ2000Vec(vecSingle, normalizeSkyCatalogs(skyMeta))
        : null;
      const singleLabel = String(singleMirrorPt.label || singleMirrorPt.name || "Point A").trim();
      renderCompassStageDom({
        measurement: null,
        anchorEval,
        labelA: slotLabel === "A" ? singleLabel : "",
        labelB: slotLabel === "B" ? singleLabel : "",
        slotLabel,
        traversed: host ? [host] : [],
        isMirror: true,
        mirrorCaption: mirrorPayload.caption || "LIVE ARC",
        bearingDeg,
        clockText,
        timestampMs,
      });
      return { anchorEval, traversed: host ? [host] : [], slotLabel };
    }

    renderCompassStageDom({
      measurement: null,
      anchorEval: null,
      traversed: [],
      isMirror: true,
      mirrorCaption: "LIVE ARC",
      bearingDeg,
      clockText,
      timestampMs,
    });
    return null;
  }

  function syncCompassMirrorFromSnapshot(explicitSnap) {
    if (uiState.hasActiveCompassLock) return null;
    if (explicitSnap === null) {
      return updateCompassMirror(null);
    }
    const baseSnap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const snap = (explicitSnap && typeof explicitSnap === "object")
      ? { ...baseSnap, ...explicitSnap }
      : baseSnap;
    if (explicitSnap && typeof explicitSnap === "object" && explicitSnap.active === false) {
      return updateCompassMirror(null);
    }
    const bearingDeg = resolveSnapshotBearingDeg(explicitSnap || {}, snap);
    const clockText = snap.clockText ?? null;
    const timestampMs = resolveSnapshotTimestampMs(explicitSnap || {}, snap);
    const pairA = snap.activeTransitPair?.ptA || snap.ptA || snap.anchorA || null;
    const pairB = snap.activeTransitPair?.ptB || snap.ptB || snap.anchorB || null;
    if (pairA && pairB) {
      return updateCompassMirror({
        ptA: pairA,
        ptB: pairB,
        caption: snap.activeTransitPair?.caption || snap.caption || "LIVE ARC",
        skyMatrix: snap.skyMatrix,
        catalogs: snap.catalogs,
        skyMeta: snap.skyMeta,
        bearingDeg,
        clockText,
        timestampMs,
      });
    }
    const singleTarget = snap.activeTarget || pairA || pairB || null;
    if (singleTarget) {
      return updateCompassMirror({
        ptA: pairA || (!pairB ? singleTarget : null),
        ptB: !pairA && pairB ? pairB : null,
        caption: snap.caption || "LIVE ARC",
        skyMatrix: snap.skyMatrix,
        catalogs: snap.catalogs,
        skyMeta: snap.skyMeta,
        bearingDeg,
        clockText,
        timestampMs,
      });
    }
    return updateCompassMirror(null);
  }

  function setCompassActive(isOpen) {
    uiState.compassDrawerOpen = Boolean(isOpen);
    if (!uiState.compassDrawerOpen) {
      stopTraversalPlayback({ silent: false });
    }
    if (uiState.compassDrawerOpen && uiState.savedDrawerOpen) {
      closeSavedMoments();
    }
    if (els.compassTrigger) {
      els.compassTrigger.classList.toggle("is-active", uiState.compassDrawerOpen);
      els.compassTrigger.setAttribute("aria-pressed", uiState.compassDrawerOpen ? "true" : "false");
    }
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("is-compass-open", uiState.compassDrawerOpen);
    }
    syncViewOrbLayout();
    syncCompassClockDom();
  }

  function mountCompassInstrument({ triggerEl = null, stageEl = null } = {}) {
    if (triggerEl) {
      els.compassTrigger = triggerEl;
      triggerEl.classList.add("desktop-compass-orb");
      triggerEl.setAttribute("aria-pressed", "false");
      if (!triggerEl.getAttribute("title")) {
        triggerEl.setAttribute("title", "Brass Celestial Compass: Measure Sky Arcs & Planetary Aspects");
      }
      triggerEl.innerHTML = `
        <span class="dco-dial" aria-hidden="true">
          <svg class="dco-svg" viewBox="0 0 46 46" width="42" height="42">
            <circle class="dco-ring-outer" cx="23" cy="23" r="21" fill="none" />
            <circle class="dco-ring-inner" cx="23" cy="23" r="16.5" fill="none" stroke-dasharray="1.8 3.2" />
            <circle class="dco-hinge" cx="23" cy="11.5" r="2.7" fill="none" />
            <line class="dco-leg" x1="21.5" y1="13.8" x2="13.2" y2="34.5" stroke-linecap="round" />
            <line class="dco-leg" x1="24.5" y1="13.8" x2="32.8" y2="34.5" stroke-linecap="round" />
            <path class="dco-arc" d="M 15.8 25.4 A 10.6 10.6 0 0 0 30.2 25.4" fill="none" stroke-linecap="round" />
            <circle cx="23" cy="11.5" r="0.9" fill="currentColor" />
          </svg>
        </span>
        <span class="dco-label">Compass</span>
        <span id="desktop-compass-angle-badge" class="dco-angle-badge" hidden></span>
      `;
      els.compassAngleBadge = triggerEl.querySelector("#desktop-compass-angle-badge");
      triggerEl.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof deps.onToggleCompass === "function") {
          deps.onToggleCompass();
        }
      });
    }

    if (stageEl) {
      els.compassStage = stageEl;
      stageEl.classList.add("compass-dynamic-stage");
      const existingClock = typeof document !== "undefined" ? document.getElementById("compass-live-clock") : null;
      const clockMarkup = existingClock && !stageEl.contains(existingClock)
        ? ""
        : `<span id="compass-live-clock" class="compass-live-clock" aria-label="Observed sky time" hidden></span>`;
      const dialTickLines = [];
      for (let a = 0; a < 360; a += 30) {
        const rad = (a * Math.PI) / 180;
        const isMaj = a % 90 === 0;
        const r1 = isMaj ? 17.6 : 19.0;
        const r2 = 21.8;
        dialTickLines.push(
          `<line class="cds-dial-tick${isMaj ? " is-major" : ""}" x1="${(30 + Math.sin(rad) * r1).toFixed(1)}" y1="${(30 - Math.cos(rad) * r1).toFixed(1)}" x2="${(30 + Math.sin(rad) * r2).toFixed(1)}" y2="${(30 - Math.cos(rad) * r2).toFixed(1)}" />`
        );
      }
      stageEl.innerHTML = `
        <div class="cds-header">
          <span class="cds-mode-tag">LIVE ARC</span>
          ${clockMarkup}
          <span class="cds-domain-tag" data-domain="neutral">IAU SKY</span>
        </div>
        <div class="cds-svg-wrap">
          <div class="cds-bearing-dial-wrap">
            <div class="cds-bearing-dial" role="slider" tabindex="0" aria-label="Rotate sky map orientation" aria-valuemin="0" aria-valuemax="359" aria-valuenow="0" title="Drag or scroll dial to rotate the sky map \u00B7 double-click to reset North">
              <svg class="cds-bearing-dial-svg" viewBox="0 0 60 60" width="52" height="52" aria-hidden="true">
                <!-- Fixed 12-o'clock top lubber pointer -->
                <polygon class="cds-dial-lubber" points="30,3.2 27.6,0.2 32.4,0.2" />
                <!-- Engraved double concentric bezel -->
                <circle class="cds-dial-ring-outer" cx="30" cy="30" r="22.4" fill="none" />
                <circle class="cds-dial-ring-inner" cx="30" cy="30" r="19.6" fill="none" />
                <circle class="cds-dial-ring-mid" cx="30" cy="30" r="10.2" fill="none" stroke-dasharray="1.8 2.4" />
                <!-- Rotating sky-rose (looking-up parity: N top, E left, S bottom, W right) -->
                <g class="cds-dial-rotor" transform="rotate(0 30 30)">
                  ${dialTickLines.join("")}
                  <line class="cds-dial-axis" x1="14" y1="30" x2="46" y2="30" />
                  <line class="cds-dial-axis" x1="30" y1="14" x2="30" y2="46" />
                  <polygon class="cds-dial-needle" points="30,11.6 27.9,17.2 30,15.8 32.1,17.2" />
                  <circle class="cds-dial-knob" cx="30" cy="7.6" r="2.5" />
                  <text class="cds-dial-cardinal is-north" x="30" y="13.8" text-anchor="middle" dy="-8.8">N</text>
                  <text class="cds-dial-cardinal" x="12.5" y="32.2" text-anchor="middle">E</text>
                  <text class="cds-dial-cardinal" x="47.5" y="32.2" text-anchor="middle">W</text>
                  <text class="cds-dial-cardinal" x="30" y="49.2" text-anchor="middle">S</text>
                </g>
                <!-- Live top-down A & B sky dots + chord -->
                <g class="cds-dial-dots"></g>
              </svg>
            </div>
            <div class="cds-dial-readout-row">
              <span class="cds-dial-readout">0\u00B0 N</span>
              <button type="button" class="cds-dial-reset" hidden title="Reset map orientation to North-Up (0\u00B0)" aria-label="Reset orientation to North">\u21BA</button>
            </div>
          </div>
          <div class="cds-cross-section-host"></div>
        </div>
        <div class="cds-metrics"></div>
        <div class="cds-traversed" hidden>
          <div class="cds-traversed-head">
            <button type="button" class="cds-traversed-play-btn" aria-pressed="false" title="Play sweep along the compass arc, lighting each traversed constellation in turn">
              <span class="cds-traversed-play-glyph" aria-hidden="true">${PLAY_GLYPH_SVG}</span>
              <span>Constellations Traversed</span>
            </button>
            <span class="cds-traversed-status" aria-live="polite"></span>
          </div>
          <div class="cds-traversed-list" role="group" aria-label="Traversed IAU constellations"></div>
        </div>
      `;

      // Wire smooth 60fps pointer drag, wheel, keyboard & double-click reset on the persistent Engraved Rotation Dial
      const dialEl = stageEl.querySelector(".cds-bearing-dial");
      const dialResetBtn = stageEl.querySelector(".cds-dial-reset");
      const emitBearing = (nextDeg, opts = {}) => {
        const norm = opts.reset ? 0 : (normalizeAz360(nextDeg) ?? 0);
        currentDialBearingDeg = norm;
        if (typeof deps.onRotateBearing === "function") {
          deps.onRotateBearing(norm, opts);
        }
      };
      if (dialEl) {
        let dragState = null;
        dialEl.addEventListener("pointerdown", (ev) => {
          if (ev.pointerType === "mouse" && ev.button !== 0) return;
          ev.stopPropagation();
          ev.preventDefault();
          const rect = dialEl.getBoundingClientRect();
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.5;
          const startAngle = Math.atan2(ev.clientY - cy, ev.clientX - cx);
          dragState = {
            pointerId: ev.pointerId,
            cx,
            cy,
            startAngle,
            startBearing: currentDialBearingDeg,
          };
          dialEl.classList.add("is-dragging");
          try { dialEl.setPointerCapture(ev.pointerId); } catch {}
        });
        dialEl.addEventListener("pointermove", (ev) => {
          if (!dragState || ev.pointerId !== dragState.pointerId) return;
          ev.stopPropagation();
          const curAngle = Math.atan2(ev.clientY - dragState.cy, ev.clientX - dragState.cx);
          const deltaDeg = ((curAngle - dragState.startAngle) * 180) / Math.PI;
          emitBearing(dragState.startBearing + deltaDeg, { reset: false });
        });
        const finishDrag = (ev) => {
          if (!dragState || ev.pointerId !== dragState.pointerId) return;
          dragState = null;
          dialEl.classList.remove("is-dragging");
          try { dialEl.releasePointerCapture(ev.pointerId); } catch {}
        };
        dialEl.addEventListener("pointerup", finishDrag);
        dialEl.addEventListener("pointercancel", finishDrag);
        dialEl.addEventListener("dblclick", (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          emitBearing(0, { reset: true });
        });
        dialEl.addEventListener("wheel", (ev) => {
          ev.stopPropagation();
          ev.preventDefault();
          const step = ev.deltaY > 0 ? 5 : -5;
          emitBearing(currentDialBearingDeg + step, { reset: false });
        }, { passive: false });
        dialEl.addEventListener("keydown", (ev) => {
          const step = ev.shiftKey ? 15 : 5;
          if (ev.key === "ArrowRight" || ev.key === "ArrowUp") {
            ev.preventDefault();
            emitBearing(currentDialBearingDeg + step, { reset: false });
          } else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") {
            ev.preventDefault();
            emitBearing(currentDialBearingDeg - step, { reset: false });
          } else if (ev.key === "Home" || ev.key === "0") {
            ev.preventDefault();
            emitBearing(0, { reset: true });
          }
        });
      }
      if (dialResetBtn) {
        dialResetBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          emitBearing(0, { reset: true });
        });
      }

      const travPlayBtn = stageEl.querySelector(".cds-traversed-play-btn");
      if (travPlayBtn) {
        travPlayBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          startTraversalPlayback();
        });
      }
      els.compassLiveClock = existingClock && !stageEl.contains(existingClock)
        ? existingClock
        : stageEl.querySelector("#compass-live-clock");
      syncCompassClockDom();
      syncCompassMirrorFromSnapshot();
    }

    return {
      updateCompassMeasurement,
      updateCompassMirror,
      setCompassActive,
      startTraversalPlayback,
      stopTraversalPlayback,
    };
  }

  // ---------------------------------------------------------------------------
  // INSTRUMENT 3: Minimal Saved Moments / Keepsake Drawer
  // ---------------------------------------------------------------------------

  function refreshSavedMoments() {
    const moments = loadSavedMoments(storage);
    if (els.savedCountBadge) {
      els.savedCountBadge.textContent = String(moments.length);
      els.savedCountBadge.hidden = moments.length === 0;
    }
    if (els.savedHeaderSub) {
      els.savedHeaderSub.textContent = `${moments.length}/5 Free Keepsakes · Pull Into Shop`;
    }

    if (!els.savedList) return moments;
    els.savedList.innerHTML = "";

    if (moments.length === 0) {
      const empty = document.createElement("p");
      empty.className = "sm-empty";
      empty.textContent = "Love this sky view? Save up to 5 views free and pull the exact sky straight into the Celestial Shop for Tarot, Tees & Prints.";
      els.savedList.appendChild(empty);
      return moments;
    }

    for (const moment of moments) {
      const theme = THEME_BY_ID.get(moment.presetId) || DESKTOP_THEME_CATALOG[0];
      const row = document.createElement("article");
      row.className = "sm-row";
      row.dataset.momentId = moment.id;

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "sm-row-restore";
      mainBtn.title = `Restore ${moment.title}`;
      const formattedDate = formatShortMomentDate(moment.timestampIso, moment.ianaTz, moment.tzOffsetMin, moment.lonDeg);
      const modeTag = moment.mode === "birth" ? "Birth" : "Today";
      mainBtn.innerHTML = `
        <span class="sm-swatch theme-seal ${theme.sealClass}" aria-hidden="true"></span>
        <span class="sm-row-copy">
          <strong class="sm-row-title">${escapeXml(moment.title)}</strong>
          <span class="sm-row-meta">${escapeXml(modeTag)} \u00B7 ${escapeXml(formattedDate)} \u00B7 ${escapeXml(moment.locationLabel)}</span>
          ${moment.summary ? `<span class="sm-row-summary">${escapeXml(moment.summary)}</span>` : ""}
        </span>
      `;
      mainBtn.addEventListener("click", () => {
        if (typeof deps.onRestoreMoment === "function") {
          deps.onRestoreMoment(moment);
        }
        closeSavedMoments();
      });

      const actions = document.createElement("div");
      actions.className = "sm-row-actions";

      const printBtn = document.createElement("button");
      printBtn.type = "button";
      printBtn.className = "sm-print-btn";
      printBtn.textContent = "Print Keepsake";
      printBtn.title = "Order this exact sky in the Celestial Shop";
      printBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof deps.onPrintMoment === "function") {
          deps.onPrintMoment(moment);
        }
        closeSavedMoments();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "sm-del-btn";
      delBtn.setAttribute("aria-label", `Delete ${moment.title}`);
      delBtn.setAttribute("title", "Delete saved moment");
      delBtn.textContent = "\u00D7";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteSavedMoment(moment.id, storage);
        refreshSavedMoments();
      });

      actions.appendChild(printBtn);
      actions.appendChild(delBtn);

      row.appendChild(mainBtn);
      row.appendChild(actions);
      els.savedList.appendChild(row);
    }

    return moments;
  }

  function openSavedMoments() {
    if (uiState.themeMenuOpen) {
      closeThemeMenu();
    }
    if (uiState.viewOrbOpen) {
      closeViewOrb();
    }
    uiState.savedDrawerOpen = true;
    deps.onOpenSavedMoments?.();
    if (els.savedDrawer) els.savedDrawer.hidden = false;
    if (els.savedTrigger) {
      els.savedTrigger.classList.add("is-active");
      els.savedTrigger.setAttribute("aria-expanded", "true");
    }
    refreshSavedMoments();
  }

  function closeSavedMoments() {
    uiState.savedDrawerOpen = false;
    if (els.savedDrawer) els.savedDrawer.hidden = true;
    if (els.savedTrigger) {
      els.savedTrigger.classList.remove("is-active");
      els.savedTrigger.setAttribute("aria-expanded", "false");
    }
  }

  function toggleSavedMoments() {
    if (uiState.savedDrawerOpen) closeSavedMoments();
    else openSavedMoments();
  }

  function captureCurrentSkyMoment() {
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const customTitle = els.savedTitleInput ? els.savedTitleInput.value.trim() : "";
    const existing = loadSavedMoments(storage);
    const maxFree = 5;
    if (existing.length >= maxFree && !snap.hasFullFolio) {
      if (els.savedHeaderSub) {
        els.savedHeaderSub.textContent = `5/5 Free Saved — delete one to save a new sky`;
      }
      return null;
    }
    const result = saveSkyMoment(
      {
        title: customTitle || undefined,
        timestampIso: snap.timestampIso || new Date().toISOString(),
        dateStr: snap.dateStr || null,
        timeStr: snap.timeStr || null,
        exactTime: typeof snap.exactTime === "boolean" ? snap.exactTime : Boolean(snap.timeStr),
        mode: snap.mode || uiState.mode || "local",
        locationLabel: snap.locationLabel || uiState.context.locationLabel || "Observer Sky",
        latDeg: toFiniteNumberOrNull(snap.latDeg),
        lonDeg: toFiniteNumberOrNull(snap.lonDeg),
        ianaTz: snap.ianaTz || null,
        presetId: snap.presetId || uiState.presetId || "ASA_SMITH_1850",
        skyVeil: snap.skyVeil || uiState.skyVeil || "figures",
        focusedConstellations: Array.isArray(snap.focusedConstellations) ? snap.focusedConstellations : [],
        printTier: snap.printTier || null,
        isPaused: Boolean(snap.isPaused),
        summary: snap.summary || "",
      },
      storage
    );
    if (els.savedTitleInput) {
      els.savedTitleInput.value = "";
    }
    refreshSavedMoments();
    return result.moment;
  }

  function mountSavedMoments({ triggerEl = null, drawerEl = null } = {}) {
    if (triggerEl) {
      els.savedTrigger = triggerEl;
      triggerEl.classList.add("saved-moments-trigger");
      triggerEl.setAttribute("aria-expanded", "false");
      triggerEl.setAttribute("aria-controls", drawerEl?.id || "saved-moments-drawer");
      if (!triggerEl.getAttribute("title")) {
        triggerEl.setAttribute("title", "Saved Sky Moments & Keepsakes");
      }
      triggerEl.innerHTML = `
        <svg class="sm-trigger-svg" viewBox="0 0 22 22" width="18" height="18" aria-hidden="true">
          <path d="M5.5 3.2 H16.5 V19.2 L11 14.8 L5.5 19.2 Z" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" />
          <circle cx="11" cy="8.4" r="1.4" fill="currentColor" />
        </svg>
        <span class="sm-trigger-label">Saved</span>
        <span class="sm-trigger-count" hidden>0</span>
      `;
      els.savedCountBadge = triggerEl.querySelector(".sm-trigger-count");
      triggerEl.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleSavedMoments();
      });
    }

    if (drawerEl) {
      els.savedDrawer = drawerEl;
      drawerEl.classList.add("saved-moments-drawer");
      drawerEl.hidden = true;
      drawerEl.innerHTML = `
        <header class="sm-header">
          <div class="sm-header-title-wrap">
            <span class="sm-header-title">SAVED FOR PRINT</span>
            <span class="sm-header-sub">0/5 Free Keepsakes · Pull Into Shop</span>
          </div>
          <button type="button" class="sm-close-btn" aria-label="Close Saved Moments" title="Close">&times;</button>
        </header>
        <div class="sm-capture-bar sm-capture-bar--stacked">
          <input id="desktop-moment-title-input" name="momentTitle" type="text" class="sm-title-input" maxlength="72" autocomplete="off" placeholder="Name this sky (optional)\u2026" aria-label="Optional title for saved sky moment" />
          <div class="sm-capture-actions">
            <button id="btn-save-sky-moment" type="button" class="sm-save-btn">Save This Sky</button>
            <button id="btn-open-shop-from-saved" type="button" class="sm-print-btn" title="Open this exact sky in the Celestial Shop">Print Now &rarr;</button>
          </div>
        </div>
        <div class="sm-list" role="list" aria-label="Saved sky moments"></div>
      `;

      els.savedHeaderSub = drawerEl.querySelector(".sm-header-sub");
      els.savedTitleInput = drawerEl.querySelector(".sm-title-input");
      els.savedList = drawerEl.querySelector(".sm-list");

      const closeBtn = drawerEl.querySelector(".sm-close-btn");
      if (closeBtn) closeBtn.addEventListener("click", closeSavedMoments);

      const saveBtn = drawerEl.querySelector("#btn-save-sky-moment");
      if (saveBtn) {
        saveBtn.addEventListener("click", () => {
          captureCurrentSkyMoment();
        });
      }

      const openShopBtn = drawerEl.querySelector("#btn-open-shop-from-saved");
      if (openShopBtn) {
        openShopBtn.addEventListener("click", () => {
          if (typeof deps.onPrintMoment === "function") {
            deps.onPrintMoment(null);
          }
        });
      }

      if (els.savedTitleInput) {
        els.savedTitleInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            captureCurrentSkyMoment();
          }
        });
      }

      if (typeof document !== "undefined") {
        addTrackedListener(document, "pointerdown", (e) => {
          if (e.target?.closest?.("#ob-app-tour, .ob-tour-card")) return;
          if (
            uiState.savedDrawerOpen &&
            els.savedDrawer &&
            !els.savedDrawer.contains(e.target) &&
            (!els.savedTrigger || !els.savedTrigger.contains(e.target))
          ) {
            closeSavedMoments();
          }
        });
      }
    }

    refreshSavedMoments();

    return {
      openSavedMoments,
      closeSavedMoments,
      toggleSavedMoments,
      refreshSavedMoments,
      captureCurrentSkyMoment,
    };
  }

  // ---------------------------------------------------------------------------
  // INSTRUMENT 4: Persistent Foundational Sky Context Strip
  // ---------------------------------------------------------------------------

  function syncSkyContext(patch = {}) {
    if (typeof patch.showLivePlanets === "boolean") uiState.showLivePlanets = patch.showLivePlanets;
    if (typeof patch.showNatalGold === "boolean") uiState.showNatalGold = patch.showNatalGold;
    if (typeof patch.showAspects === "boolean") uiState.showAspects = patch.showAspects;
    const { showLivePlanets: _lp, showNatalGold: _ng, showAspects: _sa, ...ctxPatch } = patch || {};
    Object.assign(uiState.context, ctxPatch);
    const snap = typeof deps.getSnapshot === "function" ? (deps.getSnapshot() || {}) : {};
    const isBirth = uiState.context.mode === "birth";

    // Always keep exact HH:MM clock synced into #compass-live-clock
    const explicitClock = typeof patch.clockText === "string" && patch.clockText.trim()
      ? patch.clockText.trim()
      : null;
    syncCompassClockDom(explicitClock);

    if (!els.contextRoot) return;
    els.contextRoot.dataset.skyMode = isBirth ? "birth" : "local";

    const modeBadge = els.contextRoot.querySelector(".scs-mode-badge");
    const modeDot = els.contextRoot.querySelector(".scs-mode-dot");
    const modeTitle = els.contextRoot.querySelector(".scs-mode-title");
    const modeDetail = els.contextRoot.querySelector(".scs-mode-detail");

    if (modeBadge) {
      modeBadge.classList.toggle("is-birth", isBirth);
      modeBadge.classList.toggle("is-tonight", !isBirth);
    }
    if (modeDot) {
      modeDot.textContent = isBirth ? "\u25C6" : "\u25CE";
    }
    if (modeTitle) {
      modeTitle.textContent = isBirth ? "YOUR BIRTH CHART" : "TODAY\u2019S SKY";
    }
    if (modeDetail) {
      const rawClock = String(uiState.context.clockText || uiState.context.dateTimeLabel || "").trim();
      const ensureExactHm = (baseText) => {
        if (hasExactMinuteTime(baseText)) return baseText;
        const hm = formatShortTimeHm(snap.timestampIso, snap.ianaTz, snap.tzOffsetMin, snap.lonDeg);
        if (hm) return baseText ? `${baseText} \u00B7 ${hm}` : hm;
        return baseText;
      };

      if (isBirth) {
        const rawBirth = String(uiState.context.birthLabel || "").trim();
        const busProfile = stateBus?.getState?.()?.activeProfile || null;
        const isTimeUnknownBirth = Boolean(
          uiState.context.timeUnknown ||
          snap.timeUnknown ||
          busProfile?.timeUnknown ||
          /\bnoon(?:\s+chart)?\b/i.test(rawBirth)
        );
        if (isTimeUnknownBirth) {
          // Honest Noon Chart disclosure: never fabricate an exact HH:MM clock or duplicate the birth date
          if (rawBirth) {
            const cleanedNoon = rawBirth
              .replace(/(\b\d{4}-\d{2}-\d{2})\s+Noon\b/i, "$1 \u00B7 Noon Chart")
              .replace(/\bNoon\b(?!\s+Chart)/i, "Noon Chart");
            modeDetail.textContent = /\bNoon\s+Chart\b/i.test(cleanedNoon)
              ? cleanedNoon
              : `${cleanedNoon} \u00B7 Noon Chart`;
          } else {
            const birthDateOnly = String(rawClock || "")
              .replace(/\s*\u00B7\s*\d{1,2}:\d{2}(?:\s*[AP]M)?(?:\s+[A-Z]{2,5})?/gi, "")
              .trim();
            modeDetail.textContent = birthDateOnly ? `${birthDateOnly} \u00B7 Noon Chart` : "Noon Chart";
          }
        } else if (hasExactMinuteTime(rawBirth)) {
          modeDetail.textContent = rawBirth;
        } else {
          const timePart = ensureExactHm(rawClock);
          // Extract birth location tail from `YYYY-MM-DD · City` so we pair exact HH:MM with city
          let birthLoc = "";
          if (rawBirth.includes("\u00B7")) {
            const pieces = rawBirth.split("\u00B7").map((s) => s.trim()).filter(Boolean);
            birthLoc = pieces.filter((p) => !/^\d{4}-\d{2}-\d{2}$/.test(p)).join(" \u00B7 ");
          } else if (rawBirth && !/^\d{4}-\d{2}-\d{2}$/.test(rawBirth)) {
            birthLoc = rawBirth;
          }
          const parts = [timePart];
          if (birthLoc && !timePart.toLowerCase().includes(birthLoc.toLowerCase())) {
            parts.push(birthLoc);
          }
          modeDetail.textContent = parts.filter(Boolean).join(" \u00B7 ") || rawBirth || "Birth Sky";
        }
      } else {
        const timePart = ensureExactHm(rawClock);
        const locPart = String(uiState.context.locationLabel || "").trim();
        const parts = [timePart];
        if (locPart && !timePart.toLowerCase().includes(locPart.toLowerCase())) {
          parts.push(locPart);
        }
        modeDetail.textContent = parts.filter(Boolean).join(" \u00B7 ") || "Live Sky";
      }
    }

    const saveBirthSep = els.contextRoot.querySelector(".scs-save-birth-sep");
    const saveBirthBtn = els.contextRoot.querySelector(".scs-save-birth-btn");
    const showSaveBirth = Boolean(isBirth && uiState.context.isUnsavedBirth);
    if (saveBirthSep) saveBirthSep.hidden = !showSaveBirth;
    if (saveBirthBtn) saveBirthBtn.hidden = !showSaveBirth;

    const tonightKey = els.contextRoot.querySelector("[data-scs-key='tonight']");
    if (tonightKey) {
      const on = Boolean(uiState.showLivePlanets);
      tonightKey.classList.toggle("is-active", on);
      tonightKey.setAttribute("aria-pressed", on ? "true" : "false");
    }

    const birthKey = els.contextRoot.querySelector("[data-scs-key='birth']");
    if (birthKey) {
      const on = Boolean(uiState.showNatalGold);
      birthKey.classList.toggle("is-active", on);
      birthKey.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function syncTextScale(scale) {
    const parsed = clampTextScale(scale);
    if (parsed !== null) {
      uiState.textScale = parsed;
    } else if (textScaleController && typeof textScaleController.getScale === "function") {
      const fromCtrl = clampTextScale(textScaleController.getScale());
      if (fromCtrl !== null) uiState.textScale = fromCtrl;
    }

    const groupEl = els.contextRoot?.querySelector?.(".scs-text-scale") || null;
    const decBtn = els.contextRoot?.querySelector?.("[data-scs-text-step='-1']") || null;
    const incBtn = els.contextRoot?.querySelector?.("[data-scs-text-step='1']") || null;
    const preset = resolveTextScalePreset(uiState.textScale);
    const pct = Math.round(uiState.textScale * 100);
    const minVal = TEXT_SCALE_PRESETS[0].value;
    const maxVal = TEXT_SCALE_PRESETS[TEXT_SCALE_PRESETS.length - 1].value;
    const atMin = uiState.textScale <= minVal + 0.005;
    const atMax = uiState.textScale >= maxVal - 0.005;

    if (groupEl) {
      groupEl.dataset.textScale = preset.id;
      groupEl.title = `Reading text: ${preset.label} (${pct}%)`;
    }
    if (decBtn) {
      decBtn.disabled = atMin;
      decBtn.setAttribute("aria-disabled", atMin ? "true" : "false");
      decBtn.title = atMin
        ? `Smallest reading text (${preset.label} · ${pct}%)`
        : `Smaller reading text (currently ${preset.label} · ${pct}%)`;
    }
    if (incBtn) {
      incBtn.disabled = atMax;
      incBtn.setAttribute("aria-disabled", atMax ? "true" : "false");
      incBtn.title = atMax
        ? `Largest reading text (${preset.label} · ${pct}%)`
        : `Larger reading text (currently ${preset.label} · ${pct}%)`;
    }

    // Sync stacked Desktop Third-Eye Text Size ruler & steppers
    const frac = maxVal > minVal ? clamp((uiState.textScale - minVal) / (maxVal - minVal), 0, 1) : 0.25;
    if (els.orbTextThumb) {
      els.orbTextThumb.style.left = `${(frac * 100).toFixed(1)}%`;
    }
    if (els.orbTextRuler) {
      els.orbTextRuler.setAttribute("aria-valuenow", String(pct));
      els.orbTextRuler.setAttribute("aria-valuetext", `${preset.label} (${pct}%)`);
    }
    if (els.orbTextReadout) {
      els.orbTextReadout.textContent = `${pct}%`;
    }
    if (els.orbTextDec) {
      els.orbTextDec.disabled = atMin;
      els.orbTextDec.setAttribute("aria-disabled", atMin ? "true" : "false");
    }
    if (els.orbTextInc) {
      els.orbTextInc.disabled = atMax;
      els.orbTextInc.setAttribute("aria-disabled", atMax ? "true" : "false");
    }
    return uiState.textScale;
  }

  function handleStepTextScale(dir) {
    const step = dir < 0 ? -1 : 1;
    if (typeof deps.onStepTextScale === "function") {
      const res = deps.onStepTextScale(step);
      const parsed = clampTextScale(res);
      if (parsed !== null) {
        syncTextScale(parsed);
      } else if (textScaleController && typeof textScaleController.getScale === "function") {
        syncTextScale(textScaleController.getScale());
      }
      return uiState.textScale;
    }
    if (!textScaleController) {
      textScaleController = createTextScaleController({ storage });
      const unsubScale = textScaleController.subscribe((nextScale) => {
        syncTextScale(nextScale);
      });
      cleanupFns.push(unsubScale);
    }
    const next = step < 0 ? textScaleController.stepDown() : textScaleController.stepUp();
    syncTextScale(next);
    return next;
  }

  function mountSkyContextStrip(containerEl) {
    if (!containerEl) return null;
    els.contextRoot = containerEl;
    containerEl.classList.add("sky-context-strip");
    containerEl.setAttribute("aria-live", "polite");
    containerEl.innerHTML = `
      <div class="scs-primary">
        <span class="scs-mode-badge is-tonight">
          <span class="scs-mode-dot" aria-hidden="true">\u25CE</span>
          <span class="scs-mode-title">TODAY\u2019S SKY</span>
        </span>
        <span class="scs-sep" aria-hidden="true">\u00B7</span>
        <button type="button" class="scs-mode-detail" title="Open timeline or birth details">Live Sky</button>
        <span class="scs-sep scs-save-birth-sep" hidden aria-hidden="true">\u00B7</span>
        <button type="button" class="scs-save-birth-btn" hidden title="Sign in free to save your Birth Sky">Save</button>
        <span class="scs-sep scs-text-scale-sep" aria-hidden="true">\u00B7</span>
        <span class="scs-text-scale" role="group" aria-label="Reading text size">
          <button type="button" class="scs-text-scale-btn" data-scs-text-step="-1" aria-label="Decrease reading text size" title="Smaller reading text">A\u2212</button>
          <span class="scs-text-scale-slash" aria-hidden="true">/</span>
          <button type="button" class="scs-text-scale-btn" data-scs-text-step="1" aria-label="Increase reading text size" title="Larger reading text">A+</button>
        </span>
      </div>
      <div class="scs-legend" role="group" aria-label="Celestial layer toggles">
        <button type="button" class="scs-key-btn scs-key-btn--cyan is-active" data-scs-key="tonight" aria-pressed="true" title="Show or hide Cyan live planets on the sky">
          <span class="scs-key-pip" aria-hidden="true"></span>
          <span class="scs-key-glyph" aria-hidden="true">\u25CE</span>
          <span>Live Planets</span>
        </button>
        <button type="button" class="scs-key-btn scs-key-btn--gold is-active" data-scs-key="birth" aria-pressed="true" title="Show or hide Gold natal birth icons on the sky">
          <span class="scs-key-pip" aria-hidden="true"></span>
          <span class="scs-key-glyph" aria-hidden="true">\u2609</span>
          <span>Birth Natal</span>
        </button>
        <span class="scs-key-static" title="Retrograde apparent backward motion">
          <span class="scs-key-glyph scs-key-glyph--rx" aria-hidden="true">\u211E</span>
          <span>Retrograde</span>
        </span>
      </div>
    `;

    // Mode switching is strictly owned by the top bar (`TONIGHT · BIRTH`), NEVER by `.scs-mode-badge`.
    const locBtn = containerEl.querySelector(".scs-mode-detail");
    if (locBtn) {
      locBtn.addEventListener("click", () => {
        if (uiState.context.mode === "birth") {
          if (typeof deps.onOpenBirthEditor === "function") {
            deps.onOpenBirthEditor();
          }
        } else if (typeof deps.onOpenTimeline === "function") {
          deps.onOpenTimeline();
        } else if (typeof deps.onOpenLocationPicker === "function") {
          deps.onOpenLocationPicker();
        }
      });
    }

    const saveBirthBtn = containerEl.querySelector(".scs-save-birth-btn");
    if (saveBirthBtn) {
      saveBirthBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof deps.onSaveBirthChart === "function") {
          deps.onSaveBirthChart();
        }
      });
    }

    containerEl.querySelectorAll("[data-scs-text-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dir = btn.dataset.scsTextStep === "-1" ? -1 : 1;
        handleStepTextScale(dir);
      });
    });

    containerEl.querySelectorAll("[data-scs-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.scsKey;
        if (key === "tonight") {
          const next = !uiState.showLivePlanets;
          uiState.showLivePlanets = next;
          syncViewState({ showLivePlanets: next });
          syncSkyContext({ showLivePlanets: next });
          if (typeof deps.onToggleLayer === "function") deps.onToggleLayer("tonight", next);
        } else if (key === "birth") {
          const next = !uiState.showNatalGold;
          uiState.showNatalGold = next;
          syncViewState({ showNatalGold: next });
          syncSkyContext({ showNatalGold: next });
          if (typeof deps.onToggleLayer === "function") deps.onToggleLayer("birth", next);
        }
      });
    });

    syncSkyContext();
    syncTextScale(uiState.textScale);
    return { syncSkyContext, syncTextScale };
  }

  // ---------------------------------------------------------------------------
  // STATE-BUS INTEGRATION (Single Source of Truth Mirroring)
  // ---------------------------------------------------------------------------

  if (textScaleController && typeof textScaleController.subscribe === "function") {
    const unsubTextScale = textScaleController.subscribe((nextScale) => {
      syncTextScale(nextScale);
    });
    cleanupFns.push(unsubTextScale);
  }

  if (stateBus && typeof stateBus.subscribe === "function") {
    const formatBusBirthLabel = (prof) => {
      if (!prof || typeof prof !== "object") return "";
      const first = String(prof.firstName || "").trim();
      const datePart = String(prof.dateStr || "").trim();
      const timePart = prof.timeUnknown
        ? " \u00B7 Noon Chart"
        : (prof.timeStr ? ` ${String(prof.timeStr).slice(0, 5)}` : "");
      const locPart = (prof.label || prof.locationName) ? ` \u00B7 ${prof.label || prof.locationName}` : "";
      const prefix = first ? `${first} \u00B7 ` : "";
      return `${prefix}${datePart}${timePart}${locPart}`.trim();
    };
    const unsub = stateBus.subscribe((busState) => {
      if (!busState) return;
      const isBirth = busState.activeMode === "birth";
      const layers = busState.layers || null;
      const livePlanetsOn = layers
        ? Boolean(layers.showMyAspectsOnSky && layers.showCyanMarkers)
        : uiState.showLivePlanets;
      const natalGoldOn = layers
        ? Boolean(layers.showMyAspectsOnSky && layers.showGoldMarkers)
        : uiState.showNatalGold;
      const aspectsOn = layers
        ? Boolean(layers.showMyAspectsOnSky && layers.showAspectBeams)
        : uiState.showAspects;

      const viewPatch = {};
      if (busState.theme && THEME_BY_ID.has(busState.theme) && uiState.presetId !== busState.theme) {
        viewPatch.presetId = busState.theme;
      }
      if (busState.veil) {
        const normVeil = normalizeVeilId(busState.veil);
        if (uiState.skyVeil !== normVeil) viewPatch.skyVeil = normVeil;
      }
      if (livePlanetsOn !== uiState.showLivePlanets) viewPatch.showLivePlanets = livePlanetsOn;
      if (natalGoldOn !== uiState.showNatalGold) viewPatch.showNatalGold = natalGoldOn;
      if (aspectsOn !== uiState.showAspects) viewPatch.showAspects = aspectsOn;
      if (busState.activeMode) {
        const nextMode = isBirth ? "birth" : "local";
        if (uiState.mode !== nextMode) viewPatch.mode = nextMode;
      }
      if (Object.keys(viewPatch).length > 0) {
        syncViewState(viewPatch);
      }

      const ctxPatch = {};
      if (busState.activeMode) {
        ctxPatch.mode = isBirth ? "birth" : "local";
        ctxPatch.timeUnknown = Boolean(busState.activeProfile?.timeUnknown);
      }
      if (busState.activeProfile && typeof busState.activeProfile === "object") {
        const nextBirthLabel = formatBusBirthLabel(busState.activeProfile);
        if (nextBirthLabel) ctxPatch.birthLabel = nextBirthLabel;
        ctxPatch.timeUnknown = Boolean(busState.activeProfile.timeUnknown);
      }
      if (busState.observer && typeof busState.observer === "object") {
        const nextLoc = String(busState.observer.label || busState.observer.locationName || "").trim();
        if (nextLoc) ctxPatch.locationLabel = nextLoc;
      }
      ctxPatch.showLivePlanets = livePlanetsOn;
      ctxPatch.showNatalGold = natalGoldOn;
      ctxPatch.showAspects = aspectsOn;
      syncSkyContext(ctxPatch);

      if (!uiState.hasActiveCompassLock) {
        syncCompassMirrorFromSnapshot();
      }
    });
    cleanupFns.push(unsub);
  }

  function destroy() {
    stopTraversalPlayback({ silent: true });
    if (typeof document !== "undefined" && document.body?.classList) {
      document.body.classList.remove("is-compact-themes-open");
    }
    while (cleanupFns.length) {
      const fn = cleanupFns.pop();
      try {
        fn();
      } catch {
        // Ignore teardown errors
      }
    }
  }

  function mountVeilToolbar(containerEl) {
    if (!containerEl) return null;
    els.veilToolbar = containerEl;
    containerEl.classList.add("desktop-veil-toolbar");
    containerEl.setAttribute("role", "group");
    containerEl.setAttribute("aria-label", "Constellation visibility");
    containerEl.innerHTML = "";

    const stagesRow = document.createElement("div");
    stagesRow.className = "dvt-row dvt-row--stages";
    for (const veil of ORBITAL_VEIL_ITEMS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dvt-btn";
      btn.dataset.desktopVeil = veil.id;
      btn.dataset.skyVeil = veil.canonical;
      const active = uiState.skyVeil === veil.id;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.setAttribute("title", veil.title);
      btn.innerHTML = `
        <span class="dvt-icon" aria-hidden="true">${svgSkyVeilGlyph(veil.canonical, { size: 15, className: "dvt-glyph-svg" })}</span>
        <span class="dvt-label">${escapeXml(veil.label)}</span>
      `;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const prevVeil = uiState.skyVeil;
        const accepted = typeof deps.onSelectVeil === "function"
          ? deps.onSelectVeil(veil.id, { canonicalVeil: veil.canonical })
          : true;
        if (accepted === false) {
          const activeVeil = stateBus?.getState?.()?.veil || prevVeil;
          syncViewState({ skyVeil: activeVeil });
        } else {
          syncViewState({ skyVeil: veil.id });
        }
      });
      stagesRow.appendChild(btn);
    }
    containerEl.appendChild(stagesRow);

    const toolbarDivider = document.createElement("span");
    toolbarDivider.className = "dvt-divider";
    toolbarDivider.setAttribute("aria-hidden", "true");
    containerEl.appendChild(toolbarDivider);

    const layersRow = document.createElement("div");
    layersRow.className = "dvt-row dvt-row--layers";
    const layerDefs = [
      {
        key: "tonight",
        label: "Planets",
        title: "Show or hide all planets (including Uranus, Neptune & Pluto)",
        svg: `<svg class="dvt-glyph-svg" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.35" /><circle cx="8" cy="8" r="2.2" fill="currentColor" /></svg>`,
      },
      {
        key: "birth",
        label: "Natal",
        title: "Toggle Natal Birth Planets (warm amber-gold medallions)",
        svg: `<svg class="dvt-glyph-svg" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.82" /><path d="M8 3.2 L12.2 8 L8 12.8 L3.8 8 Z" fill="currentColor" /></svg>`,
      },
      {
        key: "rx",
        label: "Rx",
        title: "Highlight retrograde planets and show retrograde loop",
        svg: svgUiGlyph("retrograde", { size: 14, className: "dvt-glyph-svg" }),
      },
    ];
    for (const layer of layerDefs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `dvt-btn dvt-btn--layer dvt-btn--${layer.key}`;
      btn.dataset.desktopLayer = layer.key;
      const on = layer.key === "tonight"
        ? uiState.showLivePlanets
        : layer.key === "birth"
          ? uiState.showNatalGold
          : layer.key === "wheel"
            ? Boolean(uiState.showWheelOverlay)
            : (layer.key === "rx" ? uiState.rxActive : uiState.showAspects);
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("title", layer.title);
      btn.innerHTML = `<span class="dvt-icon" aria-hidden="true">${layer.svg}</span><span class="dvt-label">${escapeXml(layer.label)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const nextOn = layer.key === "tonight"
          ? !uiState.showLivePlanets
          : layer.key === "birth"
            ? !uiState.showNatalGold
            : layer.key === "wheel"
              ? !uiState.showWheelOverlay
              : (layer.key === "rx" ? !uiState.rxActive : !uiState.showAspects);
        if (layer.key === "tonight") uiState.showLivePlanets = nextOn;
        else if (layer.key === "birth") uiState.showNatalGold = nextOn;
        else if (layer.key === "wheel") uiState.showWheelOverlay = nextOn;
        else if (layer.key === "rx") uiState.rxActive = nextOn;
        else uiState.showAspects = nextOn;
        syncViewState();
        if (typeof deps.onToggleLayer === "function") {
          deps.onToggleLayer(layer.key, nextOn);
        }
      });
      layersRow.appendChild(btn);
    }
    containerEl.appendChild(layersRow);

    syncViewState();
    return { syncViewState };
  }

  return {
    // Mount methods
    mountThemeSelector,
    mountViewOrb,
    mountVeilToolbar,
    mountCompassInstrument,
    mountSavedMoments,
    mountSkyContextStrip,

    // Theme Selector API
    openThemeMenu,
    closeThemeMenu,
    toggleThemeMenu,

    // View Orb API
    openViewOrb,
    closeViewOrb,
    toggleViewOrb,
    syncViewState,
    syncViewOrbLayout,

    // Compass Stage API
    updateCompassMeasurement,
    updateCompassMirror,
    syncCompassMirrorFromSnapshot,
    setCompassActive,
    startTraversalPlayback,
    stopTraversalPlayback,

    // Saved Moments API
    openSavedMoments,
    closeSavedMoments,
    toggleSavedMoments,
    refreshSavedMoments,
    captureCurrentSkyMoment,

    // Sky Context Strip API
    syncSkyContext,
    updateContextStrip: syncSkyContext,
    syncTextScale,

    // Pure math re-exports for convenience
    computeTraversedConstellations,
    computeGreatCircleSepDeg,
    j2000VecToEquatorial,
    projectJ2000ToLiveAltAz,

    destroy,
  };
}
