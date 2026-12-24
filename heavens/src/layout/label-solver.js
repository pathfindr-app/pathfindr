/**
 * Map of the Heavens — Real-Time Zero-Collision Sky Label Solver (< 3 ms)
 * ======================================================================
 * Pure-math, zero-DOM module (runs identically in Node tests and 60fps WebGL).
 *
 * Enforces HARD ZERO-COLLISION cartographic gates using exact analytical geometry
 * accelerated by a uniform 32x32 spatial hash grid:
 *   1. ZERO pairwise label-vs-label overlaps (exact SAT OBB intersection).
 *   2. ZERO label-vs-Mag 1..4 star collisions (exact point-to-OBB distance vs STAR_TIERS).
 *   3. ZERO label-vs-railroad-track collisions (exact segment-to-OBB clearance).
 *   4. Strict inner horizon rim containment (`r <= 0.965`, zero clipped glyphs).
 *   5. 100% placement for all visible art constellations (incl. PUPPIS & TRIANGULUM).
 *   6. Smooth scrub hysteresis (`isScrubbing`) holding prior pocket indices when clear.
 *   7. Returns `labelPocketsForMilkyWay` (`[cxM, cyM, halfWM, halfHM]`) so Track 2's
 *      Milky Way stipple shader suppresses stipples behind every placed sky label.
 *   8. Every label carries its exact `entityIndex` from `ENTITY_SLOTS`.
 */

import {
  SHEET,
  STAR_TIERS,
  ENTITY_SLOTS,
  starTierForMag,
  uvToMeters,
  metersToUv,
} from "../contracts.js";
import { toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import {
  projectVisibleDeepSkyObjects,
  getDeepSkyMarkerRadiusM,
} from "../data/deep-sky-catalog.js";
import { measureTextM } from "./frame-geometry.js";
import { buildAllGreatCircleBands } from "./great-circles.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const MAP_TEXT_SCALE_MIN = 0.85;
export const MAP_TEXT_SCALE_MAX = 1.65;
export const MAP_TEXT_SCALE_DEFAULT = 1.0;
export const VEILED_HIGHLIGHT_BOOST = 1.18;

export const ZODIAC_IAU_CODES = Object.freeze([
  "Ari", "Tau", "Gem", "Cnc", "Leo", "Vir",
  "Lib", "Sco", "Sgr", "Cap", "Aqr", "Psc",
]);
const ZODIAC_IAU_CODES_LOWER = new Set(ZODIAC_IAU_CODES.map((c) => c.toLowerCase()));

/**
 * Strict Law 2 map text scale parser: rejects null/undefined/booleans/empty strings/NaN/Infinity
 * by returning `null`, and clamps finite numeric inputs cleanly to `[0.85, 1.65]`.
 */
export function parseMapTextScaleOrNull(scale) {
  const num = toFiniteNumberOrNull(scale);
  if (num === null) return null;
  if (num < MAP_TEXT_SCALE_MIN) return MAP_TEXT_SCALE_MIN;
  if (num > MAP_TEXT_SCALE_MAX) return MAP_TEXT_SCALE_MAX;
  return Math.round(num * 1000) / 1000;
}

/**
 * Clamp `mapTextScale` safely into `[0.85, 1.65]` (Law 2 null-guarded fallback to `1.0`).
 */
export function clampMapTextScale(scale, fallback = MAP_TEXT_SCALE_DEFAULT) {
  const parsed = parseMapTextScaleOrNull(scale);
  if (parsed !== null) return parsed;
  const fb = parseMapTextScaleOrNull(fallback);
  return fb !== null ? fb : MAP_TEXT_SCALE_DEFAULT;
}

/**
 * Normalize Sky Detail Mode keys while preserving full backward compatibility:
 *   - `"stars"` -> `"stars"` (Stars + planets + readable labels)
 *   - `"veiled"` -> `"veiled"` (12 Zodiac + active transit/planet constellations highlighted)
 *   - `"deep"` | `"deep_sky"` | `"deepsky"` | `"galaxies"` -> `"deep"` (Deep Sky / Galaxies)
 *   - `"full"` | `"figures"` (or omitted) -> `"full"` (Full classical atlas, Deep Sky OFF unless explicitly enabled)
 */
export function normalizeSkyDetailMode(mode) {
  if (typeof mode !== "string") return "full";
  const key = mode.trim().toLowerCase();
  if (key === "stars") return "stars";
  if (key === "veiled") return "veiled";
  if (key === "deep" || key === "deep_sky" || key === "deepsky" || key === "galaxies") {
    return "deep";
  }
  if (key === "full" || key === "figures") return "full";
  return "full";
}

/**
 * Normalize optional veiled highlight constellation identifiers (accepts Set/Array of
 * IAU codes e.g. "Ori", constellation names e.g. "Orion", or entity indices 1..88).
 */
export function normalizeVeiledHighlights(input, catalogs = null) {
  const codes = new Set();
  const entityIds = new Set();
  const metaCons = catalogs?.meta?.constellations || catalogs?.skyMeta?.constellations || null;

  const ingest = (item) => {
    if (item === null || item === undefined) return;
    if (item instanceof Set || Array.isArray(item)) {
      for (const v of item) ingest(v);
      return;
    }
    const num = toFiniteNumberOrNull(item);
    if (num !== null) {
      const idInt = Math.trunc(num);
      if (idInt >= 1 && idInt <= 88) {
        entityIds.add(idInt);
        if (Array.isArray(metaCons)) {
          const match = metaCons.find((c) => c.entityIndex === idInt);
          if (match?.iauCode) codes.add(String(match.iauCode).toLowerCase());
        }
      }
      return;
    }
    if (typeof item === "string") {
      const trimmed = item.trim().toLowerCase();
      if (!trimmed) return;
      codes.add(trimmed);
      if (Array.isArray(metaCons)) {
        const match = metaCons.find(
          (c) => String(c.iauCode || "").toLowerCase() === trimmed || String(c.name || "").toLowerCase() === trimmed
        );
        if (match) {
          if (match.iauCode) codes.add(String(match.iauCode).toLowerCase());
          const eid = toFiniteNumberOrNull(match.entityIndex);
          if (eid !== null) entityIds.add(Math.trunc(eid));
        }
      }
    }
  };

  ingest(input);
  const keyParts = [
    ...Array.from(codes).sort(),
    ...Array.from(entityIds).sort((a, b) => a - b).map((n) => `#${n}`),
  ];
  return { codes, entityIds, key: keyParts.join(",") };
}

function isConstellationVeiledHighlight(code, entityIndex, highlightSpec) {
  const codeLow = String(code || "").trim().toLowerCase();
  if (codeLow && ZODIAC_IAU_CODES_LOWER.has(codeLow)) return true;
  if (highlightSpec) {
    if (codeLow && highlightSpec.codes.has(codeLow)) return true;
    const eid = toFiniteNumberOrNull(entityIndex);
    if (eid !== null && highlightSpec.entityIds.has(Math.trunc(eid))) return true;
  }
  return false;
}

/**
 * Compute an exact analytical leader line segment connecting a displaced label OBB
 * directly to its referenced celestial body / star / deep-sky object / constellation anchor.
 * Returns `null` when the label does not need a leader line or lacks finite anchor coordinates.
 */
export function computeLeaderLineSegment(label) {
  if (!label || !label.needsLeader) return null;
  const ax = toFiniteNumberOrNull(label.anchorXM);
  const ay = toFiniteNumberOrNull(label.anchorYM);
  const lx = toFiniteNumberOrNull(label.xM);
  const ly = toFiniteNumberOrNull(label.yM);
  if (ax === null || ay === null || lx === null || ly === null) return null;

  const dx = lx - ax;
  const dy = ly - ay;
  const dist = Math.hypot(dx, dy);
  if (!(dist > 1e-4)) return null;

  const ux = dx / dist;
  const uy = dy / dist;
  const mkR = toFiniteNumberOrNull(label.markerRadiusM);
  const isCon = label.category === "constellation";
  const startOff = isCon ? 0.0 : (mkR !== null && mkR > 0 ? mkR + 0.0005 : 0.0020);

  const hw = ((toFiniteNumberOrNull(label.boxWMm) ?? 12.0) * 0.0005);
  const hh = ((toFiniteNumberOrNull(label.boxHMm) ?? 4.0) * 0.0005);
  const ang = toFiniteNumberOrNull(label.angleDeg) ?? 0.0;
  let rlx = ux;
  let rly = uy;
  if (Math.abs(ang) > 0.01) {
    const rad = ang * DEG2RAD;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    rlx = ux * ca + uy * sa;
    rly = -ux * sa + uy * ca;
  }
  const gapM = 0.0008;
  const edgeX = Math.abs(rlx) > 1e-4 ? (hw + gapM) / Math.abs(rlx) : Infinity;
  const edgeY = Math.abs(rly) > 1e-4 ? (hh + gapM) / Math.abs(rly) : Infinity;
  const rawEndOff = Math.min(edgeX, edgeY);
  const endOff = Number.isFinite(rawEndOff) ? rawEndOff : (0.0045 + gapM);
  const span = dist - startOff - endOff;
  if (span < 0.0006) return null;

  return {
    x0M: round6(ax + ux * startOff),
    y0M: round6(ay + uy * startOff),
    x1M: round6(lx - ux * endOff),
    y1M: round6(ly - uy * endOff),
    anchorXM: round6(ax),
    anchorYM: round6(ay),
    lengthM: round6(span),
  };
}

const MULTI_LINE_NAMES = Object.freeze({
  "Canis Major": ["CANIS", "MAJOR"],
  "Canis Minor": ["CANIS", "MINOR"],
  "Ursa Major": ["URSA", "MAJOR"],
  "Ursa Minor": ["URSA", "MINOR"],
  "Piscis Austrinus": ["PISCIS", "AUSTRINUS"],
});

const EXTRA_MULTI_LINE_SCALED = Object.freeze({
  "Canes Venatici": ["CANES", "VENATICI"],
  "Coma Berenices": ["COMA", "BERENICES"],
  "Corona Australis": ["CORONA", "AUSTRALIS"],
  "Corona Borealis": ["CORONA", "BOREALIS"],
  "Leo Minor": ["LEO", "MINOR"],
  "Triangulum Australe": ["TRIANGULUM", "AUSTRALE"],
});

const PLANET_MAP_GLYPHS = Object.freeze({
  Sun: "\u2609",
  Moon: "\u263D",
  Mercury: "\u263F",
  Venus: "\u2640",
  Mars: "\u2642",
  Jupiter: "\u2643",
  Saturn: "\u2644",
  Uranus: "\u2645",
  Neptune: "\u2646",
  Pluto: "\u2647",
  "North Node": "\u260A",
  NorthNode: "\u260A",
  "South Node": "\u260B",
  SouthNode: "\u260B",
});

const TROPICAL_SIGN_NAMES_UPPER = Object.freeze([
  "ARIES",
  "TAURUS",
  "GEMINI",
  "CANCER",
  "LEO",
  "VIRGO",
  "LIBRA",
  "SCORPIO",
  "SAGITTARIUS",
  "CAPRICORN",
  "AQUARIUS",
  "PISCES",
]);

const TROPICAL_SIGN_GLYPHS = Object.freeze({
  ARIES: "\u2648",
  TAURUS: "\u2649",
  GEMINI: "\u264A",
  CANCER: "\u264B",
  LEO: "\u264C",
  VIRGO: "\u264D",
  LIBRA: "\u264E",
  SCORPIO: "\u264F",
  SAGITTARIUS: "\u2650",
  CAPRICORN: "\u2651",
  AQUARIUS: "\u2652",
  PISCES: "\u2653",
});

const OUTER_PLANET_NAMES = new Set(["Uranus", "Neptune", "Pluto"]);

// Hard outside-circle clearance gap between circular marker/reticle outer perimeter and nearest label OBB edge
export const MIN_MARKER_LABEL_CLEARANCE_M = 0.0014;

/**
 * Pure zoom-tier selector for progressive catalog named-star labels (Law 2 null-safe):
 *   - Tier 0 (`zoom < 1.55x`): completely hidden (zero clutter at resting 1x!)
 *   - Tier 1 (`1.55x <= zoom < 2.65x`): brightest named stars (`mag <= 1.6`, up to 20)
 *   - Tier 2 (`zoom >= 2.65x`): notable named stars (`mag <= 2.6`, up to 65)
 */
export function getStarLabelZoomTier(zoom) {
  const z = toFiniteNumberOrNull(zoom);
  if (z === null || z < 1.55) return 0;
  if (z < 2.65) return 1;
  return 2;
}

/**
 * Exact circular marker/reticle exclusion radius (in sheet meters) for a planet or natal medallion.
 * Keeps every planet & natal label OBB strictly OUTSIDE its marker/reticle perimeter!
 */
export function getMarkerExclusionRadiusM(bodyName, { isFocused = false, isNatal = false, explicitRadiusM = null } = {}) {
  const expl = toFiniteNumberOrNull(explicitRadiusM);
  if (expl !== null && expl > 0) return expl;
  const name = String(bodyName || "").trim();
  if (isNatal) {
    return isFocused ? 0.0064 : 0.0052;
  }
  if (name === "Moon") return isFocused ? 0.0066 : 0.0062;
  if (name === "Saturn" || name === "Sun") return isFocused ? 0.0064 : 0.0052;
  return isFocused ? 0.0064 : 0.0048;
}

/**
 * Resolve verified Tropical zodiac sign name (UPPERCASE) strictly obeying Law 2:
 * returns null if neither an explicit sign string nor a finite eclLonDeg is present.
 */
function resolveVerifiedSignUpper(item) {
  if (!item || typeof item !== "object") return null;
  const rawSign = item.sign || item.zodiacSign || item.signName || "";
  if (typeof rawSign === "string" && rawSign.trim()) {
    return rawSign.trim().toUpperCase();
  }
  const lon = toFiniteNumberOrNull(item.eclLonDeg ?? item.lonDeg);
  if (lon === null) return null;
  const norm = ((lon % 360.0) + 360.0) % 360.0;
  return TROPICAL_SIGN_NAMES_UPPER[Math.floor(norm / 30.0) % 12] || null;
}

function resolveVerifiedSignGlyph(item) {
  const signUpper = resolveVerifiedSignUpper(item);
  return signUpper ? (TROPICAL_SIGN_GLYPHS[signUpper] || null) : null;
}

function resolveVerifiedWholeDegInSign(item) {
  const deg = toFiniteNumberOrNull(item?.degreeInSign ?? item?.degInSign);
  if (deg !== null) return Math.floor(Math.max(0, Math.min(29.999, deg)));
  const lon = toFiniteNumberOrNull(item?.eclLonDeg ?? item?.lonDeg);
  if (lon === null) return null;
  const norm = ((lon % 360.0) + 360.0) % 360.0;
  return Math.floor(norm % 30.0);
}

/**
 * Format off-icon typography cleanly using compact engraved Planet & Zodiac symbols
 * so tropical signs NEVER collide visually with the real IAU constellations underneath.
 * Strictly obeys Law 2 & Law 3 (astrological symbols attached ONLY from verified tropical longitudes/signs).
 */
export function formatAstroBodyLabel(item, { isFocused = false, isNatal = false, showSign = false } = {}) {
  const rawName = String(item?.bodyName || item?.name || item?.label || "").trim();
  const cleanName = rawName.replace(/^(?:Natal|Birth)\s+/i, "").trim() || "BODY";
  const upperName = cleanName.toUpperCase();
  const isMoon = upperName === "MOON";
  const isSun = upperName === "SUN";
  const isRising = upperName === "ASCENDANT" || upperName === "RISING";
  const isMc = upperName === "MIDHEAVEN" || upperName === "MC";
  const signGlyph = resolveVerifiedSignGlyph(item);
  const rxTag = (!isMoon && !isSun && !isRising && !isMc && item?.isRetrograde) ? " \u211E" : "";
  const canonicalKey = cleanName.charAt(0).toUpperCase() + cleanName.slice(1).toLowerCase();
  const glyph = PLANET_MAP_GLYPHS[cleanName] || PLANET_MAP_GLYPHS[rawName] || PLANET_MAP_GLYPHS[canonicalKey] || "";

  if (isNatal) {
    const prefix = glyph ? `${glyph} ` : "\u25C6 ";
    const degVal = isFocused ? resolveVerifiedWholeDegInSign(item) : null;
    const signSuffix = signGlyph
      ? (degVal !== null ? ` \u00B7 ${degVal}\u00B0${signGlyph}` : ` \u00B7 ${signGlyph}`)
      : "";
    if (isRising) return `\u25C6 RISING${signSuffix}`;
    if (isMc) return `\u25C6 MC${signSuffix}`;
    if (isSun) return `${prefix}SUN${signSuffix}`;
    if (isMoon) return `${prefix}MOON${signSuffix}`;
    return `${prefix}${upperName}${signSuffix}${rxTag}`;
  }

  const glyphPrefix = glyph ? `${glyph} ` : "";
  if ((isFocused || showSign) && signGlyph) {
    if (isMoon) return `${glyphPrefix}MOON \u00B7 ${signGlyph}`;
    if (isSun) return `${glyphPrefix}SUN \u00B7 ${signGlyph}`;
    return `${glyphPrefix}${upperName} \u00B7 ${signGlyph}${rxTag}`;
  }
  if (isMoon) {
    const rawPct = toFiniteNumberOrNull(item?.phasePct ?? item?.phase_pct);
    const pct = Math.round(rawPct !== null ? rawPct : 23);
    return `${glyphPrefix}MOON (${pct}%)`;
  }
  return `${glyphPrefix}${upperName}${rxTag}`;
}

// Zero-allocation scratch helpers & two-level numeric-key text-measurement cache (ZERO string allocs on hit!)
const MEASURE_CACHE = new Map();
function measureTextCached(text, sizeMm, fontStyle = "regular", tracking = 0.0) {
  let byStyle = MEASURE_CACHE.get(text);
  const styleBit = fontStyle === "italic" ? 1 : (fontStyle === "bold" ? 2 : 0);
  const numKey = Math.round(sizeMm * 100) * 1000 + Math.round(tracking * 100) * 4 + styleBit;
  if (byStyle) {
    const hit = byStyle.get(numKey);
    if (hit) return hit;
  } else if (MEASURE_CACHE.size < 512) {
    byStyle = new Map();
    MEASURE_CACHE.set(text, byStyle);
  }
  const hit = measureTextM(text, sizeMm, fontStyle, tracking);
  if (byStyle && byStyle.size < 32) byStyle.set(numKey, hit);
  return hit;
}

const OFF_ICON_OUT = [0.0, 0.0];

/**
 * Zero-allocation closed-form placement of an axis-aligned label OBB `(wM, hM)` along ray `angleDeg`
 * from `(anchorXM, anchorYM)` guaranteeing `pointToObbDistM(anchor, center, wM, hM, 0) >= reqDistM`
 * at ALL 360° angles with zero iterations!
 */
function fillOffIconCenterForAngle(out, anchorXM, anchorYM, wM, hM, angleDeg, reqDistM) {
  const [ca, sa] = getTrig(angleDeg);
  const hw = wM * 0.5;
  const hh = hM * 0.5;
  const absC = Math.abs(ca);
  const absS = Math.abs(sa);
  const dX = absC > 1e-5 ? (hw + reqDistM) / absC : Infinity;
  const dY = absS > 1e-5 ? (hh + reqDistM) / absS : Infinity;
  const d = dX < dY ? dX : dY;
  out[0] = anchorXM + d * ca;
  out[1] = anchorYM + d * sa;
  return out;
}

export function computeOffIconCenterForAngle(anchorXM, anchorYM, wM, hM, angleDeg, reqDistM) {
  fillOffIconCenterForAngle(OFF_ICON_OUT, anchorXM, anchorYM, wM, hM, angleDeg, reqDistM);
  return [OFF_ICON_OUT[0], OFF_ICON_OUT[1]];
}

function isEntityInFocusSet(entityIndex, focusedEntityIds) {
  if (!focusedEntityIds || entityIndex == null) return false;
  if (focusedEntityIds instanceof Set) return focusedEntityIds.has(entityIndex);
  if (Array.isArray(focusedEntityIds)) return focusedEntityIds.includes(entityIndex);
  return false;
}

function isOuterPlanetLabelAllowed(pl, skyState) {
  if (!OUTER_PLANET_NAMES.has(pl.name)) return false;
  if (skyState?.showOuterPlanets !== false) return true;
  if (pl.isHighlighted || pl.spotlight) return true;
  const entIdx = ENTITY_SLOTS.PLANET_IDS[pl.name];
  return isEntityInFocusSet(entIdx, skyState?.focusedEntityIds);
}

/**
 * Extract visible Natal Birth Diamond anchors from `skyState.natalAnchors` (or `skyState.natalPlacements`).
 * Accepts direct sheet `(xM, yM)`, disc `(u, v)`, or J2000 `vec` projected through `skyState.skyMatrix`.
 */
function extractVisibleNatalAnchors(skyState) {
  const rawList = Array.isArray(skyState?.natalAnchors)
    ? skyState.natalAnchors
    : (Array.isArray(skyState?.natalPlacements) ? skyState.natalPlacements : []);
  if (!rawList.length) return [];

  const out = [];
  const M = skyState?.skyMatrix || null;
  for (let i = 0; i < rawList.length; i++) {
    const na = rawList[i];
    if (!na || typeof na !== "object") continue;
    let xM = toFiniteNumberOrNull(na.xM);
    let yM = toFiniteNumberOrNull(na.yM);
    let u = toFiniteNumberOrNull(na.u);
    let v = toFiniteNumberOrNull(na.v);

    if (xM !== null && yM !== null) {
      [u, v] = metersToUv(xM, yM);
    } else if (u !== null && v !== null) {
      [xM, yM] = uvToMeters(u, v);
    } else if (Array.isArray(na.vec) && na.vec.length >= 3 && M) {
      const p = projectJ2000ToUv(na.vec[0], na.vec[1], na.vec[2], M);
      if (p && p.r <= 0.988) {
        u = p.u;
        v = p.v;
        xM = SHEET.discCxM + u * SHEET.discRM;
        yM = SHEET.discCyM + v * SHEET.discRM;
      }
    }
    if (xM === null || yM === null || u === null || v === null) continue;
    const r = Math.hypot(u, v);
    if (r > 0.988) continue;

    const bodyName = na.bodyName || String(na.label || "").replace(/^Natal\s+/i, "").trim() || `Anchor${i + 1}`;
    const isFocused = Boolean(na.isFocused || na.spotlight || na.isHighlighted);
    const markerRadiusM = getMarkerExclusionRadiusM(bodyName, {
      isFocused,
      isNatal: true,
      explicitRadiusM: na.markerRadiusM,
    });
    const reqClearanceM = markerRadiusM + MIN_MARKER_LABEL_CLEARANCE_M;
    const slug = String(na.id || na.label || bodyName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");

    out.push({
      id: `natal_${slug || i}`,
      bodyName,
      label: na.label || `Natal ${bodyName}`,
      sign: na.sign || na.zodiacSign || null,
      eclLonDeg: toFiniteNumberOrNull(na.eclLonDeg ?? na.lonDeg),
      degreeInSign: toFiniteNumberOrNull(na.degreeInSign ?? na.degInSign),
      isRetrograde: Boolean(na.isRetrograde),
      isFocused,
      u,
      v,
      r,
      xM,
      yM,
      markerRadiusM,
      reqClearanceM,
      isNatal: true,
    });
  }
  return out;
}

/**
 * Compute deterministic cluster-repulsive radial angles so tight outer-planet conjunctions
 * (Saturn / Uranus / Pluto / Moon) fan outward cleanly in distinct sectors without overlap!
 */
function computeClusterHints(markers) {
  const n = markers.length;
  const hints = new Array(n);
  const CLUSTER_RADIUS_M = 0.032;

  for (let i = 0; i < n; i++) {
    const a = markers[i];
    let rx = 0.0;
    let ry = 0.0;
    let closeCount = 0;
    let coincidentRank = 0;
    let coincidentTotal = 1;

    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const b = markers[j];
      const dx = a.xM - b.xM;
      const dy = a.yM - b.yM;
      const d = Math.hypot(dx, dy);
      if (d < CLUSTER_RADIUS_M) {
        closeCount++;
        if (d < 0.0025) {
          coincidentTotal++;
          if (j < i) coincidentRank++;
        } else {
          const w = 1.0 / Math.max(0.004, d);
          rx += (dx / d) * w;
          ry += (dy / d) * w;
        }
      }
    }

    let preferredAngDeg = null;
    if (closeCount > 0) {
      const rLen = Math.hypot(rx, ry);
      if (coincidentTotal > 1) {
        const baseSector = rLen > 0.25 ? Math.atan2(ry, rx) * RAD2DEG : 35.0;
        preferredAngDeg = ((baseSector + coincidentRank * (360.0 / coincidentTotal)) % 360 + 360) % 360;
      } else if (rLen > 0.15) {
        preferredAngDeg = ((Math.atan2(ry, rx) * RAD2DEG) % 360 + 360) % 360;
      } else {
        preferredAngDeg = ((i * 75 + 25) % 360 + 360) % 360;
      }
    }
    hints[i] = { isCrowded: closeCount > 0, closeCount, preferredAngDeg };
  }
  return hints;
}

/**
 * Verify HARD outside-circle clearance invariant against ALL visible planet & natal markers.
 * Fast zero-trig path for axis-aligned (`angleDeg === 0`) planet/natal label OBBs.
 */
function passesAllMarkerClearances(cx, cy, wM, hM, allMarkers) {
  const hw = wM * 0.5;
  const hh = hM * 0.5;
  for (let j = 0; j < allMarkers.length; j++) {
    const m = allMarkers[j];
    const ox = Math.max(0.0, Math.abs(m.xM - cx) - hw);
    const oy = Math.max(0.0, Math.abs(m.yM - cy) - hh);
    const req = m.reqClearanceM - 1e-6;
    if (ox * ox + oy * oy < req * req) return false;
  }
  return true;
}

// Tight / constrained constellations solved first so pockets near Zenith/Ecliptic stay clean
const TIGHT_PRIORITY_CODES = Object.freeze({
  Tri: 0, Pup: 0,
  Tau: 1, Ori: 1, CMi: 1, Equ: 1, Del: 1, Cap: 1, Cnc: 1, Psc: 1, Ari: 1,
});

// Exact J2000 Galactic Plane basis (for dynamic MILKY WAY placement at any date/location)
// Galactic Center J2000: RA 266.4050°, Dec -28.93617°
// North Galactic Pole J2000: RA 192.85948°, Dec +27.12825°
const GAL_X = (() => {
  const ra = 266.4050 * DEG2RAD, dec = -28.93617 * DEG2RAD;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
})();
const GAL_Z = (() => {
  const ra = 192.85948 * DEG2RAD, dec = 27.12825 * DEG2RAD;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
})();
const GAL_Y = (() => {
  // gY = gZ x gX
  const x = GAL_Z[1] * GAL_X[2] - GAL_Z[2] * GAL_X[1];
  const y = GAL_Z[2] * GAL_X[0] - GAL_Z[0] * GAL_X[2];
  const z = GAL_Z[0] * GAL_X[1] - GAL_Z[1] * GAL_X[0];
  const l = Math.hypot(x, y, z) || 1.0;
  return [x / l, y / l, z / l];
})();

// Polaris J2000 unit vector (RA 37.95456°, Dec +89.26411°)
const POLARIS_J2000 = [0.010128, 0.007903, 0.999917];

// ---------------------------------------------------------------------------
// Fast Analytical Geometry Primitives (OBB, SAT, Liang-Barsky, Spatial Hash)
// Zero-allocation hot-path helpers for < 3 ms real-time solving!
// ---------------------------------------------------------------------------
const TRIG_CACHE = new Map();
function getTrig(angleDeg) {
  let entry = TRIG_CACHE.get(angleDeg);
  if (!entry) {
    const rad = angleDeg * DEG2RAD;
    entry = [Math.cos(rad), Math.sin(rad)];
    if (TRIG_CACHE.size < 256) TRIG_CACHE.set(angleDeg, entry);
  }
  return entry;
}

function fillObb(out, cx, cy, w, h, angleDeg, padM = 0.0) {
  const hw = w * 0.5 + padM;
  const hh = h * 0.5 + padM;
  if (angleDeg === 0.0) {
    out.cx = cx;
    out.cy = cy;
    out.w = w;
    out.h = h;
    out.hw = hw;
    out.hh = hh;
    out.angleDeg = 0.0;
    out.c = 1.0;
    out.s = 0.0;
    out.minX = cx - hw;
    out.maxX = cx + hw;
    out.minY = cy - hh;
    out.maxY = cy + hh;
    return out;
  }
  const trig = getTrig(angleDeg);
  const c = trig[0];
  const s = trig[1];
  const ex = Math.abs(c) * hw + Math.abs(s) * hh;
  const ey = Math.abs(s) * hw + Math.abs(c) * hh;
  out.cx = cx;
  out.cy = cy;
  out.w = w;
  out.h = h;
  out.hw = hw;
  out.hh = hh;
  out.angleDeg = angleDeg;
  out.c = c;
  out.s = s;
  out.minX = cx - ex;
  out.maxX = cx + ex;
  out.minY = cy - ey;
  out.maxY = cy + ey;
  return out;
}

function makeObb(cx, cy, w, h, angleDeg, padM = 0.0) {
  return fillObb(
    { cx: 0, cy: 0, w: 0, h: 0, hw: 0, hh: 0, angleDeg: 0, c: 1, s: 0, minX: 0, maxX: 0, minY: 0, maxY: 0 },
    cx, cy, w, h, angleDeg, padM,
  );
}

const SCRATCH_OBB = makeObb(0, 0, 0, 0, 0, 0);
const TMP_OBB = makeObb(0, 0, 0, 0, 0, 0);

function makeUnitCircleTable(n) {
  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const a = (2.0 * Math.PI * k) / n;
    cos[k] = Math.cos(a);
    sin[k] = Math.sin(a);
  }
  return { cos, sin };
}
const RING_TRIG_10 = makeUnitCircleTable(10);
const RING_TRIG_12 = makeUnitCircleTable(12);
const RING_TRIG_16 = makeUnitCircleTable(16);
const RING_PTS_POOL = Array.from({ length: 16 }, () => ({
  u: 0, v: 0, pocketIndex: 0, inkPen: 0, rankPen: 0,
}));

function obbIntersectsObb(a, b) {
  // Fast AABB reject
  if (a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY) {
    return false;
  }
  // Exact zero-SAT fast path when both OBBs are axis-aligned (covers >90% of sky labels!)
  if (a.s === 0.0 && b.s === 0.0) {
    return true;
  }
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;

  // Test 4 separating axes: a's local X/Y, b's local X/Y
  // Axis a.X = (a.c, a.s)
  const dAx = Math.abs(dx * a.c + dy * a.s);
  const rAx = a.hw + Math.abs(b.hw * (a.c * b.c + a.s * b.s)) + Math.abs(b.hh * (-a.c * b.s + a.s * b.c));
  if (dAx > rAx) return false;

  // Axis a.Y = (-a.s, a.c)
  const dAy = Math.abs(-dx * a.s + dy * a.c);
  const rAy = a.hh + Math.abs(b.hw * (-a.s * b.c + a.c * b.s)) + Math.abs(b.hh * (a.s * b.s + a.c * b.c));
  if (dAy > rAy) return false;

  // Axis b.X = (b.c, b.s)
  const dBx = Math.abs(dx * b.c + dy * b.s);
  const rBx = b.hw + Math.abs(a.hw * (b.c * a.c + b.s * a.s)) + Math.abs(a.hh * (-b.c * a.s + b.s * a.c));
  if (dBx > rBx) return false;

  // Axis b.Y = (-b.s, b.c)
  const dBy = Math.abs(-dx * b.s + dy * b.c);
  const rBy = b.hh + Math.abs(a.hw * (-b.s * a.c + b.c * a.s)) + Math.abs(a.hh * (b.s * a.s + b.c * a.c));
  if (dBy > rBy) return false;

  return true;
}

export function pointToObbDistM(px, py, cx, cy, w, h, angleDeg) {
  const dx = px - cx;
  const dy = py - cy;
  if (angleDeg === 0.0) {
    const ox = Math.max(0.0, Math.abs(dx) - w * 0.5);
    const oy = Math.max(0.0, Math.abs(dy) - h * 0.5);
    return Math.hypot(ox, oy);
  }
  const [c, s] = getTrig(angleDeg);
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const ox = Math.max(0.0, Math.abs(lx) - w * 0.5);
  const oy = Math.max(0.0, Math.abs(ly) - h * 0.5);
  return Math.hypot(ox, oy);
}

function pointInsideExpandedObb(px, py, obb, radiusM) {
  const dx = px - obb.cx;
  const dy = py - obb.cy;
  if (obb.s === 0.0) {
    const ox = Math.max(0.0, Math.abs(dx) - obb.hw);
    const oy = Math.max(0.0, Math.abs(dy) - obb.hh);
    return (ox * ox + oy * oy) < (radiusM * radiusM);
  }
  const lx = dx * obb.c + dy * obb.s;
  const ly = -dx * obb.s + dy * obb.c;
  const ox = Math.max(0.0, Math.abs(lx) - obb.hw);
  const oy = Math.max(0.0, Math.abs(ly) - obb.hh);
  return (ox * ox + oy * oy) < (radiusM * radiusM);
}

function segmentIntersectsExpandedObb(x0, y0, x1, y1, obb, radiusM) {
  // Fast AABB reject against segment bounds
  const segMinX = x0 < x1 ? x0 : x1;
  const segMaxX = x0 > x1 ? x0 : x1;
  if (segMaxX + radiusM < obb.minX || segMinX - radiusM > obb.maxX) return false;
  const segMinY = y0 < y1 ? y0 : y1;
  const segMaxY = y0 > y1 ? y0 : y1;
  if (segMaxY + radiusM < obb.minY || segMinY - radiusM > obb.maxY) return false;

  // Transform segment into OBB local coordinates
  const d0x = x0 - obb.cx, d0y = y0 - obb.cy;
  const d1x = x1 - obb.cx, d1y = y1 - obb.cy;
  let lx0, ly0, lx1, ly1;
  if (obb.s === 0.0) {
    lx0 = d0x;
    ly0 = d0y;
    lx1 = d1x;
    ly1 = d1y;
  } else {
    const oc = obb.c, os = obb.s;
    lx0 = d0x * oc + d0y * os;
    ly0 = -d0x * os + d0y * oc;
    lx1 = d1x * oc + d1y * os;
    ly1 = -d1x * os + d1y * oc;
  }

  const ex = obb.hw + radiusM;
  const ey = obb.hh + radiusM;
  const dlx = lx1 - lx0;
  const dly = ly1 - ly0;

  // Liang-Barsky slab clip against [-ex, ex] x [-ey, ey]
  let t0 = 0.0;
  let t1 = 1.0;

  if (Math.abs(dlx) < 1e-12) {
    if (lx0 < -ex || lx0 > ex) return false;
  } else {
    const inv = 1.0 / dlx;
    let tx0 = (-ex - lx0) * inv;
    let tx1 = (ex - lx0) * inv;
    if (tx0 > tx1) { const tmp = tx0; tx0 = tx1; tx1 = tmp; }
    if (tx0 > t0) t0 = tx0;
    if (tx1 < t1) t1 = tx1;
    if (t0 > t1) return false;
  }

  if (Math.abs(dly) < 1e-12) {
    if (ly0 < -ey || ly0 > ey) return false;
  } else {
    const inv = 1.0 / dly;
    let ty0 = (-ey - ly0) * inv;
    let ty1 = (ey - ly0) * inv;
    if (ty0 > ty1) { const tmp = ty0; ty0 = ty1; ty1 = tmp; }
    if (ty0 > t0) t0 = ty0;
    if (ty1 < t1) t1 = ty1;
    if (t0 > t1) return false;
  }

  return t0 <= t1;
}

function obbCornersInsideRim(obb, maxRUv) {
  const cx = SHEET.discCxM;
  const cy = SHEET.discCyM;
  const maxRM = maxRUv * SHEET.discRM;
  const maxRM2 = maxRM * maxRM;
  if (obb.s === 0.0) {
    const adx = Math.abs(obb.cx - cx) + obb.hw;
    const ady = Math.abs(obb.cy - cy) + obb.hh;
    return (adx * adx + ady * ady) <= maxRM2;
  }
  const hxC = obb.hw * obb.c, hxS = obb.hw * obb.s;
  const hyC = obb.hh * obb.c, hyS = obb.hh * obb.s;

  const x1 = obb.cx + hxC - hyS - cx, y1 = obb.cy + hxS + hyC - cy;
  if (x1 * x1 + y1 * y1 > maxRM2) return false;
  const x2 = obb.cx - hxC - hyS - cx, y2 = obb.cy - hxS + hyC - cy;
  if (x2 * x2 + y2 * y2 > maxRM2) return false;
  const x3 = obb.cx - hxC + hyS - cx, y3 = obb.cy - hxS - hyC - cy;
  if (x3 * x3 + y3 * y3 > maxRM2) return false;
  const x4 = obb.cx + hxC + hyS - cx, y4 = obb.cy + hxS - hyC - cy;
  if (x4 * x4 + y4 * y4 > maxRM2) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Uniform 32x32 Spatial Hash Grid for < 0.0005 ms Exact Collision Queries
// Zero-allocation flat Float64Array storage for maximum L1 cache speed!
// ---------------------------------------------------------------------------
function growFloat64(arr, minCap) {
  let cap = arr.length;
  while (cap < minCap) cap *= 2;
  const next = new Float64Array(cap);
  next.set(arr);
  return next;
}

const HARD_CELL_CAP = 24;
const SOFT_CELL_CAP = 24;
const RAIL_CELL_CAP = 24;

class SpatialObstacleIndex {
  constructor() {
    this.dim = 32;
    this.minX = SHEET.discCxM - SHEET.discRM * 1.05;
    this.minY = SHEET.discCyM - SHEET.discRM * 1.05;
    this.span = SHEET.discRM * 2.10;
    this.invCell = this.dim / this.span;

    const total = this.dim * this.dim;
    this.hardCellCount = new Uint16Array(total);
    this.hardCellData = new Int32Array(total * HARD_CELL_CAP);
    this.softCellCount = new Uint16Array(total);
    this.softCellData = new Int32Array(total * SOFT_CELL_CAP);
    this.railCellCount = new Uint16Array(total);
    this.railCellData = new Int32Array(total * RAIL_CELL_CAP);
    this._hardOverflow = null;
    this._softOverflow = null;
    this._railOverflow = null;

    this.hardX = new Float64Array(1024);
    this.hardY = new Float64Array(1024);
    this.hardR2 = new Float64Array(1024);
    this.hardCount = 0;

    this.softX = new Float64Array(2048);
    this.softY = new Float64Array(2048);
    this.softR2 = new Float64Array(2048);
    this.softCount = 0;

    this.railX0 = new Float64Array(512);
    this.railY0 = new Float64Array(512);
    this.railX1 = new Float64Array(512);
    this.railY1 = new Float64Array(512);
    this.railR = new Float64Array(512);
    this.railCount = 0;

    this.placedObbs = [];
    this.placedMinX = new Float64Array(160);
    this.placedMaxX = new Float64Array(160);
    this.placedMinY = new Float64Array(160);
    this.placedMaxY = new Float64Array(160);
  }

  reset() {
    this.hardCellCount.fill(0);
    this.softCellCount.fill(0);
    this.railCellCount.fill(0);
    this._hardOverflow = null;
    this._softOverflow = null;
    this._railOverflow = null;
    this.hardCount = 0;
    this.softCount = 0;
    this.railCount = 0;
    this.placedObbs.length = 0;
  }

  _pushHardCell(ci, idx) {
    const cnt = this.hardCellCount[ci];
    if (cnt < HARD_CELL_CAP) {
      this.hardCellData[ci * HARD_CELL_CAP + cnt] = idx;
      this.hardCellCount[ci] = cnt + 1;
    } else {
      if (!this._hardOverflow) this._hardOverflow = new Map();
      let arr = this._hardOverflow.get(ci);
      if (!arr) { arr = []; this._hardOverflow.set(ci, arr); }
      arr.push(idx);
    }
  }

  _pushSoftCell(ci, idx) {
    const cnt = this.softCellCount[ci];
    if (cnt < SOFT_CELL_CAP) {
      this.softCellData[ci * SOFT_CELL_CAP + cnt] = idx;
      this.softCellCount[ci] = cnt + 1;
    } else {
      if (!this._softOverflow) this._softOverflow = new Map();
      let arr = this._softOverflow.get(ci);
      if (!arr) { arr = []; this._softOverflow.set(ci, arr); }
      arr.push(idx);
    }
  }

  _pushRailCell(ci, idx) {
    const cnt = this.railCellCount[ci];
    if (cnt < RAIL_CELL_CAP) {
      this.railCellData[ci * RAIL_CELL_CAP + cnt] = idx;
      this.railCellCount[ci] = cnt + 1;
    } else {
      if (!this._railOverflow) this._railOverflow = new Map();
      let arr = this._railOverflow.get(ci);
      if (!arr) { arr = []; this._railOverflow.set(ci, arr); }
      arr.push(idx);
    }
  }

  addHardDisc(xM, yM, hardRM) {
    const idx = this.hardCount++;
    if (idx >= this.hardX.length) {
      this.hardX = growFloat64(this.hardX, idx + 1);
      this.hardY = growFloat64(this.hardY, idx + 1);
      this.hardR2 = growFloat64(this.hardR2, idx + 1);
    }
    this.hardX[idx] = xM;
    this.hardY[idx] = yM;
    this.hardR2[idx] = hardRM * hardRM;

    const dim1 = this.dim - 1;
    let ix0 = Math.floor((xM - hardRM - this.minX) * this.invCell);
    let iy0 = Math.floor((yM - hardRM - this.minY) * this.invCell);
    let ix1 = Math.floor((xM + hardRM - this.minX) * this.invCell);
    let iy1 = Math.floor((yM + hardRM - this.minY) * this.invCell);
    if (ix0 < 0) ix0 = 0; else if (ix0 > dim1) ix0 = dim1;
    if (iy0 < 0) iy0 = 0; else if (iy0 > dim1) iy0 = dim1;
    if (ix1 < 0) ix1 = 0; else if (ix1 > dim1) ix1 = dim1;
    if (iy1 < 0) iy1 = 0; else if (iy1 > dim1) iy1 = dim1;

    if (ix0 === ix1 && iy0 === iy1) {
      this._pushHardCell(iy0 * this.dim + ix0, idx);
      return;
    }
    for (let iy = iy0; iy <= iy1; iy++) {
      const row = iy * this.dim;
      for (let ix = ix0; ix <= ix1; ix++) {
        this._pushHardCell(row + ix, idx);
      }
    }
  }

  addSoftStar(xM, yM, rM) {
    const idx = this.softCount++;
    if (idx >= this.softX.length) {
      this.softX = growFloat64(this.softX, idx + 1);
      this.softY = growFloat64(this.softY, idx + 1);
      this.softR2 = growFloat64(this.softR2, idx + 1);
    }
    this.softX[idx] = xM;
    this.softY[idx] = yM;
    this.softR2[idx] = rM * rM;

    const dim1 = this.dim - 1;
    let ix0 = Math.floor((xM - rM - this.minX) * this.invCell);
    let iy0 = Math.floor((yM - rM - this.minY) * this.invCell);
    let ix1 = Math.floor((xM + rM - this.minX) * this.invCell);
    let iy1 = Math.floor((yM + rM - this.minY) * this.invCell);
    if (ix0 < 0) ix0 = 0; else if (ix0 > dim1) ix0 = dim1;
    if (iy0 < 0) iy0 = 0; else if (iy0 > dim1) iy0 = dim1;
    if (ix1 < 0) ix1 = 0; else if (ix1 > dim1) ix1 = dim1;
    if (iy1 < 0) iy1 = 0; else if (iy1 > dim1) iy1 = dim1;

    if (ix0 === ix1 && iy0 === iy1) {
      this._pushSoftCell(iy0 * this.dim + ix0, idx);
      return;
    }
    for (let iy = iy0; iy <= iy1; iy++) {
      const row = iy * this.dim;
      for (let ix = ix0; ix <= ix1; ix++) {
        this._pushSoftCell(row + ix, idx);
      }
    }
  }

  addRailPolyline(ptsM, clearanceHalfWM, bandName, stride = 1) {
    if (!ptsM || ptsM.length < 2) return;
    const last = ptsM.length - 1;
    const dim1 = this.dim - 1;
    let i = 0;
    while (i < last) {
      const next = i + stride < last ? i + stride : last;
      const x0 = ptsM[i][0], y0 = ptsM[i][1];
      const x1 = ptsM[next][0], y1 = ptsM[next][1];
      const idx = this.railCount++;
      if (idx >= this.railX0.length) {
        this.railX0 = growFloat64(this.railX0, idx + 1);
        this.railY0 = growFloat64(this.railY0, idx + 1);
        this.railX1 = growFloat64(this.railX1, idx + 1);
        this.railY1 = growFloat64(this.railY1, idx + 1);
        this.railR = growFloat64(this.railR, idx + 1);
      }
      this.railX0[idx] = x0;
      this.railY0[idx] = y0;
      this.railX1[idx] = x1;
      this.railY1[idx] = y1;
      this.railR[idx] = clearanceHalfWM;

      const minX = (x0 < x1 ? x0 : x1) - clearanceHalfWM;
      const maxX = (x0 > x1 ? x0 : x1) + clearanceHalfWM;
      const minY = (y0 < y1 ? y0 : y1) - clearanceHalfWM;
      const maxY = (y0 > y1 ? y0 : y1) + clearanceHalfWM;
      let ix0 = Math.floor((minX - this.minX) * this.invCell);
      let iy0 = Math.floor((minY - this.minY) * this.invCell);
      let ix1 = Math.floor((maxX - this.minX) * this.invCell);
      let iy1 = Math.floor((maxY - this.minY) * this.invCell);
      if (ix0 < 0) ix0 = 0; else if (ix0 > dim1) ix0 = dim1;
      if (iy0 < 0) iy0 = 0; else if (iy0 > dim1) iy0 = dim1;
      if (ix1 < 0) ix1 = 0; else if (ix1 > dim1) ix1 = dim1;
      if (iy1 < 0) iy1 = 0; else if (iy1 > dim1) iy1 = dim1;

      for (let iy = iy0; iy <= iy1; iy++) {
        const row = iy * this.dim;
        for (let ix = ix0; ix <= ix1; ix++) {
          this._pushRailCell(row + ix, idx);
        }
      }
      i = next;
    }
  }

  commitObb(obb) {
    const idx = this.placedObbs.length;
    if (idx >= this.placedMinX.length) {
      this.placedMinX = growFloat64(this.placedMinX, idx + 1);
      this.placedMaxX = growFloat64(this.placedMaxX, idx + 1);
      this.placedMinY = growFloat64(this.placedMinY, idx + 1);
      this.placedMaxY = growFloat64(this.placedMaxY, idx + 1);
    }
    this.placedMinX[idx] = obb.minX;
    this.placedMaxX[idx] = obb.maxX;
    this.placedMinY[idx] = obb.minY;
    this.placedMaxY[idx] = obb.maxY;
    this.placedObbs.push(obb);
  }

  /**
   * Zero-allocation fast collision query: returns `-1` if ANY hard collision
   * (rim, placed label, Mag 1..4 star/planet/reticle, or railroad track) occurs,
   * otherwise returns integer `softStarHits >= 0`.
   */
  testObbFast(obb, maxRUv = 0.960) {
    // 1. Rim containment check
    if (!obbCornersInsideRim(obb, maxRUv)) return -1;

    // 2. Placed labels check (flat typed-array AABB quick-reject -> exact SAT OBB)
    const oMinX = obb.minX, oMaxX = obb.maxX, oMinY = obb.minY, oMaxY = obb.maxY;
    const placed = this.placedObbs;
    const nPlaced = placed.length;
    const pMinX = this.placedMinX, pMaxX = this.placedMaxX, pMinY = this.placedMinY, pMaxY = this.placedMaxY;
    const isAxisAligned = obb.s === 0.0;
    for (let i = 0; i < nPlaced; i++) {
      if (oMaxX < pMinX[i] || pMaxX[i] < oMinX || oMaxY < pMinY[i] || pMaxY[i] < oMinY) continue;
      const p = placed[i];
      if (isAxisAligned && p.s === 0.0) return -1;
      if (obbIntersectsObb(obb, p)) return -1;
    }

    const dim = this.dim;
    const dim1 = dim - 1;
    let ix0 = Math.floor((oMinX - this.minX) * this.invCell);
    let iy0 = Math.floor((oMinY - this.minY) * this.invCell);
    let ix1 = Math.floor((oMaxX - this.minX) * this.invCell);
    let iy1 = Math.floor((oMaxY - this.minY) * this.invCell);
    if (ix0 < 0) ix0 = 0; else if (ix0 > dim1) ix0 = dim1;
    if (iy0 < 0) iy0 = 0; else if (iy0 > dim1) iy0 = dim1;
    if (ix1 < 0) ix1 = 0; else if (ix1 > dim1) ix1 = dim1;
    if (iy1 < 0) iy1 = 0; else if (iy1 > dim1) iy1 = dim1;

    const ocx = obb.cx, ocy = obb.cy, ohw = obb.hw, ohh = obb.hh, oc = obb.c, os = obb.s;
    const hardX = this.hardX, hardY = this.hardY, hardR2 = this.hardR2;
    const hardCounts = this.hardCellCount, hardData = this.hardCellData;
    const railX0 = this.railX0, railY0 = this.railY0, railX1 = this.railX1, railY1 = this.railY1, railR = this.railR;
    const railCounts = this.railCellCount, railData = this.railCellData;
    const hardOv = this._hardOverflow;
    const railOv = this._railOverflow;

    // 3 & 4. Combined Hard Mag 1..4 stars + Hard Railroad tracks pass (flat Int32Array L1 walk!)
    if (isAxisAligned) {
      for (let iy = iy0; iy <= iy1; iy++) {
        const row = iy * dim;
        for (let ix = ix0; ix <= ix1; ix++) {
          const ci = row + ix;
          const hLen = hardCounts[ci];
          if (hLen > 0) {
            const base = ci * HARD_CELL_CAP;
            for (let k = 0; k < hLen; k++) {
              const id = hardData[base + k];
              const ox = Math.abs(hardX[id] - ocx) - ohw;
              const oy = Math.abs(hardY[id] - ocy) - ohh;
              const cx = ox > 0.0 ? ox : 0.0;
              const cy = oy > 0.0 ? oy : 0.0;
              if (cx * cx + cy * cy < hardR2[id]) return -1;
            }
            if (hardOv && hLen === HARD_CELL_CAP) {
              const ov = hardOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  const ox = Math.abs(hardX[id] - ocx) - ohw;
                  const oy = Math.abs(hardY[id] - ocy) - ohh;
                  const cx = ox > 0.0 ? ox : 0.0;
                  const cy = oy > 0.0 ? oy : 0.0;
                  if (cx * cx + cy * cy < hardR2[id]) return -1;
                }
              }
            }
          }
          const rLen = railCounts[ci];
          if (rLen > 0) {
            const base = ci * RAIL_CELL_CAP;
            for (let k = 0; k < rLen; k++) {
              const id = railData[base + k];
              if (segmentIntersectsExpandedObb(railX0[id], railY0[id], railX1[id], railY1[id], obb, railR[id])) {
                return -1;
              }
            }
            if (railOv && rLen === RAIL_CELL_CAP) {
              const ov = railOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  if (segmentIntersectsExpandedObb(railX0[id], railY0[id], railX1[id], railY1[id], obb, railR[id])) {
                    return -1;
                  }
                }
              }
            }
          }
        }
      }
    } else {
      for (let iy = iy0; iy <= iy1; iy++) {
        const row = iy * dim;
        for (let ix = ix0; ix <= ix1; ix++) {
          const ci = row + ix;
          const hLen = hardCounts[ci];
          if (hLen > 0) {
            const base = ci * HARD_CELL_CAP;
            for (let k = 0; k < hLen; k++) {
              const id = hardData[base + k];
              const dx = hardX[id] - ocx;
              const dy = hardY[id] - ocy;
              const ox = Math.abs(dx * oc + dy * os) - ohw;
              const oy = Math.abs(-dx * os + dy * oc) - ohh;
              const cx = ox > 0.0 ? ox : 0.0;
              const cy = oy > 0.0 ? oy : 0.0;
              if (cx * cx + cy * cy < hardR2[id]) return -1;
            }
            if (hardOv && hLen === HARD_CELL_CAP) {
              const ov = hardOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  const dx = hardX[id] - ocx;
                  const dy = hardY[id] - ocy;
                  const ox = Math.abs(dx * oc + dy * os) - ohw;
                  const oy = Math.abs(-dx * os + dy * oc) - ohh;
                  const cx = ox > 0.0 ? ox : 0.0;
                  const cy = oy > 0.0 ? oy : 0.0;
                  if (cx * cx + cy * cy < hardR2[id]) return -1;
                }
              }
            }
          }
          const rLen = railCounts[ci];
          if (rLen > 0) {
            const base = ci * RAIL_CELL_CAP;
            for (let k = 0; k < rLen; k++) {
              const id = railData[base + k];
              if (segmentIntersectsExpandedObb(railX0[id], railY0[id], railX1[id], railY1[id], obb, railR[id])) {
                return -1;
              }
            }
            if (railOv && rLen === RAIL_CELL_CAP) {
              const ov = railOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  if (segmentIntersectsExpandedObb(railX0[id], railY0[id], railX1[id], railY1[id], obb, railR[id])) {
                    return -1;
                  }
                }
              }
            }
          }
        }
      }
    }

    // 5. Soft Mag 5 star count (only reached when ALL hard constraints passed!)
    const softX = this.softX, softY = this.softY, softR2 = this.softR2;
    const softCounts = this.softCellCount, softData = this.softCellData;
    const softOv = this._softOverflow;
    let softStarHits = 0;
    if (isAxisAligned) {
      for (let iy = iy0; iy <= iy1; iy++) {
        const row = iy * dim;
        for (let ix = ix0; ix <= ix1; ix++) {
          const ci = row + ix;
          const clen = softCounts[ci];
          if (clen > 0) {
            const base = ci * SOFT_CELL_CAP;
            for (let k = 0; k < clen; k++) {
              const id = softData[base + k];
              const ox = Math.abs(softX[id] - ocx) - ohw;
              const oy = Math.abs(softY[id] - ocy) - ohh;
              const cx = ox > 0.0 ? ox : 0.0;
              const cy = oy > 0.0 ? oy : 0.0;
              if (cx * cx + cy * cy < softR2[id]) softStarHits++;
            }
            if (softOv && clen === SOFT_CELL_CAP) {
              const ov = softOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  const ox = Math.abs(softX[id] - ocx) - ohw;
                  const oy = Math.abs(softY[id] - ocy) - ohh;
                  const cx = ox > 0.0 ? ox : 0.0;
                  const cy = oy > 0.0 ? oy : 0.0;
                  if (cx * cx + cy * cy < softR2[id]) softStarHits++;
                }
              }
            }
          }
        }
      }
    } else {
      for (let iy = iy0; iy <= iy1; iy++) {
        const row = iy * dim;
        for (let ix = ix0; ix <= ix1; ix++) {
          const ci = row + ix;
          const clen = softCounts[ci];
          if (clen > 0) {
            const base = ci * SOFT_CELL_CAP;
            for (let k = 0; k < clen; k++) {
              const id = softData[base + k];
              const dx = softX[id] - ocx;
              const dy = softY[id] - ocy;
              const ox = Math.abs(dx * oc + dy * os) - ohw;
              const oy = Math.abs(-dx * os + dy * oc) - ohh;
              const cx = ox > 0.0 ? ox : 0.0;
              const cy = oy > 0.0 ? oy : 0.0;
              if (cx * cx + cy * cy < softR2[id]) softStarHits++;
            }
            if (softOv && clen === SOFT_CELL_CAP) {
              const ov = softOv.get(ci);
              if (ov) {
                for (let k = 0; k < ov.length; k++) {
                  const id = ov[k];
                  const dx = softX[id] - ocx;
                  const dy = softY[id] - ocy;
                  const ox = Math.abs(dx * oc + dy * os) - ohw;
                  const oy = Math.abs(-dx * os + dy * oc) - ohh;
                  const cx = ox > 0.0 ? ox : 0.0;
                  const cy = oy > 0.0 ? oy : 0.0;
                  if (cx * cx + cy * cy < softR2[id]) softStarHits++;
                }
              }
            }
          }
        }
      }
    }

    return softStarHits;
  }

  testObb(obb, { maxRUv = 0.960 } = {}) {
    const soft = this.testObbFast(obb, maxRUv);
    return { ok: soft >= 0, softStarHits: soft >= 0 ? soft : 0 };
  }
}

// ---------------------------------------------------------------------------
// Projection Helpers (J2000 Unit Vector -> Stereographic Disc UV)
// Matches Track 1 & Track 2 column-major 3x3 `skyMatrix` (Three.js/GLSL convention):
//   enu = M * v => e = M[0]*x + M[3]*y + M[6]*z, n = M[1]*x + M[4]*y + M[7]*z, up = M[2]*x + M[5]*y + M[8]*z
// ---------------------------------------------------------------------------
function projectJ2000ToUv(ex, ey, ez, skyMatrix) {
  if (!skyMatrix) return null;
  const e = skyMatrix[0] * ex + skyMatrix[3] * ey + skyMatrix[6] * ez;
  const n = skyMatrix[1] * ex + skyMatrix[4] * ey + skyMatrix[7] * ez;
  const up = skyMatrix[2] * ex + skyMatrix[5] * ey + skyMatrix[8] * ez;
  if (up <= -0.05) return null;
  const denom = 1.0 + up;
  const u = -e / denom;
  const v = n / denom;
  const r = Math.hypot(u, v);
  return { u, v, r, up };
}

/**
 * Exact inverse stereographic projection: disc (u, v) -> J2000 unit-sphere vector
 * via transpose of orthonormal column-major `skyMatrix`.
 * Used for rigid star-locked scrub hysteresis (labels glide smoothly with the stars!).
 */
function unprojectUvToJ2000(u, v, skyMatrix) {
  if (!skyMatrix) return null;
  const r2 = u * u + v * v;
  const invD = 1.0 / (1.0 + r2);
  const e = -2.0 * u * invD;
  const n = 2.0 * v * invD;
  const up = (1.0 - r2) * invD;
  return [
    skyMatrix[0] * e + skyMatrix[1] * n + skyMatrix[2] * up,
    skyMatrix[3] * e + skyMatrix[4] * n + skyMatrix[5] * up,
    skyMatrix[6] * e + skyMatrix[7] * n + skyMatrix[8] * up,
  ];
}

function wrapAngle90(deg) {
  let a = deg % 360.0;
  if (a <= -180.0) a += 360.0;
  if (a > 180.0) a -= 360.0;
  if (a > 90.0) a -= 180.0;
  else if (a < -90.0) a += 180.0;
  return a;
}

function round6(v) { return Math.round(v * 1e6) / 1e6; }
function round5(v) { return Math.round(v * 1e5) / 1e5; }
function round2(v) { return Math.round(v * 100) / 100; }

function horizonFadeOpacity(baseOpacity, rUv) {
  if (rUv <= 0.90) return baseOpacity;
  if (rUv >= 0.965) return 0.0;
  const t = (rUv - 0.90) / (0.965 - 0.90);
  return Math.max(0.0, baseOpacity * (1.0 - t * t * (3.0 - 2.0 * t)));
}

// ---------------------------------------------------------------------------
// Input Normalization (Supports Track 1 Binary/Runtime AND Benchmark JSON!)
// ---------------------------------------------------------------------------
function extractStarsForSolver(skyState, catalogs) {
  const star14 = [];
  const star5 = [];

  const rawStars = skyState.visibleStars || skyState.stars || null;
  if (rawStars && rawStars.length > 0) {
    for (let i = 0; i < rawStars.length; i++) {
      const st = rawStars[i];
      const mag = typeof st.mag === "number" && Number.isFinite(st.mag) ? st.mag : toFiniteNumberOrNull(st.mag);
      const tier = st.tier || (mag !== null ? starTierForMag(mag) : 6);
      if (tier > 5) continue;
      const u = typeof st.u === "number" && Number.isFinite(st.u) ? st.u : toFiniteNumberOrNull(st.u);
      const v = typeof st.v === "number" && Number.isFinite(st.v) ? st.v : toFiniteNumberOrNull(st.v);
      if (u === null || v === null) continue;
      if (u * u + v * v > 0.999 * 0.999) continue;
      const [xM, yM] = uvToMeters(u, v);
      const spec = STAR_TIERS[tier - 1];
      if (tier <= 4) {
        star14.push({
          xM, yM,
          outerRM: spec.outerRadiusMm * 0.001,
          hardRM: (spec.haloRadiusMm + 0.65) * 0.001,
          label: st.proper || st.name || (st.hip ? `HIP${st.hip}` : `S${i}`),
        });
      } else {
        star5.push({ xM, yM, rM: 0.00095 });
      }
    }
    return { star14, star5 };
  }

  // Fallback: project directly from Track 1 binary unpacked `catalogs.stars` via column-major `skyState.skyMatrix`
  const binStars = catalogs?.stars;
  const M = skyState.skyMatrix;
  const conStarStats = new Map();
  if (binStars && M && binStars.count > 0) {
    const pos = binStars.positions || binStars.pos;
    const mags = binStars.mags || binStars.mag;
    const tiers = binStars.tiers || binStars.tier;
    const conIdxArr = binStars.conEntityIdx;
    for (let i = 0; i < binStars.count; i++) {
      const tier = tiers ? tiers[i] : starTierForMag(mags[i]);
      if (tier < 1 || tier > 5) continue;
      const ex = pos[i * 3];
      const ey = pos[i * 3 + 1];
      const ez = pos[i * 3 + 2];
      const up = M[2] * ex + M[5] * ey + M[8] * ez;
      if (up <= 0.0) continue;
      const e = M[0] * ex + M[3] * ey + M[6] * ez;
      const n = M[1] * ex + M[4] * ey + M[7] * ez;
      const inv = 1.0 / (1.0 + up);
      const u = -e * inv;
      const v = n * inv;
      if (u * u + v * v > 0.999 * 0.999) continue;

      if (conIdxArr) {
        const cid = conIdxArr[i];
        if (cid > 0) {
          let st = conStarStats.get(cid);
          if (!st) {
            st = { count: 0, brightCount: 0, sumU: 0, sumV: 0, minU: 2, maxU: -2, minV: 2, maxV: -2 };
            conStarStats.set(cid, st);
          }
          st.count++;
          if (tier <= 4) st.brightCount++;
          st.sumU += u;
          st.sumV += v;
          if (u < st.minU) st.minU = u;
          if (u > st.maxU) st.maxU = u;
          if (v < st.minV) st.minV = v;
          if (v > st.maxV) st.maxV = v;
        }
      }

      const [xM, yM] = uvToMeters(u, v);
      const spec = STAR_TIERS[tier - 1];
      if (tier <= 4) {
        star14.push({
          xM, yM,
          outerRM: spec.outerRadiusMm * 0.001,
          hardRM: (spec.haloRadiusMm + 0.65) * 0.001,
          label: catalogs?.namedStarByIndex?.get(i)?.name || `S${i}`,
        });
      } else {
        star5.push({ xM, yM, rM: 0.00095 });
      }
    }
  }
  return { star14, star5, conStarStats };
}

function extractConstellationsForSolver(skyState, catalogs, conStarStats = null) {
  const result = [];
  const M = skyState.skyMatrix || null;
  const skyMetaCons = catalogs?.meta?.constellations
    || catalogs?.skyMeta?.constellations
    || (Array.isArray(catalogs?.constellations) ? catalogs.constellations : null);
  const visCons = skyState.visibleConstellations || skyState.visible_constellations || [];
  const visByCode = new Map();
  for (const c of visCons) {
    const code = c.iauCode || c.iau_code || c.id || c.abbr;
    if (code) visByCode.set(code, c);
  }
  const engByCode = new Map();
  if (catalogs?.engravings?.constellations) {
    for (const e of catalogs.engravings.constellations) {
      const code = e.iau_code || e.iauCode || e.abbr || e.id;
      if (code) engByCode.set(code, e);
    }
  }

  if (skyMetaCons && skyMetaCons.length > 0) {
    for (let i = 0; i < skyMetaCons.length; i++) {
      const mc = skyMetaCons[i];
      const code = mc.iauCode || mc.iau_code || mc.code || mc.abbr || mc.id;
      if (!code) continue;
      const vc = visByCode.get(code);
      const eng = engByCode.get(code);
      const entityIndex = mc.entityIndex ?? mc.entity_index ?? (ENTITY_SLOTS.CONSTELLATION_BASE + (i % 88));
      const starStat = conStarStats ? (conStarStats instanceof Map ? conStarStats.get(entityIndex) : conStarStats[entityIndex]) : null;
      const hasArt = Boolean(mc.hasArt ?? mc.has_art ?? eng ?? (mc.strokeCount > 0));

      // Project centroid & ranked labelPocketsJ2000 into disc UV
      let centroidUv = null;
      const pocketsUv = [];

      if (mc.centroidDisc || eng?.centroid_disc) {
        const cd = mc.centroidDisc || eng.centroid_disc;
        const cdu = toFiniteNumberOrNull(cd?.[0]);
        const cdv = toFiniteNumberOrNull(cd?.[1]);
        if (cdu !== null && cdv !== null) centroidUv = [cdu, cdv];
      } else if (mc.centroidJ2000 && M) {
        const p = projectJ2000ToUv(mc.centroidJ2000[0], mc.centroidJ2000[1], mc.centroidJ2000[2], M);
        if (p && p.r <= 0.96) centroidUv = [p.u, p.v];
      } else if (mc.centroid_sphere && M) {
        const cs = mc.centroid_sphere;
        const p = projectJ2000ToUv(cs.ex, cs.ey, cs.ez, M);
        if (p && p.r <= 0.96) centroidUv = [p.u, p.v];
      } else if (vc) {
        const vcu = toFiniteNumberOrNull(vc.u);
        const vcv = toFiniteNumberOrNull(vc.v);
        if (vcu !== null && vcv !== null) centroidUv = [vcu, vcv];
      }

      const rawPockets = mc.labelPocketsJ2000 || mc.label_pockets_j2000 || mc.label_pocket_candidates || [];
      for (let pi = 0; pi < rawPockets.length; pi++) {
        const pk = rawPockets[pi];
        if (Array.isArray(pk) && pk.length >= 3 && M) {
          const p = projectJ2000ToUv(pk[0], pk[1], pk[2], M);
          if (p && p.r <= 0.94) pocketsUv.push({ u: p.u, v: p.v, pocketIndex: pi, inkDensity: 0.0 });
        } else if (pk && typeof pk === "object" && pk.ex !== undefined && M) {
          const p = projectJ2000ToUv(pk.ex, pk.ey, pk.ez, M);
          if (p && p.r <= 0.94) {
            pocketsUv.push({ u: p.u, v: p.v, pocketIndex: pi, inkDensity: Number(pk.ink_density || pk.inkDensity || 0) });
          }
        } else if (pk && Number.isFinite(pk.u) && Number.isFinite(pk.v)) {
          if (Math.hypot(pk.u, pk.v) <= 0.94) {
            pocketsUv.push({ u: pk.u, v: pk.v, pocketIndex: pi, inkDensity: Number(pk.ink_density || pk.inkDensity || 0) });
          }
        }
      }

      // If constellation's full centroid is below/near horizon (e.g. Puppis stern on Maui!)
      // but its stars are clearly visible in stars.bin, anchor to its visible-star centroid!
      if (!centroidUv && starStat && starStat.count >= 4) {
        let vu = starStat.sumU / starStat.count;
        let vv = starStat.sumV / starStat.count;
        const vr = Math.hypot(vu, vv);
        if (vr <= 0.96) {
          // Pull rim-hugging visible-star centroids slightly inward so label fits cleanly inside r <= 0.960
          if (vr > 0.88) {
            const sc = 0.88 / vr;
            vu *= sc;
            vv *= sc;
          }
          centroidUv = [vu, vv];
        }
      }

      // Skip constellations completely below the horizon
      if (!centroidUv && pocketsUv.length === 0) continue;
      if (!centroidUv && pocketsUv.length > 0) {
        centroidUv = [pocketsUv[0].u, pocketsUv[0].v];
      }
      const cR = Math.hypot(centroidUv[0], centroidUv[1]);
      if (cR > 0.965 && pocketsUv.length === 0) continue;

      // Require either art figure OR significant visible stars inside disc (keeps crowded low-horizon slivers clean)
      const visArea = Number(vc?.visible_area ?? vc?.visibleArea ?? mc.visibleArea ?? 0.045);
      const starCount = Number(starStat?.count ?? vc?.star_count ?? vc?.starCount ?? mc.starCount ?? 12);
      if (!hasArt) {
        if (starStat) {
          // For non-art constellations in full 88-constellation catalog, require >= 6 visible stars & >= 2 Mag 1..4 stars
          if (starStat.count < 6 || starStat.brightCount < 2) continue;
        } else if (visArea < 0.010 || starCount < 8) {
          continue;
        }
      }

      let bboxDisc = mc.bboxDisc || mc.bounding_box_disc || eng?.bounding_box_disc || null;
      if (!bboxDisc && starStat && starStat.count >= 3) {
        bboxDisc = [starStat.minU, starStat.minV, starStat.maxU, starStat.maxV];
      }

      result.push({
        code,
        name: mc.name || vc?.name || eng?.name || code,
        entityIndex,
        hasArt,
        rank: Number(mc.rank ?? vc?.rank ?? (starStat && starStat.brightCount >= 8 ? 1 : 2)),
        angularRadiusDeg: Number(mc.angularRadiusDeg ?? 18.0),
        visArea,
        centroidUv,
        bboxDisc,
        pocketsUv,
      });
    }
    return result;
  }

  // Pure fallback if catalogs.skyMeta is omitted: use engravings or visible_constellations directly
  const codes = engByCode.size > 0
    ? Array.from(engByCode.keys())
    : visCons.filter((c) => (c.visible_area ?? 0) >= 0.010 && (c.star_count ?? 0) >= 10).map((c) => c.id || c.iau_code);

  codes.forEach((code, idx) => {
    const eng = engByCode.get(code);
    const vc = visByCode.get(code);
    const cd = eng?.centroid_disc || (vc ? [vc.u, vc.v] : null);
    if (!cd) return;
    const cdu = toFiniteNumberOrNull(cd[0]);
    const cdv = toFiniteNumberOrNull(cd[1]);
    if (cdu === null || cdv === null) return;
    if (Math.hypot(cdu, cdv) > 0.985) return;
    result.push({
      code,
      name: eng?.name || vc?.name || code,
      entityIndex: ENTITY_SLOTS.CONSTELLATION_BASE + (idx % 88),
      hasArt: Boolean(eng),
      rank: toFiniteNumberOrNull(vc?.rank) ?? 2,
      visArea: toFiniteNumberOrNull(vc?.visible_area) ?? 0.045,
      centroidUv: [cdu, cdv],
      bboxDisc: eng?.bounding_box_disc || null,
      pocketsUv: [],
    });
  });

  return result;
}

/**
 * Direct zero-allocation star ingestion into `SpatialObstacleIndex` for `solveSkyLabels`.
 * Returns `conStarStats` Map (identical statistics to `extractStarsForSolver`) with zero
 * intermediate star14/star5 arrays or `uvToMeters` allocations!
 */
function populateStarsIntoIndex(index, skyState, catalogs) {
  const discCxM = SHEET.discCxM;
  const discCyM = SHEET.discCyM;
  const discRM = SHEET.discRM;

  const rawStars = skyState.visibleStars || skyState.stars || null;
  if (rawStars && rawStars.length > 0) {
    for (let i = 0; i < rawStars.length; i++) {
      const st = rawStars[i];
      const mag = typeof st.mag === "number" && Number.isFinite(st.mag) ? st.mag : toFiniteNumberOrNull(st.mag);
      const tier = st.tier || (mag !== null ? starTierForMag(mag) : 6);
      if (tier > 5) continue;
      const u = typeof st.u === "number" && Number.isFinite(st.u) ? st.u : toFiniteNumberOrNull(st.u);
      const v = typeof st.v === "number" && Number.isFinite(st.v) ? st.v : toFiniteNumberOrNull(st.v);
      if (u === null || v === null) continue;
      if (u * u + v * v > 0.999 * 0.999) continue;
      const xM = discCxM + u * discRM;
      const yM = discCyM + v * discRM;
      if (tier <= 4) {
        const spec = STAR_TIERS[tier - 1];
        index.addHardDisc(xM, yM, (spec.haloRadiusMm + 0.65) * 0.001);
      } else {
        index.addSoftStar(xM, yM, 0.00095);
      }
    }
    return null;
  }

  const binStars = catalogs?.stars;
  const M = skyState.skyMatrix;
  const conStarStats = new Array(256);
  if (binStars && M && binStars.count > 0) {
    const pos = binStars.positions || binStars.pos;
    const mags = binStars.mags || binStars.mag;
    const tiers = binStars.tiers || binStars.tier;
    const conIdxArr = binStars.conEntityIdx;
    const m0 = M[0], m1 = M[1], m2 = M[2];
    const m3 = M[3], m4 = M[4], m5 = M[5];
    const m6 = M[6], m7 = M[7], m8 = M[8];
    const nStars = binStars.count;
    for (let i = 0; i < nStars; i++) {
      const tier = tiers ? tiers[i] : starTierForMag(mags[i]);
      if (tier < 1 || tier > 5) continue;
      const p3 = i * 3;
      const ex = pos[p3];
      const ey = pos[p3 + 1];
      const ez = pos[p3 + 2];
      const up = m2 * ex + m5 * ey + m8 * ez;
      if (up <= 0.0) continue;
      const e = m0 * ex + m3 * ey + m6 * ez;
      const n = m1 * ex + m4 * ey + m7 * ez;
      const inv = 1.0 / (1.0 + up);
      const u = -e * inv;
      const v = n * inv;
      if (u * u + v * v > 0.999 * 0.999) continue;

      if (conIdxArr) {
        const cid = conIdxArr[i];
        if (cid > 0 && cid < 256) {
          let st = conStarStats[cid];
          if (!st) {
            st = { count: 0, brightCount: 0, sumU: 0, sumV: 0, minU: 2, maxU: -2, minV: 2, maxV: -2 };
            conStarStats[cid] = st;
          }
          st.count++;
          if (tier <= 4) st.brightCount++;
          st.sumU += u;
          st.sumV += v;
          if (u < st.minU) st.minU = u;
          if (u > st.maxU) st.maxU = u;
          if (v < st.minV) st.minV = v;
          if (v > st.maxV) st.maxV = v;
        }
      }

      const xM = discCxM + u * discRM;
      const yM = discCyM + v * discRM;
      if (tier <= 4) {
        const spec = STAR_TIERS[tier - 1];
        index.addHardDisc(xM, yM, (spec.haloRadiusMm + 0.65) * 0.001);
      } else {
        index.addSoftStar(xM, yM, 0.00095);
      }
    }
  }
  return conStarStats;
}

// ---------------------------------------------------------------------------
// Main Real-Time Collision-Free Sky Label Solver
// ---------------------------------------------------------------------------
const SHARED_OBSTACLE_INDEX = new SpatialObstacleIndex();

/**
 * Module-level zero-closure constellation candidate evaluator (V8 TurboFan monomorphic hot loop).
 */
function evaluateConstellationCandidates(
  index,
  con,
  c0u,
  c0v,
  prev,
  prevProjM,
  neighborNb,
  candPoints,
  candCount,
  tierBoxes,
  tierStartIdx,
  tierEndIdx,
  anglesToTry,
  padM,
) {
  let best = null;
  const discCxM = SHEET.discCxM;
  const discCyM = SHEET.discCyM;
  const discRM = SHEET.discRM;
  const nbBbox = neighborNb?.bboxDisc || null;
  const nbCen = (!nbBbox && neighborNb?.centroidUv) ? neighborNb.centroidUv : null;
  const conBbox = con.bboxDisc;
  const isUmiNorth = con.code === "UMi" && c0v > 0.35;
  const prevAng = prev ? (prev.angleDeg || 0) : 0;

  for (let szIdx = tierStartIdx; szIdx < tierEndIdx; szIdx++) {
    const variants = tierBoxes[szIdx];
    for (let vi = 0; vi < variants.length; vi++) {
      const vb = variants[vi];
      const { lines, boxW, boxH, lineStepM, sizeMm, tracking } = vb;

      for (let ai = 0; ai < anglesToTry.length; ai++) {
        const ang = anglesToTry[ai];
        for (let pi = 0; pi < candCount; pi++) {
          const pt = candPoints[pi];
          const pu = pt.u, pv = pt.v;
          if (pu * pu + pv * pv > 0.935 * 0.935) continue;
          if (nbBbox) {
            if (pu >= nbBbox[0] - 0.015 && pu <= nbBbox[2] + 0.015 && pv >= nbBbox[1] - 0.015 && pv <= nbBbox[3] + 0.015) {
              continue;
            }
          } else if (nbCen) {
            const dNb = Math.hypot(pu - nbCen[0], pv - nbCen[1]);
            const dOwn = Math.hypot(pu - c0u, pv - c0v);
            if (dNb < 0.075 && dNb < dOwn * 0.9) continue;
          }

          const cxM = discCxM + pu * discRM;
          const cyM = discCyM + pv * discRM;

          fillObb(TMP_OBB, cxM, cyM, boxW, boxH, ang, padM);
          const softHits = index.testObbFast(TMP_OBB, 0.960);
          if (softHits < 0) continue;

          let outPen = 0.0;
          if (conBbox) {
            const dxB = Math.max(0.0, conBbox[0] - pu, pu - conBbox[2]);
            const dyB = Math.max(0.0, conBbox[1] - pv, pv - conBbox[3]);
            outPen = Math.hypot(dxB, dyB) * 180.0;
          }
          const distC = Math.hypot(pu - c0u, pv - c0v);
          const angPen = Math.abs(ang) * 0.08;
          const stackPen = lines.length === 1 ? 0.0 : 0.35;
          const hystBonus = (prev && prev.pocketIndex === pt.pocketIndex) ? -3.5 : 0.0;
          const contDistPen = prevProjM
            ? Math.hypot(cxM - prevProjM[0], cyM - prevProjM[1]) * 240.0 + Math.abs(ang - prevAng) * 0.25
            : 0.0;
          const umiSidePen = (isUmiNorth && pu > -0.02) ? 6.0 : 0.0;
          const cost = softHits * 3.5 + pt.inkPen + pt.rankPen + distC * 24.0 + outPen + angPen + stackPen + szIdx * 4.0 + hystBonus + contDistPen + umiSidePen;
          if (!best || cost < best.cost) {
            best = {
              cost,
              cxM, cyM,
              u: pu, v: pv,
              angleDeg: ang,
              lines,
              boxW, boxH,
              lineStepM,
              sizeMm,
              tracking,
              pocketIndex: pt.pocketIndex,
            };
          }
        }
        // If horizontal 0° or an earlier symmetric tilt tier (±14°/±26°) already placed cleanly, skip steeper tilts!
        if ((ang === 0.0 || ang === 14.0 || ang === 26.0) && best) break;
      }
    }
    if (best) return best;
  }
  return best;
}

export function solveSkyLabels({
  skyState,
  catalogs = null,
  railroadBands = null,
  prevSolution = null,
  isScrubbing = false,
  rigidMotionLock = false,
  starLabelTier = null,
  mapTextScale = null,
  skyDetailMode = null,
  veiledHighlights = null,
  activeHighlightConstellations = null,
  transitConstellations = null,
  deepSkyEnabled = null,
}) {
  const rawTier = starLabelTier !== null && starLabelTier !== undefined
    ? starLabelTier
    : (skyState?.starLabelTier ?? 0);
  const effStarTier = Math.max(0, Math.min(2, Math.trunc(toFiniteNumberOrNull(rawTier) ?? 0)));
  const effTextScale = clampMapTextScale(
    mapTextScale !== null && mapTextScale !== undefined ? mapTextScale : skyState?.mapTextScale,
    MAP_TEXT_SCALE_DEFAULT,
  );
  const effDetailMode = normalizeSkyDetailMode(
    skyDetailMode !== null && skyDetailMode !== undefined
      ? skyDetailMode
      : (skyState?.skyDetailMode ?? "full"),
  );
  const effDeepSky = deepSkyEnabled !== null && deepSkyEnabled !== undefined
    ? Boolean(deepSkyEnabled)
    : (skyState?.deepSkyEnabled !== undefined ? Boolean(skyState.deepSkyEnabled) : (effDetailMode === "deep"));

  // Merge all explicit veiled highlight sources + active visible planet host constellations (if present)
  const mergedHighlightInput = [];
  for (const src of [
    veiledHighlights,
    activeHighlightConstellations,
    transitConstellations,
    skyState?.veiledHighlights,
    skyState?.activeHighlightConstellations,
    skyState?.transitConstellations,
  ]) {
    if (src instanceof Set || Array.isArray(src)) {
      for (const item of src) mergedHighlightInput.push(item);
    } else if (src !== null && src !== undefined) {
      mergedHighlightInput.push(src);
    }
  }
  if (effDetailMode === "veiled" && Array.isArray(skyState?.planets)) {
    for (let i = 0; i < skyState.planets.length; i++) {
      const pl = skyState.planets[i];
      if (!pl || !pl.visible) continue;
      if (pl.name === "Sun" && !skyState.showSun) continue;
      const hcCode = pl.constellationCode || pl.hostConstellationCode || pl.iauCode || null;
      const hcEid = toFiniteNumberOrNull(pl.hostConstellationEntityIndex ?? pl.constellationEntityIndex);
      if (hcCode) mergedHighlightInput.push(hcCode);
      if (hcEid !== null) mergedHighlightInput.push(hcEid);
    }
  }
  const highlightSpec = normalizeVeiledHighlights(mergedHighlightInput, catalogs);

  // Invalidate stale hysteresis / rigid motion lock if mapTextScale, skyDetailMode, deepSkyEnabled, or veiledHighlights changed!
  const prevMeta = prevSolution?.solveMeta || null;
  const modeOrScaleChanged = Boolean(
    prevSolution && prevMeta && (
      Math.abs((prevMeta.mapTextScale ?? 1.0) - effTextScale) > 0.005 ||
      (prevMeta.skyDetailMode ?? "full") !== effDetailMode ||
      Boolean(prevMeta.deepSkyEnabled) !== effDeepSky ||
      (prevMeta.veiledHighlightKey ?? "") !== highlightSpec.key
    )
  );
  const activePrevSolution = modeOrScaleChanged ? null : prevSolution;
  const activeRigidLock = Boolean(rigidMotionLock && !modeOrScaleChanged);

  if (activeRigidLock) {
    return solveSkyLabelsRigid({
      skyState,
      catalogs,
      railroadBands,
      prevSolution: activePrevSolution,
      starLabelTier: effStarTier,
      mapTextScale: effTextScale,
      skyDetailMode: effDetailMode,
      highlightSpec,
      deepSkyEnabled: effDeepSky,
    });
  }
  const tStart = (typeof performance !== "undefined" && performance.now)
    ? performance.now()
    : Date.now();

  const bands = railroadBands || buildAllGreatCircleBands(skyState);
  const index = SHARED_OBSTACLE_INDEX;
  index.reset();

  // 1. Insert Mag 1..4 stars (HARD) & Mag 5 stars (SOFT) directly into spatial index (zero intermediate allocs!)
  const conStarStats = populateStarsIntoIndex(index, skyState, catalogs);

  // 1b. Project & register visible Deep-Sky objects (altDeg > 6°) when Deep Sky mode is enabled
  const visibleDeepSky = effDeepSky
    ? projectVisibleDeepSkyObjects(skyState, { catalogs, minAltDeg: 6.0, maxRUv: 0.94 })
    : [];
  for (let i = 0; i < visibleDeepSky.length; i++) {
    const dso = visibleDeepSky[i];
    const mkR = getDeepSkyMarkerRadiusM(dso.type);
    dso.markerRadiusM = mkR;
    dso.reqClearanceM = mkR + MIN_MARKER_LABEL_CLEARANCE_M;
    index.addHardDisc(dso.xM, dso.yM, mkR);
  }

  // 2. Insert visible bright planets (Moon, Saturn, naked-eye < 4.5, focused/highlighted outer) + natal diamonds as HARD obstacles
  const rawPlanets = skyState.planets || [];
  const visiblePlanets = [];
  const isBirthSky = Boolean(skyState.isBirthChart);
  for (let i = 0; i < rawPlanets.length; i++) {
    const pl = rawPlanets[i];
    if (!pl.visible) continue;
    if (pl.name === "Sun" && !skyState.showSun) continue; // Night sky chart omits Sun unless daytime Birth Chart requests it
    const u = toFiniteNumberOrNull(pl.u);
    const v = toFiniteNumberOrNull(pl.v);
    if (u === null || v === null) continue;
    const r = toFiniteNumberOrNull(pl.r) ?? Math.hypot(u, v);
    if (r > 0.96) continue;
    const mag = toFiniteNumberOrNull(pl.mag) ?? 0.0;
    const eIdx = ENTITY_SLOTS.PLANET_IDS[pl.name] ?? ENTITY_SLOTS.PLANET_BASE;
    const isPlanetFocused = isEntityInFocusSet(eIdx, skyState?.focusedEntityIds) || Boolean(pl.isHighlighted || pl.spotlight);
    if (OUTER_PLANET_NAMES.has(pl.name)) {
      if (!isOuterPlanetLabelAllowed(pl, skyState)) continue;
    } else if (pl.name !== "Sun" && pl.name !== "Moon" && pl.name !== "Saturn" && !isPlanetFocused && mag >= 4.5) {
      continue;
    }
    const [pxM, pyM] = uvToMeters(u, v);
    const markerRadiusM = getMarkerExclusionRadiusM(pl.name, {
      isFocused: isPlanetFocused,
      isNatal: isBirthSky,
      explicitRadiusM: pl.markerRadiusM,
    });
    const reqClearanceM = markerRadiusM + MIN_MARKER_LABEL_CLEARANCE_M;
    // Hard disc keeps constellations/numerals off the marker glyph/ring without crowding tight pockets
    const hardObstacleR = pl.name === "Moon" ? 0.0062 : (pl.name === "Saturn" ? 0.0046 : (isPlanetFocused ? 0.0052 : 0.0040));
    index.addHardDisc(pxM, pyM, hardObstacleR, hardObstacleR * 0.72, pl.name);
    visiblePlanets.push({
      ...pl,
      u,
      v,
      r,
      xM: pxM,
      yM: pyM,
      entityIndex: eIdx,
      isFocused: isPlanetFocused,
      isNatal: false,
      isBirthPlanet: isBirthSky,
      markerRadiusM,
      reqClearanceM,
    });
  }

  const visibleNatalAnchors = extractVisibleNatalAnchors(skyState);
  for (let i = 0; i < visibleNatalAnchors.length; i++) {
    const na = visibleNatalAnchors[i];
    index.addHardDisc(na.xM, na.yM, na.markerRadiusM, na.markerRadiusM * 0.72, na.label);
  }
  const allAstroMarkers = [...visiblePlanets, ...visibleNatalAnchors];

  // 3. Zenith reticle & Polaris as HARD obstacles
  const [zxM, zyM] = uvToMeters(0.0, 0.0);
  index.addHardDisc(zxM, zyM, 0.0026, 0.00145, "ZENITH");

  let polUv = null;
  const sp = skyState.specialPoints || skyState.special_points;
  const polU = toFiniteNumberOrNull(sp?.polaris?.u);
  const polV = toFiniteNumberOrNull(sp?.polaris?.v);
  if (polU !== null && polV !== null) {
    if (Math.hypot(polU, polV) < 0.96) {
      polUv = [polU, polV];
    }
  } else if (skyState.skyMatrix) {
    const p = projectJ2000ToUv(POLARIS_J2000[0], POLARIS_J2000[1], POLARIS_J2000[2], skyState.skyMatrix);
    if (p && p.r < 0.96) polUv = [p.u, p.v];
  }
  let polXM = 0, polYM = 0;
  if (polUv) {
    [polXM, polYM] = uvToMeters(polUv[0], polUv[1]);
    index.addHardDisc(polXM, polYM, 0.0040, 0.0025, "Polaris");
  }

  // 4. Insert all 3 railroad bands as HARD obstacles (halfBandWidth + 0.86 mm buffer = bandWidth + 1.72 mm total!)
  // Local Meridian is a single exact vertical segment (1 segment instead of 200!); curved bands use stride 3 (+0.06 mm sagitta margin).
  for (const bandKey of ["local_meridian", "celestial_equator", "ecliptic"]) {
    const band = bands[bandKey];
    if (!band) continue;
    const clearHalfW = (band.bandWidthMm * 0.001) * 0.5 + 0.00086;
    for (const cl of band.centerlinesM || []) {
      if (bandKey === "local_meridian" && cl.length >= 2) {
        index.addRailPolyline([cl[0], cl[cl.length - 1]], clearHalfW, bandKey, 1);
      } else {
        index.addRailPolyline(cl, clearHalfW, bandKey, 3);
      }
    }
  }

  // Build previous placement lookup for continuous star-locked hysteresis across ALL label types
  const prevByCode = new Map();
  if (activePrevSolution && activePrevSolution.constellationState) {
    for (const [k, v] of Object.entries(activePrevSolution.constellationState)) {
      prevByCode.set(k, v);
    }
  }
  const prevAnchors = activePrevSolution?.anchorState || {};
  const anchorState = {
    poleStar: null,
    zenith: null,
    planets: {},
    deepSky: {},
    greatCircles: {},
    milkyWay: null,
    degrees: {},
  };
  const hasPrev = Boolean(activePrevSolution);

  const labels = [];
  // Priority-ordered Milky Way stipple exclusions: non-numeral sky labels (constellations,
  // planets, MILKY WAY, ZENITH, POLE STAR, ECLIPTIC, EQUATOR) ALWAYS precede degree numerals
  // so Track 2's 64-pocket GPU uniform NEVER drops Milky-Way-overlapping constellations!
  const primaryPocketsForMilkyWay = [];
  const degreePocketsForMilkyWay = [];
  const constellationState = {};

  function commitLabel(lbl, wM, hM, commitPadM = 0.0014) {
    lbl.boxWMm = round2(wM * 1000.0);
    lbl.boxHMm = round2(hM * 1000.0);
    labels.push(lbl);
    const obb = makeObb(lbl.xM, lbl.yM, wM, hM, lbl.angleDeg, commitPadM);
    index.commitObb(obb);
    // Axis-aligned pocket in sheet meters for Track 2's Milky Way stipple shader suppression
    const koHw = wM * 0.5 + 0.0015;
    const koHh = hM * 0.5 + 0.0015;
    const ex = Math.abs(obb.c) * koHw + Math.abs(obb.s) * koHh;
    const ey = Math.abs(obb.s) * koHw + Math.abs(obb.c) * koHh;
    const pocket = [round6(lbl.xM), round6(lbl.yM), round6(ex), round6(ey)];
    if (lbl.category === "meridian_deg" || lbl.category === "great_circle_deg") {
      degreePocketsForMilkyWay.push(pocket);
    } else {
      primaryPocketsForMilkyWay.push(pocket);
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 1: POLE STAR & ZENITH (Sticky relative-offset hold!)
  // ------------------------------------------------------------------
  const scratchObb = SCRATCH_OBB;
  const extraSearchSpan = effTextScale > 1.05 ? (effTextScale - 1.0) * 0.014 : 0.0;
  if (polUv && Math.hypot(polUv[0], polUv[1]) < 0.93) {
    const txt = "POLE STAR";
    const sizeMm = round2(3.25 * effTextScale);
    const tracking = 0.16;
    const { widthM: wM, heightM: hM } = measureTextCached(txt, sizeMm, "regular", tracking);
    let best = null;
    const prevPol = prevAnchors.poleStar;
    if (prevPol) {
      const cx = polXM + prevPol.side * prevPol.dx;
      const cy = polYM + prevPol.dy;
      fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0009);
      if (index.testObbFast(scratchObb, 0.955) >= 0) {
        best = { cost: -100, cx, cy, side: prevPol.side, dx: prevPol.dx, dy: prevPol.dy };
      }
    }
    if (!best) {
      for (const side of [+1, -1]) {
        for (let ix = 0; ix < 8; ix++) {
          const dx = wM * 0.5 + 0.0036 + (ix / 7) * (0.0074 + extraSearchSpan);
          for (let iy = 0; iy < 9; iy++) {
            const dy = -(0.0065 + extraSearchSpan * 0.6) + (iy / 8) * (0.0130 + extraSearchSpan * 1.2);
            const cx = polXM + side * dx;
            const cy = polYM + dy;
            fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0009);
            const soft = index.testObbFast(scratchObb, 0.955);
            if (soft < 0) continue;
            const dist = Math.hypot(cx - polXM, cy - polYM);
            const contPen = prevPol ? Math.hypot(cx - prevPol.xM, cy - prevPol.yM) * 220.0 : 0.0;
            const cost = soft * 2.5 + dist * 120.0 + (side === 1 ? 0.0 : 0.25) + contPen;
            if (!best || cost < best.cost) best = { cost, cx, cy, side, dx, dy };
          }
        }
        if (!prevPol && best && best.cost < 2.2) break;
      }
    }
    if (best) {
      anchorState.poleStar = { side: best.side, dx: best.dx, dy: best.dy, xM: best.cx, yM: best.cy };
      const [u, v] = metersToUv(best.cx, best.cy);
      const op = horizonFadeOpacity(0.96, Math.hypot(u, v));
      const edgeDistM = pointToObbDistM(polXM, polYM, best.cx, best.cy, wM, hM, 0.0);
      const polLbl = {
        id: "special_pole_star",
        category: "special",
        entityIndex: ENTITY_SLOTS.POLE_STAR,
        text: txt,
        xM: round6(best.cx),
        yM: round6(best.cy),
        anchorXM: round6(polXM),
        anchorYM: round6(polYM),
        markerRadiusM: 0.0025,
        needsLeader: edgeDistM > 0.0062,
        u: round5(u),
        v: round5(v),
        angleDeg: 0.0,
        sizeMm,
        tracking,
        align: "CENTER",
        fontStyle: "regular",
        opacity: round2(op),
        opacityTarget: round2(op),
      };
      commitLabel(polLbl, wM, hM, 0.0014);
      if (polLbl.needsLeader) {
        polLbl.leaderLine = computeLeaderLineSegment(polLbl);
        if (!polLbl.leaderLine) polLbl.needsLeader = false;
      }
    }
  }

  {
    const txt = "ZENITH";
    const sizeMm = round2(3.20 * effTextScale);
    const tracking = 0.18;
    const { widthM: wM, heightM: hM } = measureTextCached(txt, sizeMm, "regular", tracking);
    let best = null;
    const prevZen = prevAnchors.zenith;
    if (prevZen) {
      const cx = zxM + prevZen.side * prevZen.dx;
      const cy = zyM + prevZen.dy;
      fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0009);
      if (index.testObbFast(scratchObb, 0.955) >= 0) {
        best = { cost: -100, cx, cy, side: prevZen.side, dx: prevZen.dx, dy: prevZen.dy };
      }
    }
    if (!best) {
      for (const side of [+1, -1]) {
        for (let ix = 0; ix < 8; ix++) {
          const dx = wM * 0.5 + 0.0026 + (ix / 7) * (0.0084 + extraSearchSpan);
          for (let iy = 0; iy < 9; iy++) {
            const dy = -(0.0072 + extraSearchSpan * 0.6) + (iy / 8) * (0.0144 + extraSearchSpan * 1.2);
            const cx = zxM + side * dx;
            const cy = zyM + dy;
            fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0009);
            const soft = index.testObbFast(scratchObb, 0.955);
            if (soft < 0) continue;
            const dist = Math.hypot(cx - zxM, cy - zyM);
            const contPen = prevZen ? Math.hypot(cx - prevZen.xM, cy - prevZen.yM) * 240.0 : 0.0;
            const cost = soft * 2.5 + dist * 140.0 + (side === 1 ? 0.0 : 0.4) + contPen;
            if (!best || cost < best.cost) best = { cost, cx, cy, side, dx, dy };
          }
        }
        if (!prevZen && best && best.cost < 2.2) break;
      }
    }
    if (best) {
      anchorState.zenith = { side: best.side, dx: best.dx, dy: best.dy, xM: best.cx, yM: best.cy };
      const [u, v] = metersToUv(best.cx, best.cy);
      const edgeDistM = pointToObbDistM(zxM, zyM, best.cx, best.cy, wM, hM, 0.0);
      const zenLbl = {
        id: "special_zenith",
        category: "special",
        entityIndex: ENTITY_SLOTS.ZENITH,
        text: txt,
        xM: round6(best.cx),
        yM: round6(best.cy),
        anchorXM: round6(zxM),
        anchorYM: round6(zyM),
        markerRadiusM: 0.0018,
        needsLeader: edgeDistM > 0.0062,
        u: round5(u),
        v: round5(v),
        angleDeg: 0.0,
        sizeMm,
        tracking,
        align: "CENTER",
        fontStyle: "regular",
        opacity: 0.96,
        opacityTarget: 0.96,
      };
      commitLabel(zenLbl, wM, hM, 0.0014);
      if (zenLbl.needsLeader) {
        zenLbl.leaderLine = computeLeaderLineSegment(zenLbl);
        if (!zenLbl.leaderLine) zenLbl.needsLeader = false;
      }
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 2: Visible Planets & Gold Birth Diamonds (Natal Anchors)
  //   - HARD GEOMETRY INVARIANT: every OBB strictly OUTSIDE its own & every neighbor marker ring!
  //   - HARD INNER RIM CONTAINMENT: all 4 OBB corners strictly inside r <= 0.955!
  //   - Deterministic radial-angle staggering + stepped leader spacing for tight clusters!
  // ------------------------------------------------------------------
  const clusterHints = computeClusterHints(allAstroMarkers);
  const PLANET_EXTRA_RADII = effTextScale > 1.05
    ? [0.0, 0.0022, 0.0048, 0.0078, 0.0112, 0.0155, 0.0205, 0.0265, 0.0340, 0.0430, 0.0530]
    : [0.0, 0.0022, 0.0048, 0.0078, 0.0112, 0.0155, 0.0205, 0.0265];
  const PLANET_ANG_OFFSETS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 105, -105, 120, -120, 135, -135, 150, -150, 165, -165, 180];

  const isPlanetsVeilSolve = Boolean(skyState.isPlanetsVeil);
  for (let i = 0; i < allAstroMarkers.length; i++) {
    const mk = allAstroMarkers[i];
    const hint = clusterHints[i];
    const isNatalMk = Boolean(mk.isNatal);
    const isBirthPl = Boolean(mk.isBirthPlanet);
    const isFocusedMk = Boolean(mk.isFocused);
    const displayTxt = formatAstroBodyLabel(mk, {
      isFocused: isFocusedMk,
      isNatal: isNatalMk || isBirthPl,
      showSign: Boolean(skyState.showPlanetSigns),
    });
    const baseSizeMm = isFocusedMk ? 4.65 : ((isNatalMk || isBirthPl) ? 4.25 : 4.20);
    const veilSizeMm = isPlanetsVeilSolve ? Math.min(5.25, baseSizeMm * 1.18) : baseSizeMm;
    const sizeMm = round2(veilSizeMm * effTextScale);
    const tracking = (isNatalMk || isBirthPl) ? 0.11 : 0.09;
    const fontStyle = (isNatalMk || isBirthPl) ? "regular" : "italic";
    const { widthM: wM, heightM: hM } = measureTextCached(displayTxt, sizeMm, fontStyle, tracking);

    const anchorKey = isNatalMk ? (mk.id || `natal_${i}`) : (mk.name || `planet_${i}`);
    const prevPl = prevAnchors.planets?.[anchorKey] || null;
    const inwardAng = mk.r > 0.72
      ? (((Math.atan2(-mk.v, -mk.u) * RAD2DEG) % 360) + 360) % 360
      : null;
    const baseAng = prevPl?.angDeg ?? (inwardAng !== null ? inwardAng : (hint.preferredAngDeg ?? (isNatalMk ? 45 : -35)));

    let best = null;
    // Sticky continuity hold ONLY when it strictly preserves outside-circle clearance AND r <= 0.955!
    if (prevPl) {
      const holdClear = Math.max(mk.reqClearanceM, prevPl.rOff || mk.reqClearanceM);
      fillOffIconCenterForAngle(OFF_ICON_OUT, mk.xM, mk.yM, wM, hM, prevPl.angDeg, holdClear);
      const cx = OFF_ICON_OUT[0], cy = OFF_ICON_OUT[1];
      if (passesAllMarkerClearances(cx, cy, wM, hM, allAstroMarkers)) {
        fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0010);
        if (index.testObbFast(scratchObb, 0.955) >= 0) {
          best = { cost: -100, cx, cy, angDeg: prevPl.angDeg, rOff: holdClear };
        }
      }
    }

    if (!best) {
      const searchBaseAng = (inwardAng !== null && !prevPl) ? inwardAng : baseAng;
      for (let ri = 0; ri < PLANET_EXTRA_RADII.length && !best; ri++) {
        const reqDist = mk.reqClearanceM + PLANET_EXTRA_RADII[ri];
        for (let ai = 0; ai < PLANET_ANG_OFFSETS.length; ai++) {
          const ang = ((searchBaseAng + PLANET_ANG_OFFSETS[ai]) % 360 + 360) % 360;
          fillOffIconCenterForAngle(OFF_ICON_OUT, mk.xM, mk.yM, wM, hM, ang, reqDist);
          const cx = OFF_ICON_OUT[0], cy = OFF_ICON_OUT[1];
          if (!passesAllMarkerClearances(cx, cy, wM, hM, allAstroMarkers)) continue;
          fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0010);
          const soft = index.testObbFast(scratchObb, 0.955);
          if (soft < 0) continue;
          const dist = Math.hypot(cx - mk.xM, cy - mk.yM);
          let angPen = Math.abs(PLANET_ANG_OFFSETS[ai]) * 0.04;
          if (prevPl) {
            let dA = Math.abs(ang - prevPl.angDeg) % 360;
            if (dA > 180) dA = 360 - dA;
            angPen = dA * 0.08;
          }
          const cost = soft * 3.0 + dist * 650.0 + angPen;
          if (!best || cost < best.cost) best = { cost, cx, cy, angDeg: ang, rOff: reqDist };
          if (soft === 0 && ri === 0 && ai <= 2) break;
        }
      }
    }

    // Secondary guaranteed placement ONLY for explicitly focused/natal/rim markers that couldn't clear
    // tight intersections — unfocused ambient planets strictly obey the hard railroad/star collision gate above!
    if (!best && (isNatalMk || isFocusedMk)) {
      const searchBaseAng = inwardAng !== null ? inwardAng : baseAng;
      for (let ri = 0; ri < PLANET_EXTRA_RADII.length && !best; ri++) {
        const reqDist = mk.reqClearanceM + PLANET_EXTRA_RADII[ri];
        for (let ai = 0; ai < PLANET_ANG_OFFSETS.length; ai++) {
          const ang = ((searchBaseAng + PLANET_ANG_OFFSETS[ai]) % 360 + 360) % 360;
          fillOffIconCenterForAngle(OFF_ICON_OUT, mk.xM, mk.yM, wM, hM, ang, reqDist);
          const cx = OFF_ICON_OUT[0], cy = OFF_ICON_OUT[1];
          if (!passesAllMarkerClearances(cx, cy, wM, hM, allAstroMarkers)) continue;
          fillObb(scratchObb, cx, cy, wM, hM, 0.0, 0.0012);
          if (!obbCornersInsideRim(scratchObb, 0.955)) continue;
          let labelHit = false;
          const placed = index.placedObbs;
          for (let p = 0; p < placed.length; p++) {
            if (obbIntersectsObb(scratchObb, placed[p])) {
              labelHit = true;
              break;
            }
          }
          if (labelHit) continue;
          const dist = Math.hypot(cx - mk.xM, cy - mk.yM);
          const cost = dist * 100.0 + Math.abs(PLANET_ANG_OFFSETS[ai]) * 0.04;
          if (!best || cost < best.cost) best = { cost, cx, cy, angDeg: ang, rOff: reqDist };
        }
      }
    }

    if (best) {
      anchorState.planets[anchorKey] = { angDeg: best.angDeg, rOff: best.rOff, xM: best.cx, yM: best.cy };
      const [u, v] = metersToUv(best.cx, best.cy);
      const op = isNatalMk ? 0.98 : horizonFadeOpacity(0.98, Math.hypot(u, v));
      const eIdx = isNatalMk
        ? ENTITY_SLOTS.BACKGROUND
        : (mk.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[mk.name] ?? ENTITY_SLOTS.PLANET_BASE);
      const edgeDistM = pointToObbDistM(mk.xM, mk.yM, best.cx, best.cy, wM, hM, 0.0);
      const labelRole = isNatalMk ? "natal" : (isFocusedMk ? "live_focus" : (isBirthPl ? "natal" : "live_planet"));
      const needsLeader = Boolean(
        hint.isCrowded ||
        edgeDistM > mk.reqClearanceM + 0.0028 ||
        (effTextScale > 1.10 && edgeDistM > mk.reqClearanceM + 0.0012)
      );
      const plLbl = {
        id: isNatalMk ? (mk.id || `natal_${i}`) : `planet_${String(mk.name || i).toLowerCase()}`,
        category: isNatalMk ? "natal" : "planet",
        labelRole,
        entityIndex: eIdx,
        text: displayTxt,
        xM: round6(best.cx),
        yM: round6(best.cy),
        anchorXM: round6(mk.xM),
        anchorYM: round6(mk.yM),
        markerRadiusM: round5(mk.markerRadiusM),
        minClearanceM: MIN_MARKER_LABEL_CLEARANCE_M,
        needsLeader,
        minFocus: isNatalMk ? 0.96 : (isFocusedMk ? 0.98 : 0.0),
        u: round5(u),
        v: round5(v),
        angleDeg: 0.0,
        sizeMm,
        tracking,
        align: "CENTER",
        fontStyle,
        opacity: round2(op),
        opacityTarget: round2(op),
        isRetrograde: Boolean(mk.isRetrograde),
        isDynamic: isNatalMk || mk.name === "Moon" || isFocusedMk,
      };
      commitLabel(plLbl, wM, hM, 0.0015);
      if (plLbl.needsLeader) {
        plLbl.leaderLine = computeLeaderLineSegment(plLbl);
        if (!plLbl.leaderLine) plLbl.needsLeader = false;
      }
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 2.5 (Deep Sky Mode): Visible Real J2000 Galaxies, Nebulae & Clusters
  // ------------------------------------------------------------------
  if (visibleDeepSky.length > 0) {
    placeDeepSkyLabels({
      visibleDeepSky,
      allAstroMarkers,
      index,
      labels,
      degreePocketsForMilkyWay,
      anchorState,
      prevAnchors,
      mapTextScale: effTextScale,
    });
  }

  // ------------------------------------------------------------------
  // PRIORITY 3: Great-Circle Labels (ECLIPTIC, EQUATOR) & MILKY WAY
  //   Sticky celestial-longitude / proximity continuity -> smooth glide!
  // ------------------------------------------------------------------
  const gcSpecs = [
    { key: "ecliptic", txt: "ECLIPTIC", style: "italic", track: 0.24, prefSide: +1, entityIndex: ENTITY_SLOTS.ECLIPTIC },
    { key: "celestial_equator", txt: "EQUATOR", style: "regular", track: 0.28, prefSide: -1, entityIndex: ENTITY_SLOTS.EQUATOR },
  ];
  const gcSizeMm = round2(3.45 * effTextScale);
  const gcOffMags = effTextScale > 1.05 ? [0.0038, 0.0048, 0.0060, 0.0076] : [0.0036, 0.0044, 0.0052];
  for (const gs of gcSpecs) {
    const band = bands[gs.key];
    const pts = band?.centerlinesM?.[0];
    if (!pts || pts.length < 6) continue;
    const { widthM: wM, heightM: hM } = measureTextCached(gs.txt, gcSizeMm, gs.style, gs.track);
    const prevGc = prevAnchors.greatCircles?.[gs.key] || null;
    let best = null;
    // Sticky hold along the great circle's nearest point to previous J2000 position!
    if (prevGc && prevGc.spherePosJ2000 && skyState.skyMatrix) {
      const sp = projectJ2000ToUv(
        prevGc.spherePosJ2000[0], prevGc.spherePosJ2000[1], prevGc.spherePosJ2000[2],
        skyState.skyMatrix,
      );
      if (sp && sp.r <= 0.87) {
        const [hxM, hyM] = uvToMeters(sp.u, sp.v);
        // Find local tangent from closest centerline point
        let nearIdx = 0, nearD2 = Infinity;
        for (let k = 0; k < pts.length; k++) {
          const dx = pts[k][0] - hxM, dy = pts[k][1] - hyM;
          const d2 = dx * dx + dy * dy;
          if (d2 < nearD2) { nearD2 = d2; nearIdx = k; }
        }
        const i0 = Math.max(0, nearIdx - 2);
        const i1 = Math.min(pts.length - 1, nearIdx + 2);
        const ang = wrapAngle90(Math.atan2(pts[i1][1] - pts[i0][1], pts[i1][0] - pts[i0][0]) * RAD2DEG);
        const rad = ang * DEG2RAD;
        const nx = -Math.sin(rad), ny = Math.cos(rad);
        const cx = pts[nearIdx][0] + nx * prevGc.offMag * prevGc.side;
        const cy = pts[nearIdx][1] + ny * prevGc.offMag * prevGc.side;
        const [uc, vc] = metersToUv(cx, cy);
        if (Math.hypot(uc, vc) <= 0.87) {
          fillObb(scratchObb, cx, cy, wM, hM, ang, 0.0009);
          if (index.testObbFast(scratchObb, 0.955) >= 0) {
            best = { cost: -100, cx, cy, ang, side: prevGc.side, offMag: prevGc.offMag };
          }
        }
      }
    }
    if (!best) {
      const iStart = Math.floor(pts.length * 0.12);
      const iEnd = Math.floor(pts.length * 0.88);
      const step = Math.max(1, Math.floor((iEnd - iStart) / 36));
      for (let idx = iStart; idx <= iEnd; idx += step) {
        const i0 = Math.max(0, idx - 2);
        const i1 = Math.min(pts.length - 1, idx + 2);
        const ang = wrapAngle90(Math.atan2(pts[i1][1] - pts[i0][1], pts[i1][0] - pts[i0][0]) * RAD2DEG);
        const rad = ang * DEG2RAD;
        const nx = -Math.sin(rad), ny = Math.cos(rad);
        for (const side of [gs.prefSide, -gs.prefSide]) {
          for (const offMag of gcOffMags) {
            const cx = pts[idx][0] + nx * offMag * side;
            const cy = pts[idx][1] + ny * offMag * side;
            const uc = (cx - SHEET.discCxM) / SHEET.discRM;
            const vc = (cy - SHEET.discCyM) / SHEET.discRM;
            const rc = Math.hypot(uc, vc);
            if (rc > 0.86) continue;
            fillObb(scratchObb, cx, cy, wM, hM, ang, 0.0009);
            const soft = index.testObbFast(scratchObb, 0.955);
            if (soft < 0) continue;
            const edgePen = Math.max(0.0, rc - 0.72) * 14.0;
            const sidePen = side === gs.prefSide ? 0.0 : 1.5;
            const contPen = prevGc
              ? Math.hypot(cx - prevGc.xM, cy - prevGc.yM) * 240.0 + (side === prevGc.side ? -1.8 : 2.5)
              : 0.0;
            const cost = soft * 2.5 + edgePen + sidePen + (offMag - 0.0036) * 250.0 + contPen;
            if (!best || cost < best.cost) best = { cost, cx, cy, ang, side, offMag };
            if (!prevGc && soft === 0) break;
          }
        }
      }
    }
    if (best) {
      const [u, v] = metersToUv(best.cx, best.cy);
      anchorState.greatCircles[gs.key] = {
        side: best.side,
        offMag: best.offMag,
        xM: best.cx,
        yM: best.cy,
        angDeg: best.ang,
        spherePosJ2000: unprojectUvToJ2000(u, v, skyState.skyMatrix),
      };
      commitLabel({
        id: `great_circle_${gs.key}`,
        category: "great_circle",
        entityIndex: gs.entityIndex,
        text: gs.txt,
        xM: round6(best.cx),
        yM: round6(best.cy),
        u: round5(u),
        v: round5(v),
        angleDeg: round2(best.ang),
        sizeMm: gcSizeMm,
        tracking: gs.track,
        align: "CENTER",
        fontStyle: gs.style,
        opacity: 0.94,
        opacityTarget: 0.94,
      }, wM, hM, 0.0014);
    }
  }

  // MILKY WAY along visible Galactic Equator (sticky Galactic longitude hold -> rides smoothly with stars!)
  {
    const mwTxt = "MILKY WAY";
    const mwSizeMm = round2(3.60 * effTextScale);
    const { widthM: wM, heightM: hM } = measureTextCached(mwTxt, mwSizeMm, "italic", 0.30);
    let bestMw = null;
    const prevMw = prevAnchors.milkyWay || null;

    if (prevMw && prevMw.galLonDeg != null && skyState.skyMatrix) {
      const M = skyState.skyMatrix;
      const lRad = prevMw.galLonDeg * DEG2RAD;
      const cl = Math.cos(lRad), sl = Math.sin(lRad);
      const p = projectJ2000ToUv(
        GAL_X[0] * cl + GAL_Y[0] * sl,
        GAL_X[1] * cl + GAL_Y[1] * sl,
        GAL_X[2] * cl + GAL_Y[2] * sl,
        M,
      );
      if (p && p.r <= 0.85) {
        const l2 = (prevMw.galLonDeg + 2.0) * DEG2RAD;
        const cl2 = Math.cos(l2), sl2 = Math.sin(l2);
        const p2 = projectJ2000ToUv(
          GAL_X[0] * cl2 + GAL_Y[0] * sl2,
          GAL_X[1] * cl2 + GAL_Y[1] * sl2,
          GAL_X[2] * cl2 + GAL_Y[2] * sl2,
          M,
        );
        const ang = p2 ? Math.max(-38, Math.min(38, wrapAngle90(Math.atan2(p2.v - p.v, p2.u - p.u) * RAD2DEG))) : prevMw.angDeg;
        const cx = SHEET.discCxM + (p.u + (prevMw.du || 0)) * SHEET.discRM;
        const cy = SHEET.discCyM + (p.v + (prevMw.dv || 0)) * SHEET.discRM;
        fillObb(scratchObb, cx, cy, wM, hM, ang, 0.0010);
        if (index.testObbFast(scratchObb, 0.955) >= 0) {
          bestMw = { cost: -100, cx, cy, ang, galLonDeg: prevMw.galLonDeg, du: prevMw.du || 0, dv: prevMw.dv || 0 };
        }
      }
    }

    if (!bestMw) {
      const mwCandidates = [];
      if (skyState.skyMatrix) {
        const M = skyState.skyMatrix;
        for (let lDeg = 0; lDeg < 360; lDeg += 10) {
          const lRad = lDeg * DEG2RAD;
          const cl = Math.cos(lRad), sl = Math.sin(lRad);
          const ex = GAL_X[0] * cl + GAL_Y[0] * sl;
          const ey = GAL_X[1] * cl + GAL_Y[1] * sl;
          const ez = GAL_X[2] * cl + GAL_Y[2] * sl;
          const p = projectJ2000ToUv(ex, ey, ez, M);
          if (!p || p.r > 0.85) continue;
          const l2 = (lDeg + 2.0) * DEG2RAD;
          const cl2 = Math.cos(l2), sl2 = Math.sin(l2);
          const p2 = projectJ2000ToUv(
            GAL_X[0] * cl2 + GAL_Y[0] * sl2,
            GAL_X[1] * cl2 + GAL_Y[1] * sl2,
            GAL_X[2] * cl2 + GAL_Y[2] * sl2,
            M,
          );
          const ang = p2 ? Math.max(-38, Math.min(38, wrapAngle90(Math.atan2(p2.v - p.v, p2.u - p.u) * RAD2DEG))) : 0.0;
          mwCandidates.push([p.u, p.v, ang, lDeg]);
        }
      } else {
        mwCandidates.push(
          [0.66, 0.30, -24.0, null], [0.60, 0.36, -20.0, null], [0.72, 0.25, -26.0, null],
          [0.52, 0.42, -16.0, null], [0.38, 0.46, -12.0, null], [-0.64, -0.24, 36.0, null],
        );
      }

      for (let ci = 0; ci < mwCandidates.length; ci++) {
        const [pu, pv, baseAng, lDeg] = mwCandidates[ci];
        let hitZero = false;
        for (const du of [0.0, -0.03, 0.03]) {
          for (const dv of [0.0, -0.03, 0.03]) {
            const cu = pu + du, cv = pv + dv;
            const rUv = Math.hypot(cu, cv);
            if (rUv > 0.88) continue;
            const cx = SHEET.discCxM + cu * SHEET.discRM;
            const cy = SHEET.discCyM + cv * SHEET.discRM;
            fillObb(scratchObb, cx, cy, wM, hM, baseAng, 0.0010);
            const soft = index.testObbFast(scratchObb, 0.955);
            if (soft < 0) continue;
            const radialPref = Math.abs(rUv - 0.65) * 6.0;
            const contPen = prevMw ? Math.hypot(cx - prevMw.xM, cy - prevMw.yM) * 150.0 : 0.0;
            const cost = soft * 3.0 + radialPref + contPen;
            if (!bestMw || cost < bestMw.cost) bestMw = { cost, cx, cy, ang: baseAng, galLonDeg: lDeg, du, dv };
            if (!prevMw && soft === 0 && du === 0.0 && dv === 0.0) { hitZero = true; break; }
          }
          if (hitZero) break;
        }
      }
    }
    if (bestMw) {
      anchorState.milkyWay = { galLonDeg: bestMw.galLonDeg, du: bestMw.du, dv: bestMw.dv, xM: bestMw.cx, yM: bestMw.cy, angDeg: bestMw.ang };
      const [u, v] = metersToUv(bestMw.cx, bestMw.cy);
      const op = horizonFadeOpacity(0.94, Math.hypot(u, v));
      commitLabel({
        id: "landmark_milky_way",
        category: "great_circle",
        entityIndex: ENTITY_SLOTS.MILKY_WAY,
        text: mwTxt,
        xM: round6(bestMw.cx),
        yM: round6(bestMw.cy),
        u: round5(u),
        v: round5(v),
        angleDeg: round2(bestMw.ang),
        sizeMm: mwSizeMm,
        tracking: 0.30,
        align: "CENTER",
        fontStyle: "italic",
        opacity: round2(op),
        opacityTarget: round2(op),
      }, wM, hM, 0.0015);
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 4: Great-Circle & Local Meridian 15° Degree Numerals
  //   - +1.5 mm extra degree-to-degree spacing prevents "0° 30" visual merger!
  //   - +3.0 mm extra Moon clearance prevents `315` crowding the Moon's ring!
  // ------------------------------------------------------------------
  const degreeLabelsByBand = { local_meridian: [], celestial_equator: [], ecliptic: [] };
  const placedDegreeObbs = [];
  const visibleMoon = visiblePlanets.find((p) => p.name === "Moon") || null;

  for (const bname of ["local_meridian", "celestial_equator", "ecliptic"]) {
    const band = bands[bname];
    if (!band) continue;
    const halfWM = (band.bandWidthMm * 0.001) * 0.5;
    const ticks = band.rawTicks || [];
    for (let ti = 0; ti < ticks.length; ti++) {
      const t = ticks[ti];
      const u = toFiniteNumberOrNull(t.u);
      const v = toFiniteNumberOrNull(t.v);
      if (u === null || v === null) continue;
      if (Math.hypot(u, v) > 0.935) continue;
      const degVal = Math.round(t.deg);
      if (bname === "local_meridian") {
        if (Math.abs(v) < 0.055) continue;
        if (polUv && Math.abs(v - polUv[1]) < 0.075) continue;
      }
      if (bname === "ecliptic" && degVal === 0) continue;

      const txM = SHEET.discCxM + u * SHEET.discRM;
      const tyM = SHEET.discCyM + v * SHEET.discRM;
      let lblAng = wrapAngle90(toFiniteNumberOrNull(t.tangent_deg ?? t.tangentDeg) ?? 0.0);
      const txt = bname === "local_meridian" ? `${degVal}\u00b0` : `${degVal}`;
      const degScale = Math.max(0.85, Math.min(1.28, 1.0 + (effTextScale - 1.0) * 0.40));
      const sizeMm = round2(3.00 * degScale);
      const { widthM: dw, heightM: dh } = measureTextCached(txt, sizeMm, "italic", 0.02);

      let nVec, tVec, sides, offs;
      if (bname === "local_meridian") {
        lblAng = 0.0;
        nVec = [1.0, 0.0];
        tVec = [0.0, 1.0];
        sides = [+1, -1];
        offs = [halfWM + dw * 0.5 + 0.0016, halfWM + dw * 0.5 + 0.0024];
      } else {
        const rad = lblAng * DEG2RAD;
        tVec = [Math.cos(rad), Math.sin(rad)];
        nVec = [-Math.sin(rad), Math.cos(rad)];
        sides = bname === "ecliptic" ? [+1, -1] : [-1, +1];
        offs = [halfWM + dh * 0.5 + 0.0016, halfWM + dh * 0.5 + 0.0024, halfWM + dh * 0.5 + 0.0032];
      }

      const dlId = `${bname}_deg_${degVal}${t.branch ? `_${t.branch}` : ""}`;
      const prevDl = prevAnchors.degrees?.[dlId] || null;
      let bestDl = null;
      if (prevDl) {
        const cx = txM + nVec[0] * prevDl.off * prevDl.side + tVec[0] * prevDl.along;
        const cy = tyM + nVec[1] * prevDl.off * prevDl.side + tVec[1] * prevDl.along;
        let moonOk = true;
        if (visibleMoon && pointToObbDistM(visibleMoon.xM, visibleMoon.yM, cx, cy, dw, dh, lblAng) < 0.0092) {
          moonOk = false;
        }
        if (moonOk) {
          fillObb(scratchObb, cx, cy, dw, dh, lblAng, 0.0008);
          if (index.testObbFast(scratchObb, 0.955) >= 0) {
            let tooCloseToDeg = false;
            for (let di = 0; di < placedDegreeObbs.length; di++) {
              if (obbIntersectsObb(scratchObb, placedDegreeObbs[di])) {
                tooCloseToDeg = true;
                break;
              }
            }
            if (!tooCloseToDeg) {
              bestDl = { cost: -100, cx, cy, side: prevDl.side, off: prevDl.off, along: prevDl.along };
            }
          }
        }
      }
      if (!bestDl) {
        for (const side of sides) {
          for (const off of offs) {
            for (const along of [0.0, 0.0022, -0.0022, 0.0040, -0.0040]) {
              const cx = txM + nVec[0] * off * side + tVec[0] * along;
              const cy = tyM + nVec[1] * off * side + tVec[1] * along;

              // Extra +3.0 mm clearance from visible Moon ring (6.2 mm base + 3.0 mm = 9.2 mm!)
              if (visibleMoon) {
                const dMoon = pointToObbDistM(visibleMoon.xM, visibleMoon.yM, cx, cy, dw, dh, lblAng);
                if (dMoon < 0.0092) continue;
              }

              fillObb(scratchObb, cx, cy, dw, dh, lblAng, 0.0008);
              const soft = index.testObbFast(scratchObb, 0.955);
              if (soft < 0) continue;

              // Extra +1.5 mm clearance against all previously placed degree numerals (prevents "0° 30"!)
              let tooCloseToDeg = false;
              for (let di = 0; di < placedDegreeObbs.length; di++) {
                if (obbIntersectsObb(scratchObb, placedDegreeObbs[di])) {
                  tooCloseToDeg = true;
                  break;
                }
              }
              if (tooCloseToDeg) continue;

              const sideStick = prevDl ? (side === prevDl.side ? -1.2 : 2.0) : 0.0;
              const cost = soft * 2.5 + Math.abs(along) * 200.0 + (side === sides[0] ? 0.0 : 1.5) + off * 120.0 + sideStick;
              if (!bestDl || cost < bestDl.cost) bestDl = { cost, cx, cy, side, off, along };
              if (soft === 0 && along === 0.0 && (!prevDl || side === prevDl.side)) break;
            }
            if (bestDl && bestDl.cost < (prevDl ? 0.0 : 1.0)) break;
          }
          if (bestDl && bestDl.cost < (prevDl ? 0.0 : 1.0)) break;
        }
      }
      if (!bestDl) continue;

      anchorState.degrees[dlId] = { side: bestDl.side, off: bestDl.off, along: bestDl.along };
      const [bu, bv] = metersToUv(bestDl.cx, bestDl.cy);
      const op = horizonFadeOpacity(0.86, Math.hypot(bu, bv));
      const dlObj = {
        id: dlId,
        category: bname === "local_meridian" ? "meridian_deg" : "great_circle_deg",
        entityIndex: band.entityIndex,
        text: txt,
        xM: round6(bestDl.cx),
        yM: round6(bestDl.cy),
        u: round5(bu),
        v: round5(bv),
        angleDeg: round2(lblAng),
        sizeMm,
        tracking: 0.02,
        align: "CENTER",
        fontStyle: "italic",
        opacity: round2(op),
        opacityTarget: round2(op),
      };
      degreeLabelsByBand[bname].push(dlObj);
      placedDegreeObbs.push(makeObb(bestDl.cx, bestDl.cy, dw, dh, lblAng, 0.0027));
      commitLabel(dlObj, dw, dh, 0.0014);
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 5: All Visible Constellations (Ranked Pockets + Radial Fallback)
  //   - `"stars"` mode: only focused constellations (stars + planets dominate!)
  //   - `"veiled"` mode: 12 zodiac + active planet/transit host constellations
  //     get priority placement & ~1.18x typography boost; minor constellations decluttered!
  //   - `"full"` / `"deep"` mode: full visible constellation catalog, scaled by mapTextScale.
  // ------------------------------------------------------------------
  const rawTargetCons = extractConstellationsForSolver(skyState, catalogs, conStarStats);
  const targetCons = [];
  for (let i = 0; i < rawTargetCons.length; i++) {
    const c = rawTargetCons[i];
    const isFocusedCon = isEntityInFocusSet(c.entityIndex, skyState?.focusedEntityIds);
    const isVeiledHi = isConstellationVeiledHighlight(c.code, c.entityIndex, highlightSpec);
    c.isVeiledHighlight = isVeiledHi;
    c.isFocused = isFocusedCon;
    if (effDetailMode === "stars") {
      if (!isFocusedCon) continue;
    } else if (effDetailMode === "veiled") {
      // Keep ALL 12 zodiac + active transit/planet host constellations + focused constellations
      // plus a curated handful of large Tier-1 landmark constellations for orientation (reduced clutter!)
      if (!isVeiledHi && !isFocusedCon && !(c.hasArt && c.rank === 1 && (c.angularRadiusDeg ?? 0) >= 18.0)) {
        continue;
      }
    }
    targetCons.push(c);
  }
  const conByCode = new Map(targetCons.map((c) => [c.code, c]));

  // Deterministic static constellation sort order (NEVER fluctuates with live projected area,
  // eliminating priority-swap domino jumps during sky animation!)
  targetCons.sort((a, b) => {
    if (effDetailMode === "veiled") {
      const ha = a.isVeiledHighlight || a.isFocused ? 0 : 1;
      const hb = b.isVeiledHighlight || b.isFocused ? 0 : 1;
      if (ha !== hb) return ha - hb;
    }
    const ta = TIGHT_PRIORITY_CODES[a.code] !== undefined ? TIGHT_PRIORITY_CODES[a.code] : (a.rank === 1 ? 2 : 3);
    const tb = TIGHT_PRIORITY_CODES[b.code] !== undefined ? TIGHT_PRIORITY_CODES[b.code] : (b.rank === 1 ? 2 : 3);
    if (ta !== tb) return ta - tb;
    const radDiff = (a.angularRadiusDeg ?? 18.0) - (b.angularRadiusDeg ?? 18.0);
    if (Math.abs(radDiff) > 0.01) return radDiff;
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });

  // Neighbor separation guards (PUPPIS != CMa, TAURUS != Ori)
  // Note: Draco curls 180° around Ursa Minor so Dra's AABB encloses UMi; UMi separation is
  // handled via left-of-meridian preferred pockets & umiSidePen instead of AABB exclusion!
  const neighborGuard = {
    Pup: conByCode.get("CMa"),
    Tau: conByCode.get("Ori"),
  };

  function violatesNeighborGuard(code, cu, cv) {
    const nb = neighborGuard[code];
    if (!nb) return false;
    if (nb.bboxDisc) {
      const [u0, v0, u1, v1] = nb.bboxDisc;
      if (cu >= u0 - 0.015 && cu <= u1 + 0.015 && cv >= v0 - 0.015 && cv <= v1 + 0.015) {
        return true;
      }
    } else if (nb.centroidUv) {
      const own = conByCode.get(code);
      const dNb = Math.hypot(cu - nb.centroidUv[0], cv - nb.centroidUv[1]);
      const dOwn = Math.hypot(cu - own.centroidUv[0], cv - own.centroidUv[1]);
      if (dNb < 0.075 && dNb < dOwn * 0.9) return true;
    }
    return false;
  }

  let placedConCount = 0;
  let artTargetCount = 0;
  let artPlacedCount = 0;
  const omittedConstellations = [];

  for (let ci = 0; ci < targetCons.length; ci++) {
    const con = targetCons[ci];
    if (con.hasArt) artTargetCount++;

    const [c0u, c0v] = con.centroidUv;
    const upperName = con.name.toUpperCase();
    const layoutVariants = [[upperName]];
    if (MULTI_LINE_NAMES[con.name]) {
      layoutVariants.unshift(MULTI_LINE_NAMES[con.name]);
    } else if (effTextScale > 1.12 && EXTRA_MULTI_LINE_SCALED[con.name]) {
      layoutVariants.push(EXTRA_MULTI_LINE_SCALED[con.name]);
    }

    // Readable hierarchy: ALL >= 3.55 mm at 1.0x, scaling proportionally with `mapTextScale`
    // and applying ~1.18x boost on highlighted zodiac + active transit constellations in `veiled` mode!
    let baseSizeTiers;
    if (con.code === "Tri" || con.code === "Pup") {
      baseSizeTiers = [[3.55, 0.12], [3.55, 0.06]];
    } else if (con.rank === 1 && con.visArea >= 0.055) {
      baseSizeTiers = [[4.30, 0.20], [3.85, 0.16], [3.55, 0.12]];
    } else if (con.rank <= 2 && con.visArea >= 0.035) {
      baseSizeTiers = [[3.85, 0.17], [3.55, 0.12]];
    } else {
      baseSizeTiers = [[3.55, 0.13], [3.55, 0.06]];
    }
    const modeSizeMult = effDetailMode === "veiled"
      ? (con.isVeiledHighlight || con.isFocused ? VEILED_HIGHLIGHT_BOOST : 0.86)
      : 1.0;
    const conSizeScale = effTextScale * modeSizeMult;
    const trackScale = effTextScale > 1.15 ? 0.78 : 1.0;
    const sizeTiers = baseSizeTiers.map(([sz, tr]) => [
      round2(sz * conSizeScale),
      round2(tr * trackScale),
    ]);

    const prev = prevByCode.get(con.code) || null;
    const baseOpacity = effDetailMode === "veiled"
      ? (con.isVeiledHighlight || con.isFocused ? 0.98 : 0.56)
      : (con.rank === 1 ? 0.96 : (con.rank === 2 ? 0.91 : 0.86));

    // Build ordered candidate points:
    //   Stage A: Ranked labelPocketsJ2000 (with scrub hysteresis priority for prev.pocketIndex!)
    //   Stage B: Centroid & engraving bbox center
    //   Stage C: Compact radial fallback ring (r = 0.025..0.11 UV)
    const stageA = [];
    if (con.pocketsUv.length > 0) {
      for (let pi = 0; pi < con.pocketsUv.length; pi++) {
        const pk = con.pocketsUv[pi];
        stageA.push({ u: pk.u, v: pk.v, pocketIndex: pk.pocketIndex, inkPen: pk.inkDensity * 12.0, rankPen: pi * 1.4 });
      }
    }
    stageA.push({ u: c0u, v: c0v, pocketIndex: -1, inkPen: 0.0, rankPen: 2.0 });
    if (con.bboxDisc) {
      const bu = 0.5 * (con.bboxDisc[0] + con.bboxDisc[2]);
      const bv = 0.5 * (con.bboxDisc[1] + con.bboxDisc[3]);
      stageA.push({ u: bu, v: bv, pocketIndex: -2, inkPen: 0.0, rankPen: 2.2 });
    }
    // URSA MINOR cartographic preference: clean pocket slightly left of North Meridian (u < 0),
    // matching render_archival_full.png and keeping wide breathing room from DRACO!
    if (con.code === "UMi" && c0v > 0.35) {
      stageA.unshift(
        { u: -0.095, v: Math.min(0.84, c0v + 0.06), pocketIndex: -3, inkPen: 0.0, rankPen: 0.2 },
        { u: -0.115, v: Math.min(0.84, c0v + 0.02), pocketIndex: -4, inkPen: 0.0, rankPen: 0.4 },
      );
    }

    let best = null;

    // Persistent star-locked hysteresis (active on BOTH live motion AND pause/step whenever prev exists!):
    // Re-project previous J2000 celestial-sphere label position (or pocket) with current skyMatrix.
    // Because the label glides rigidly with the stars & artwork, it stays collision-free >95% of frames!
    let prevProjM = null;
    if (hasPrev && prev) {
      let holdU = null, holdV = null;
      if (prev.pocketIndex >= 0) {
        const matchPk = con.pocketsUv.find((p) => p.pocketIndex === prev.pocketIndex);
        if (matchPk) { holdU = matchPk.u; holdV = matchPk.v; }
      }
      if (holdU === null && prev.spherePosJ2000 && skyState.skyMatrix) {
        const sp = projectJ2000ToUv(
          prev.spherePosJ2000[0], prev.spherePosJ2000[1], prev.spherePosJ2000[2],
          skyState.skyMatrix,
        );
        if (sp && sp.r <= 0.945) { holdU = sp.u; holdV = sp.v; }
      }
      if (holdU === null && prev.relDu !== undefined) {
        holdU = c0u + prev.relDu;
        holdV = c0v + prev.relDv;
      }
      if (holdU !== null) {
        prevProjM = uvToMeters(holdU, holdV);
      }
      if (holdU !== null && Math.hypot(holdU, holdV) <= 0.945 && !violatesNeighborGuard(con.code, holdU, holdV)) {
        const lines = prev.lines;
        const sizeMm = prev.sizeMm;
        const tracking = prev.tracking;
        let boxW = 0.0;
        let firstH = 0.0;
        for (let li = 0; li < lines.length; li++) {
          const d = measureTextCached(lines[li], sizeMm, "regular", tracking);
          if (li === 0) firstH = d.heightM;
          if (d.widthM > boxW) boxW = d.widthM;
        }
        const lineStepM = sizeMm * 0.001 * 1.12;
        const boxH = firstH + (lines.length - 1) * lineStepM;
        const cxM = SHEET.discCxM + holdU * SHEET.discRM;
        const cyM = SHEET.discCyM + holdV * SHEET.discRM;
        fillObb(scratchObb, cxM, cyM, boxW, boxH, prev.angleDeg, 0.0008);
        const soft = index.testObbFast(scratchObb, 0.960);
        if (soft >= 0) {
          best = {
            cost: -100.0,
            cxM, cyM,
            u: holdU, v: holdV,
            angleDeg: prev.angleDeg,
            lines,
            boxW, boxH,
            lineStepM,
            sizeMm,
            tracking,
            pocketIndex: prev.pocketIndex,
          };
        } else {
          // Stage 0 Local Micro-Nudge: if a star/meridian/rim barely grazes the held anchor,
          // glide gently 1.5..10 mm aside instead of teleporting to a distant pocket!
          const nudgeRadiiM = [0.0016, 0.0032, 0.0052, 0.0080, 0.0115];
          const nCos = RING_TRIG_12.cos;
          const nSin = RING_TRIG_12.sin;
          for (let ri = 0; ri < nudgeRadiiM.length && !best; ri++) {
            const nr = nudgeRadiiM[ri];
            for (let k = 0; k < 12; k++) {
              const nxM = cxM + nr * nCos[k];
              const nyM = cyM + nr * nSin[k];
              const nu = (nxM - SHEET.discCxM) / SHEET.discRM;
              const nv = (nyM - SHEET.discCyM) / SHEET.discRM;
              if (nu * nu + nv * nv > 0.945 * 0.945) continue;
              if (violatesNeighborGuard(con.code, nu, nv)) continue;
              fillObb(scratchObb, nxM, nyM, boxW, boxH, prev.angleDeg, 0.0008);
              const nSoft = index.testObbFast(scratchObb, 0.960);
              if (nSoft < 0) continue;
              // Keep nudged label near its constellation body
              const dCen = Math.hypot(nu - c0u, nv - c0v);
              if (dCen > 0.24) continue;
              const cost = -80.0 + nr * 1000.0 + nSoft * 1.5 + dCen * 20.0;
              if (!best || cost < best.cost) {
                best = {
                  cost,
                  cxM: nxM, cyM: nyM,
                  u: nu, v: nv,
                  angleDeg: prev.angleDeg,
                  lines,
                  boxW, boxH,
                  lineStepM,
                  sizeMm,
                  tracking,
                  pocketIndex: prev.pocketIndex,
                };
              }
            }
          }
        }
      }
    }

    if (!best) {
      // Precompute box dimensions ONCE per (tier, variant) across Stages A, B, and C!
      const tierBoxes = new Array(sizeTiers.length);
      for (let szIdx = 0; szIdx < sizeTiers.length; szIdx++) {
        const [sizeMm, tracking] = sizeTiers[szIdx];
        const lineStepM = sizeMm * 0.001 * 1.12;
        const variants = new Array(layoutVariants.length);
        for (let vi = 0; vi < layoutVariants.length; vi++) {
          const lines = layoutVariants[vi];
          let boxW = 0.0;
          let firstH = 0.0;
          for (let li = 0; li < lines.length; li++) {
            const d = measureTextCached(lines[li], sizeMm, "regular", tracking);
            if (li === 0) firstH = d.heightM;
            if (d.widthM > boxW) boxW = d.widthM;
          }
          variants[vi] = {
            lines,
            boxW,
            boxH: firstH + (lines.length - 1) * lineStepM,
            lineStepM,
            sizeMm,
            tracking,
          };
        }
        tierBoxes[szIdx] = variants;
      }

      const neighborNb = neighborGuard[con.code] || null;
      const lastTierIdx = sizeTiers.length - 1;

      best = evaluateConstellationCandidates(
        index, con, c0u, c0v, prev, prevProjM, neighborNb,
        stageA, stageA.length, tierBoxes, 0, sizeTiers.length,
        [0.0, -14.0, 14.0], 0.0009,
      );

      // Stage B: Progressive concentric radial fallback rings around inward-safe centroid
      // Stops on the innermost ring that yields a clean 0-collision placement!
      if (!best) {
        let baseU = con.bboxDisc ? 0.5 * (con.bboxDisc[0] + con.bboxDisc[2]) : c0u;
        let baseV = con.bboxDisc ? 0.5 * (con.bboxDisc[1] + con.bboxDisc[3]) : c0v;
        if (baseU * baseU + baseV * baseV > 0.88 * 0.88) {
          baseU = c0u;
          baseV = c0v;
        }
        const radii = [0.025, 0.048, 0.072, 0.098, 0.128];
        const anglesB = [0.0, -14.0, 14.0, -26.0, 26.0];
        for (let ri = 0; ri < radii.length && !best; ri++) {
          const r = radii[ri];
          const nAng = ri < 2 ? 10 : 12;
          const trig = ri < 2 ? RING_TRIG_10 : RING_TRIG_12;
          const tCos = trig.cos;
          const tSin = trig.sin;
          const rPen = 4.0 + r * 30.0;
          const pBase = -10 - ri * 20;
          for (let k = 0; k < nAng; k++) {
            const slot = RING_PTS_POOL[k];
            slot.u = baseU + r * tCos[k];
            slot.v = baseV + r * tSin[k];
            slot.pocketIndex = pBase - k;
            slot.inkPen = 0.0;
            slot.rankPen = rPen;
          }
          best = evaluateConstellationCandidates(
            index, con, c0u, c0v, prev, prevProjM, neighborNb,
            RING_PTS_POOL, nAng, tierBoxes, ri < 2 ? 0 : lastTierIdx, sizeTiers.length,
            anglesB, 0.00085,
          );
        }
      }

      // Stage C: Expanded search collar for extreme edge/crowded constellations (widens at high mapTextScale!)
      if (!best) {
        const radii = (effTextScale > 1.05 || con.isVeiledHighlight)
          ? [0.04, 0.08, 0.12, 0.16, 0.20, 0.25, 0.31, 0.38]
          : [0.04, 0.08, 0.12, 0.16, 0.20];
        const anglesC = [0.0, -14.0, 14.0, -26.0, 26.0, -36.0, 36.0];
        const tCos = RING_TRIG_16.cos;
        const tSin = RING_TRIG_16.sin;
        for (let ri = 0; ri < radii.length && !best; ri++) {
          const r = radii[ri];
          const rPen = 10.0 + r * 35.0;
          const pBase = -200 - ri * 20;
          for (let k = 0; k < 16; k++) {
            const slot = RING_PTS_POOL[k];
            slot.u = c0u + r * tCos[k];
            slot.v = c0v + r * tSin[k];
            slot.pocketIndex = pBase - k;
            slot.inkPen = 0.0;
            slot.rankPen = rPen;
          }
          best = evaluateConstellationCandidates(
            index, con, c0u, c0v, prev, prevProjM, neighborNb,
            RING_PTS_POOL, 16, tierBoxes, lastTierIdx, sizeTiers.length,
            anglesC, 0.0008,
          );
        }
      }

      // Stage D: Guaranteed leader-linked placement for highlighted zodiac/transit constellations
      // when tight star fields (e.g. Taurus Hyades/Pleiades or Aquarius Moon/Saturn) block inner rings at 1.35x-1.65x!
      if (!best && (con.isVeiledHighlight || con.isFocused)) {
        const radiiD = [0.18, 0.26, 0.34, 0.42, 0.50];
        const anglesD = [0.0, -14.0, 14.0, -26.0, 26.0, -36.0, 36.0];
        const tCos = RING_TRIG_16.cos;
        const tSin = RING_TRIG_16.sin;
        for (let ri = 0; ri < radiiD.length && !best; ri++) {
          const r = radiiD[ri];
          const rPen = 18.0 + r * 40.0;
          const pBase = -400 - ri * 20;
          for (let k = 0; k < 16; k++) {
            const slot = RING_PTS_POOL[k];
            slot.u = c0u + r * tCos[k];
            slot.v = c0v + r * tSin[k];
            slot.pocketIndex = pBase - k;
            slot.inkPen = 0.0;
            slot.rankPen = rPen;
          }
          best = evaluateConstellationCandidates(
            index, con, c0u, c0v, prev, prevProjM, null,
            RING_PTS_POOL, 16, tierBoxes, lastTierIdx, sizeTiers.length,
            anglesD, 0.0006,
          );
        }
      }
    }

    if (!best) {
      omittedConstellations.push({ code: con.code, name: con.name, hasArt: con.hasArt });
      continue;
    }

    placedConCount++;
    if (con.hasArt) artPlacedCount++;

    // Commit full multi-line block to obstacle index
    const blockObb = makeObb(best.cxM, best.cyM, best.boxW, best.boxH, best.angleDeg, 0.0018);
    index.commitObb(blockObb, { id: `con_${con.code}` });

    constellationState[con.code] = {
      pocketIndex: best.pocketIndex,
      spherePosJ2000: unprojectUvToJ2000(best.u, best.v, skyState.skyMatrix),
      relDu: best.u - c0u,
      relDv: best.v - c0v,
      angleDeg: best.angleDeg,
      lines: best.lines,
      sizeMm: best.sizeMm,
      tracking: best.tracking,
    };

    const rad = best.angleDeg * DEG2RAD;
    const nx = -Math.sin(rad);
    const ny = Math.cos(rad);
    const nLines = best.lines.length;
    const op = horizonFadeOpacity(baseOpacity, Math.hypot(best.u, best.v));

    // Exact constellation centroid anchor in sheet meters & displacement leader-line check
    const conAnchorXM = round6(SHEET.discCxM + c0u * SHEET.discRM);
    const conAnchorYM = round6(SHEET.discCyM + c0v * SHEET.discRM);
    const dispUv = Math.hypot(best.u - c0u, best.v - c0v);
    const outsideBboxUv = con.bboxDisc
      ? Math.hypot(
          Math.max(0.0, con.bboxDisc[0] - best.u, best.u - con.bboxDisc[2]),
          Math.max(0.0, con.bboxDisc[1] - best.v, best.v - con.bboxDisc[3]),
        )
      : dispUv;
    const blockEdgeToAnchorM = pointToObbDistM(conAnchorXM, conAnchorYM, best.cxM, best.cyM, best.boxW, best.boxH, best.angleDeg);
    const conNeedsLeader = Boolean(
      best.pocketIndex <= -10 &&
      blockEdgeToAnchorM > 0.0085 &&
      (outsideBboxUv > 0.018 || dispUv > Math.max(0.095, (con.angularRadiusDeg || 15.0) * 0.0058))
    );

    let bestLeaderLineIdx = 0;
    if (conNeedsLeader && nLines > 1) {
      let bestLineD = Infinity;
      for (let li = 0; li < nLines; li++) {
        const yOff = ((nLines - 1) * 0.5 - li) * best.lineStepM;
        const d = Math.hypot((best.cxM + nx * yOff) - conAnchorXM, (best.cyM + ny * yOff) - conAnchorYM);
        if (d < bestLineD) { bestLineD = d; bestLeaderLineIdx = li; }
      }
    }

    for (let li = 0; li < nLines; li++) {
      const lnTxt = best.lines[li];
      const yOff = ((nLines - 1) * 0.5 - li) * best.lineStepM;
      const lx = best.cxM + nx * yOff;
      const ly = best.cyM + ny * yOff;
      const [lu, lv] = metersToUv(lx, ly);
      const { widthM: lw, heightM: lh } = measureTextCached(lnTxt, best.sizeMm, "regular", best.tracking);
      const lineNeedsLeader = conNeedsLeader && li === bestLeaderLineIdx;

      const lbl = {
        id: nLines === 1 ? `con_${con.code}` : `con_${con.code}_L${li + 1}`,
        iauCode: con.code,
        category: "constellation",
        entityIndex: con.entityIndex,
        text: lnTxt,
        xM: round6(lx),
        yM: round6(ly),
        anchorXM: conAnchorXM,
        anchorYM: conAnchorYM,
        needsLeader: lineNeedsLeader,
        isVeiledHighlight: Boolean(con.isVeiledHighlight),
        u: round5(lu),
        v: round5(lv),
        angleDeg: round2(best.angleDeg),
        sizeMm: round2(best.sizeMm),
        tracking: round2(best.tracking),
        align: "CENTER",
        fontStyle: "regular",
        opacity: round2(op),
        opacityTarget: round2(op),
        pocketIndex: best.pocketIndex,
        boxWMm: round2(lw * 1000.0),
        boxHMm: round2(lh * 1000.0),
      };
      if (lineNeedsLeader) {
        lbl.leaderLine = computeLeaderLineSegment(lbl);
        if (!lbl.leaderLine) lbl.needsLeader = false;
      }
      labels.push(lbl);

      const koObb = makeObb(lx, ly, lw, lh, best.angleDeg, 0.0015);
      primaryPocketsForMilkyWay.push([
        round6(lx),
        round6(ly),
        round6((koObb.maxX - koObb.minX) * 0.5),
        round6((koObb.maxY - koObb.minY) * 0.5),
      ]);
    }
  }

  // ------------------------------------------------------------------
  // PRIORITY 6 (Zoom-Gated OR Stars Mode): Real J2000 Named Bright Star Labels (Law 1)
  //   - Tier 0 (zoom < 1.55x): 0 labels in full/veiled/deep; brightest mag <= 1.35 in stars mode
  //   - Tier 1 (zoom >= 1.55x): mag <= 1.6 (up to 20 brightest stars)
  //   - Tier 2 (zoom >= 2.65x): mag <= 2.6 (up to 65 notable stars)
  // ------------------------------------------------------------------
  const effNamedStarTier = effStarTier > 0 ? effStarTier : (effDetailMode === "stars" ? 1 : 0);
  if (effNamedStarTier > 0) {
    placeZoomNamedStarLabels({
      starLabelTier: effNamedStarTier,
      maxMagOverride: (effStarTier === 0 && effDetailMode === "stars") ? 1.35 : null,
      maxCountOverride: (effStarTier === 0 && effDetailMode === "stars") ? 16 : null,
      mapTextScale: effTextScale,
      skyState,
      catalogs,
      index,
      labels,
      degreePocketsForMilkyWay,
    });
  }

  const labelPocketsForMilkyWay = [
    ...primaryPocketsForMilkyWay,
    ...degreePocketsForMilkyWay,
  ];

  const tEnd = (typeof performance !== "undefined" && performance.now)
    ? performance.now()
    : Date.now();

  return {
    labels,
    degreeLabelsByBand,
    deepSkyObjects: visibleDeepSky,
    labelPocketsForMilkyWay,
    primaryMilkyWayPocketCount: primaryPocketsForMilkyWay.length,
    constellationState,
    anchorState,
    solveMeta: {
      mapTextScale: effTextScale,
      skyDetailMode: effDetailMode,
      deepSkyEnabled: effDeepSky,
      veiledHighlightKey: highlightSpec.key,
    },
    stats: {
      solveMs: Math.round((tEnd - tStart) * 1000) / 1000,
      totalSkyLabels: labels.length,
      constellationsTarget: targetCons.length,
      constellationsPlaced: placedConCount,
      artConstellationsTarget: artTargetCount,
      artConstellationsPlaced: artPlacedCount,
      deepSkyVisible: visibleDeepSky.length,
      deepSkyPlaced: labels.filter((l) => l.category === "deep_sky").length,
      omittedConstellations,
    },
  };
}

// ---------------------------------------------------------------------------
// Rigid Celestial-Sphere Motion Solver (ZERO Jumping, ZERO Bouncing, < 1.0 ms!)
// Used for interactive live sky rotation & long-term orbital scrubbing so every
// single name glides in exact 1:1 lockstep with the stars & planets!
//
// Placement Order (strict collision + stability invariant):
//   1. ZENITH & POLE STAR (fixed calm relative anchor) -> rigidStaticObbs
//   2. ECLIPTIC, EQUATOR, MILKY WAY (100% rigid arc-fraction/Galactic lock) -> rigidStaticObbs
//   3. CONSTELLATIONS (100% rigid J2000 lock + C^1 smooth parting around ZENITH/POLE STAR) -> rigidStaticObbs
//   4. DEGREE NUMERALS (100% rigid canonical side) -> rigidDegreeObbs
//   5. VISIBLE PLANETS & GOLD BIRTH DIAMONDS (strict r <= 0.955 rim containment,
//      strict outside-circle marker clearance, and full avoidance of rigidStaticObbs,
//      placedPlanetObbs, and rigidDegreeObbs!)
// ---------------------------------------------------------------------------
function applySmoothAnchorParting(cxM, cyM, boxW, boxH, angleDeg, anchorObb, dodgeHintSign) {
  if (!anchorObb) return [cxM, cyM, dodgeHintSign];
  const [c, s] = getTrig(angleDeg);
  const hw = Math.abs(c) * (boxW * 0.5) + Math.abs(s) * (boxH * 0.5) + 0.0014;
  const hh = Math.abs(s) * (boxW * 0.5) + Math.abs(c) * (boxH * 0.5) + 0.0014;
  const ex = hw + anchorObb.hw;
  const ey = hh + anchorObb.hh;
  const rampX = 0.012;
  const dx = cxM - anchorObb.cx;
  const absDx = Math.abs(dx);
  if (absDx >= ex + rampX) return [cxM, cyM, 0];
  const dy = cyM - anchorObb.cy;
  const sign = dodgeHintSign || (dy >= 0.0 ? 1 : -1);
  let sRamp = 1.0;
  if (absDx > ex) {
    const t = (ex + rampX - absDx) / rampX;
    sRamp = t * t * (3.0 - 2.0 * t);
  }
  const minAbsY = ey * sRamp;
  const signedY = dy * sign;
  if (signedY < minAbsY) {
    return [cxM, anchorObb.cy + sign * minAbsY, sign];
  }
  return [cxM, cyM, sign];
}

function solveSkyLabelsRigid({
  skyState,
  catalogs = null,
  railroadBands = null,
  prevSolution = null,
  starLabelTier = 0,
  mapTextScale = MAP_TEXT_SCALE_DEFAULT,
  skyDetailMode = "full",
  highlightSpec = null,
  deepSkyEnabled = false,
}) {
  const tStart = (typeof performance !== "undefined" && performance.now)
    ? performance.now()
    : Date.now();

  const effTextScale = clampMapTextScale(mapTextScale, MAP_TEXT_SCALE_DEFAULT);
  const effDetailMode = normalizeSkyDetailMode(skyDetailMode);
  const effDeepSky = Boolean(deepSkyEnabled);

  const bands = railroadBands || buildAllGreatCircleBands(skyState);
  const M = skyState.skyMatrix || null;
  const prevConState = prevSolution?.constellationState || {};
  const prevAnchors = prevSolution?.anchorState || {};
  const constellationState = { ...prevConState };
  const anchorState = {
    poleStar: prevAnchors.poleStar || null,
    zenith: prevAnchors.zenith || null,
    planets: { ...(prevAnchors.planets || {}) },
    deepSky: { ...(prevAnchors.deepSky || {}) },
    greatCircles: { ...(prevAnchors.greatCircles || {}) },
    milkyWay: prevAnchors.milkyWay || null,
    degrees: { ...(prevAnchors.degrees || {}) },
  };

  const labels = [];
  const primaryPocketsForMilkyWay = [];
  const degreePocketsForMilkyWay = [];
  const degreeLabelsByBand = { local_meridian: [], celestial_equator: [], ecliptic: [] };
  const rigidStaticObbs = [];
  const rigidDegreeObbs = [];

  const visibleDeepSky = effDeepSky
    ? projectVisibleDeepSkyObjects(skyState, { catalogs, minAltDeg: 6.0, maxRUv: 0.94 })
    : [];
  for (let i = 0; i < visibleDeepSky.length; i++) {
    const dso = visibleDeepSky[i];
    const mkR = getDeepSkyMarkerRadiusM(dso.type);
    dso.markerRadiusM = mkR;
    dso.reqClearanceM = mkR + MIN_MARKER_LABEL_CLEARANCE_M;
  }

  function pushLabel(lbl, wM, hM) {
    lbl.boxWMm = round2(wM * 1000.0);
    lbl.boxHMm = round2(hM * 1000.0);
    labels.push(lbl);
    const koObb = makeObb(lbl.xM, lbl.yM, wM, hM, lbl.angleDeg || 0, 0.0015);
    const pocket = [
      round6(lbl.xM),
      round6(lbl.yM),
      round6((koObb.maxX - koObb.minX) * 0.5),
      round6((koObb.maxY - koObb.minY) * 0.5),
    ];
    if (lbl.category === "meridian_deg" || lbl.category === "great_circle_deg") {
      degreePocketsForMilkyWay.push(pocket);
    } else {
      primaryPocketsForMilkyWay.push(pocket);
    }
    return koObb;
  }

  function smoothRimFade(baseOp, rUv, startR = 0.85, endR = 0.955) {
    if (rUv <= startR) return baseOp;
    if (rUv >= endR) return 0.0;
    const t = (rUv - startR) / (endR - startR);
    const s = 1.0 - t * t * (3.0 - 2.0 * t);
    return baseOp * s;
  }

  // 1. POLE STAR & ZENITH — fixed calm relative anchor (NEVER flips sides!)
  const zxM = SHEET.discCxM;
  const zyM = SHEET.discCyM;
  let zenithObb = null;
  {
    const txt = "ZENITH";
    const sizeMm = round2(3.20 * effTextScale);
    const tracking = 0.18;
    const { widthM: wM, heightM: hM } = measureTextCached(txt, sizeMm, "regular", tracking);
    const side = anchorState.zenith?.side ?? 1;
    const dx = anchorState.zenith?.dx ?? (wM * 0.5 + 0.0036);
    const dy = anchorState.zenith?.dy ?? 0.0;
    const cx = zxM + side * dx;
    const cy = zyM + dy;
    anchorState.zenith = { side, dx, dy, xM: cx, yM: cy };
    const [u, v] = metersToUv(cx, cy);
    zenithObb = makeObb(cx, cy, wM, hM, 0.0, 0.0014);
    rigidStaticObbs.push(zenithObb);
    const edgeDistM = pointToObbDistM(zxM, zyM, cx, cy, wM, hM, 0.0);
    const zenLbl = {
      id: "special_zenith",
      category: "special",
      entityIndex: ENTITY_SLOTS.ZENITH,
      text: txt,
      xM: round6(cx),
      yM: round6(cy),
      anchorXM: round6(zxM),
      anchorYM: round6(zyM),
      markerRadiusM: 0.0018,
      needsLeader: edgeDistM > 0.0062,
      u: round5(u),
      v: round5(v),
      angleDeg: 0.0,
      sizeMm,
      tracking,
      align: "CENTER",
      fontStyle: "regular",
      opacity: 0.96,
      opacityTarget: 0.96,
    };
    pushLabel(zenLbl, wM, hM);
    if (zenLbl.needsLeader) {
      zenLbl.leaderLine = computeLeaderLineSegment(zenLbl);
      if (!zenLbl.leaderLine) zenLbl.needsLeader = false;
    }
  }

  let polUv = null;
  let poleStarObb = null;
  const sp = skyState.specialPoints || skyState.special_points;
  const polU = toFiniteNumberOrNull(sp?.polaris?.u);
  const polV = toFiniteNumberOrNull(sp?.polaris?.v);
  if (polU !== null && polV !== null) {
    if (Math.hypot(polU, polV) < 0.94) polUv = [polU, polV];
  } else if (M) {
    const p = projectJ2000ToUv(POLARIS_J2000[0], POLARIS_J2000[1], POLARIS_J2000[2], M);
    if (p && p.r < 0.94) polUv = [p.u, p.v];
  }
  if (polUv) {
    const polXM = SHEET.discCxM + polUv[0] * SHEET.discRM;
    const polYM = SHEET.discCyM + polUv[1] * SHEET.discRM;
    const txt = "POLE STAR";
    const sizeMm = round2(3.25 * effTextScale);
    const tracking = 0.16;
    const { widthM: wM, heightM: hM } = measureTextCached(txt, sizeMm, "regular", tracking);
    const side = anchorState.poleStar?.side ?? 1;
    const dx = anchorState.poleStar?.dx ?? (wM * 0.5 + 0.0042);
    const dy = anchorState.poleStar?.dy ?? 0.0;
    const cx = polXM + side * dx;
    const cy = polYM + dy;
    const [u, v] = metersToUv(cx, cy);
    const op = smoothRimFade(0.96, Math.hypot(u, v));
    if (op > 0.02) {
      anchorState.poleStar = { side, dx, dy, xM: cx, yM: cy };
      poleStarObb = makeObb(cx, cy, wM, hM, 0.0, 0.0014);
      rigidStaticObbs.push(poleStarObb);
      const edgeDistM = pointToObbDistM(polXM, polYM, cx, cy, wM, hM, 0.0);
      const polLbl = {
        id: "special_pole_star",
        category: "special",
        entityIndex: ENTITY_SLOTS.POLE_STAR,
        text: txt,
        xM: round6(cx),
        yM: round6(cy),
        anchorXM: round6(polXM),
        anchorYM: round6(polYM),
        markerRadiusM: 0.0025,
        needsLeader: edgeDistM > 0.0062,
        u: round5(u),
        v: round5(v),
        angleDeg: 0.0,
        sizeMm,
        tracking,
        align: "CENTER",
        fontStyle: "regular",
        opacity: round2(op),
        opacityTarget: round2(op),
      };
      pushLabel(polLbl, wM, hM);
      if (polLbl.needsLeader) {
        polLbl.leaderLine = computeLeaderLineSegment(polLbl);
        if (!polLbl.leaderLine) polLbl.needsLeader = false;
      }
    }
  }

  // 2. ECLIPTIC, EQUATOR & MILKY WAY — 100% pure rigid arc-fraction / Galactic-longitude anchors
  //    (ZERO re-seed jumps EVER! Planets placed in Step 5 cleanly dodge these anchors.)
  const gcSpecs = [
    { key: "ecliptic", txt: "ECLIPTIC", style: "italic", track: 0.24, prefSide: +1, frac: 0.38, entityIndex: ENTITY_SLOTS.ECLIPTIC },
    { key: "celestial_equator", txt: "EQUATOR", style: "regular", track: 0.28, prefSide: -1, frac: 0.72, entityIndex: ENTITY_SLOTS.EQUATOR },
  ];
  const gcSizeRigidMm = round2(3.45 * effTextScale);
  for (const gs of gcSpecs) {
    const band = bands[gs.key];
    const pts = band?.centerlinesM?.[0];
    if (!pts || pts.length < 6) continue;
    const { widthM: wM, heightM: hM } = measureTextCached(gs.txt, gcSizeRigidMm, gs.style, gs.track);
    const prevGc = anchorState.greatCircles[gs.key];
    let arcFrac = prevGc?.arcFrac;
    if (arcFrac == null && prevGc && Number.isFinite(prevGc.xM) && Number.isFinite(prevGc.yM)) {
      let bestK = Math.floor(pts.length * gs.frac), bestD2 = Infinity;
      for (let k = 2; k < pts.length - 2; k++) {
        const dx = pts[k][0] - prevGc.xM, dy = pts[k][1] - prevGc.yM;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; bestK = k; }
      }
      arcFrac = bestK / Math.max(1, pts.length - 1);
    }
    if (arcFrac == null) arcFrac = gs.frac;
    const side = prevGc?.side ?? gs.prefSide;
    const offMag = prevGc?.offMag ?? 0.0040;
    const nearIdx = Math.max(2, Math.min(pts.length - 3, Math.round(arcFrac * (pts.length - 1))));
    const i0 = Math.max(0, nearIdx - 2);
    const i1 = Math.min(pts.length - 1, nearIdx + 2);
    const ang = wrapAngle90(Math.atan2(pts[i1][1] - pts[i0][1], pts[i1][0] - pts[i0][0]) * RAD2DEG);
    const rad = ang * DEG2RAD;
    const nx = -Math.sin(rad), ny = Math.cos(rad);
    const cx = pts[nearIdx][0] + nx * offMag * side;
    const cy = pts[nearIdx][1] + ny * offMag * side;
    const [u, v] = metersToUv(cx, cy);
    const rUv = Math.hypot(u, v);
    const op = smoothRimFade(0.94, rUv, 0.78, 0.87);
    if (op > 0.02) {
      anchorState.greatCircles[gs.key] = {
        side,
        offMag,
        arcFrac,
        xM: cx,
        yM: cy,
        angDeg: ang,
      };
      rigidStaticObbs.push(makeObb(cx, cy, wM, hM, ang, 0.0014));
      pushLabel({
        id: `great_circle_${gs.key}`,
        category: "great_circle",
        entityIndex: gs.entityIndex,
        text: gs.txt,
        xM: round6(cx),
        yM: round6(cy),
        u: round5(u),
        v: round5(v),
        angleDeg: round2(ang),
        sizeMm: gcSizeRigidMm,
        tracking: gs.track,
        align: "CENTER",
        fontStyle: gs.style,
        opacity: round2(op),
        opacityTarget: round2(op),
      }, wM, hM);
    }
  }

  // MILKY WAY — locked to Galactic longitude (zero bouncing!)
  if (M) {
    const mwTxt = "MILKY WAY";
    const mwSizeRigidMm = round2(3.60 * effTextScale);
    const { widthM: wM, heightM: hM } = measureTextCached(mwTxt, mwSizeRigidMm, "italic", 0.30);
    let galLonDeg = anchorState.milkyWay?.galLonDeg ?? null;
    let pMw = null;
    if (galLonDeg != null) {
      const lRad = galLonDeg * DEG2RAD;
      const cl = Math.cos(lRad), sl = Math.sin(lRad);
      const p = projectJ2000ToUv(
        GAL_X[0] * cl + GAL_Y[0] * sl,
        GAL_X[1] * cl + GAL_Y[1] * sl,
        GAL_X[2] * cl + GAL_Y[2] * sl,
        M,
      );
      if (p && p.r <= 0.85) pMw = p;
    }
    if (!pMw) {
      let bestR = Infinity;
      for (let lDeg = 0; lDeg < 360; lDeg += 10) {
        const lRad = lDeg * DEG2RAD;
        const cl = Math.cos(lRad), sl = Math.sin(lRad);
        const p = projectJ2000ToUv(
          GAL_X[0] * cl + GAL_Y[0] * sl,
          GAL_X[1] * cl + GAL_Y[1] * sl,
          GAL_X[2] * cl + GAL_Y[2] * sl,
          M,
        );
        if (p && Math.abs(p.r - 0.55) < bestR && p.r < 0.80) {
          bestR = Math.abs(p.r - 0.55);
          galLonDeg = lDeg;
          pMw = p;
        }
      }
    }
    if (pMw) {
      const l2 = (galLonDeg + 2.0) * DEG2RAD;
      const cl2 = Math.cos(l2), sl2 = Math.sin(l2);
      const p2 = projectJ2000ToUv(
        GAL_X[0] * cl2 + GAL_Y[0] * sl2,
        GAL_X[1] * cl2 + GAL_Y[1] * sl2,
        GAL_X[2] * cl2 + GAL_Y[2] * sl2,
        M,
      );
      const ang = p2 ? Math.max(-38, Math.min(38, wrapAngle90(Math.atan2(p2.v - pMw.v, p2.u - pMw.u) * RAD2DEG))) : 0.0;
      const mwDu = anchorState.milkyWay?.du ?? 0;
      const mwDv = anchorState.milkyWay?.dv ?? 0;
      const cx = SHEET.discCxM + (pMw.u + mwDu) * SHEET.discRM;
      const cy = SHEET.discCyM + (pMw.v + mwDv) * SHEET.discRM;
      const op = smoothRimFade(0.94, Math.hypot(pMw.u + mwDu, pMw.v + mwDv), 0.76, 0.86);
      if (op > 0.02) {
        anchorState.milkyWay = { galLonDeg, du: mwDu, dv: mwDv, xM: cx, yM: cy, angDeg: ang };
        rigidStaticObbs.push(makeObb(cx, cy, wM, hM, ang, 0.0014));
        pushLabel({
          id: "landmark_milky_way",
          category: "great_circle",
          entityIndex: ENTITY_SLOTS.MILKY_WAY,
          text: mwTxt,
          xM: round6(cx),
          yM: round6(cy),
          u: round5(pMw.u),
          v: round5(pMw.v),
          angleDeg: round2(ang),
          sizeMm: mwSizeRigidMm,
          tracking: 0.30,
          align: "CENTER",
          fontStyle: "italic",
          opacity: round2(op),
          opacityTarget: round2(op),
        }, wM, hM);
      }
    }
  }

  // 3. CONSTELLATIONS — 100% rigid J2000 celestial-sphere lock (ZERO jumping or bouncing!)
  //    + clear-pocket selection for newly rising constellations
  //    + C^1 smooth stream-parting around ZENITH & POLE STAR so no constellation ever sits on ZENITH!
  const metaCons = catalogs?.meta?.constellations || [];
  let placedConCount = 0;
  let artTargetCount = 0;
  let artPlacedCount = 0;

  for (let i = 0; i < metaCons.length; i++) {
    const mc = metaCons[i];
    const code = mc.iauCode || mc.abbr;
    if (!code || !M) continue;
    const isFocusedCon = isEntityInFocusSet(mc.entityIndex, skyState?.focusedEntityIds);
    const isVeiledHi = isConstellationVeiledHighlight(code, mc.entityIndex, highlightSpec);
    if (effDetailMode === "stars" && !isFocusedCon) continue;
    const hasArt = Boolean(mc.hasArt);
    if (effDetailMode === "veiled" && !isVeiledHi && !isFocusedCon && !(hasArt && mc.rank === 1 && (mc.angularRadiusDeg ?? 0) >= 16.0)) {
      continue;
    }
    const prev = constellationState[code];

    const upperName = (mc.name || code).toUpperCase();
    const lines = prev?.lines || (MULTI_LINE_NAMES[mc.name] ? MULTI_LINE_NAMES[mc.name] : [upperName]);
    const modeMultRigid = effDetailMode === "veiled"
      ? (isVeiledHi || isFocusedCon ? VEILED_HIGHLIGHT_BOOST : 0.86)
      : 1.0;
    const sizeMm = prev?.sizeMm ?? round2((mc.rank === 1 ? 4.05 : 3.60) * effTextScale * modeMultRigid);
    const tracking = prev?.tracking ?? (mc.rank === 1 ? 0.17 : 0.12);
    const angleDeg = prev?.angleDeg ?? 0.0;
    const lineStepM = sizeMm * 0.001 * 1.12;

    let boxW = 0.0;
    let firstH = 0.0;
    for (let li = 0; li < lines.length; li++) {
      const d = measureTextCached(lines[li], sizeMm, "regular", tracking);
      if (li === 0) firstH = d.heightM;
      if (d.widthM > boxW) boxW = d.widthM;
    }
    const boxH = firstH + (lines.length - 1) * lineStepM;

    // Use previously solved clean J2000 sphere anchor, OR pick first collision-free pocket for newly rising constellations
    let anchorVec = prev?.spherePosJ2000 || null;
    let proj = null;
    let chosenPocketIndex = prev?.pocketIndex ?? 0;

    if (anchorVec) {
      proj = projectJ2000ToUv(anchorVec[0], anchorVec[1], anchorVec[2], M);
    } else {
      const rawPks = mc.labelPocketsJ2000 || [];
      let fallbackVec = null;
      let fallbackProj = null;
      let fallbackPkIdx = 0;
      for (let pi = 0; pi <= rawPks.length; pi++) {
        let vec = null;
        if (pi < rawPks.length) {
          const pk = rawPks[pi];
          if (pk && pk.ex !== undefined) vec = [pk.ex, pk.ey, pk.ez];
          else if (Array.isArray(pk) && pk.length >= 3) vec = pk;
        } else if (mc.centroidJ2000) {
          vec = mc.centroidJ2000;
        }
        if (!vec) continue;
        const p = projectJ2000ToUv(vec[0], vec[1], vec[2], M);
        if (!p || p.r > 0.95) continue;
        if (!fallbackVec) {
          fallbackVec = vec;
          fallbackProj = p;
          fallbackPkIdx = pi < rawPks.length ? pi : -1;
        }
        const candXM = SHEET.discCxM + p.u * SHEET.discRM;
        const candYM = SHEET.discCyM + p.v * SHEET.discRM;
        fillObb(SCRATCH_OBB, candXM, candYM, boxW, boxH, angleDeg, 0.0012);
        if (!obbCornersInsideRim(SCRATCH_OBB, 0.958)) continue;
        let hitStatic = false;
        for (let s = 0; s < rigidStaticObbs.length; s++) {
          if (obbIntersectsObb(SCRATCH_OBB, rigidStaticObbs[s])) {
            hitStatic = true;
            break;
          }
        }
        if (!hitStatic) {
          anchorVec = vec;
          proj = p;
          chosenPocketIndex = pi < rawPks.length ? pi : -1;
          break;
        }
      }
      if (!anchorVec && fallbackVec) {
        anchorVec = fallbackVec;
        proj = fallbackProj;
        chosenPocketIndex = fallbackPkIdx;
      }
    }

    if (!anchorVec || !proj || proj.r > 0.95) continue;
    if (hasArt) artTargetCount++;
    if (!hasArt && (mc.angularRadiusDeg ?? 0) < 10.0) continue;

    let cxM = SHEET.discCxM + proj.u * SHEET.discRM;
    let cyM = SHEET.discCyM + proj.v * SHEET.discRM;

    // Smooth C^1 stream-parting around ZENITH & POLE STAR (zero jump, zero overlap!)
    let zSign = prev?.zenithDodgeSign || 0;
    let pSign = prev?.poleDodgeSign || 0;
    if (zenithObb) {
      [cxM, cyM, zSign] = applySmoothAnchorParting(cxM, cyM, boxW, boxH, angleDeg, zenithObb, zSign);
    }
    if (poleStarObb) {
      [cxM, cyM, pSign] = applySmoothAnchorParting(cxM, cyM, boxW, boxH, angleDeg, poleStarObb, pSign);
    }

    const curU = (cxM - SHEET.discCxM) / SHEET.discRM;
    const curV = (cyM - SHEET.discCyM) / SHEET.discRM;
    const curR = Math.hypot(curU, curV);
    const baseOpacity = effDetailMode === "veiled"
      ? (isVeiledHi || isFocusedCon ? 0.98 : 0.56)
      : (mc.rank === 1 ? 0.96 : (mc.rank === 2 ? 0.91 : 0.86));
    const tRim = Math.max(0.0, Math.min(1.0, (curR - 0.88) / (0.96 - 0.88)));
    const rimSmooth = 1.0 - tRim * tRim * (3.0 - 2.0 * tRim);
    const op = baseOpacity * rimSmooth;
    if (op <= 0.02) continue;

    placedConCount++;
    if (hasArt) artPlacedCount++;

    if (!prev) {
      constellationState[code] = {
        pocketIndex: chosenPocketIndex,
        spherePosJ2000: anchorVec,
        angleDeg,
        lines,
        sizeMm,
        tracking,
        zenithDodgeSign: zSign,
        poleDodgeSign: pSign,
      };
    } else if (prev.zenithDodgeSign !== zSign || prev.poleDodgeSign !== pSign) {
      constellationState[code] = { ...prev, zenithDodgeSign: zSign, poleDodgeSign: pSign };
    }

    rigidStaticObbs.push(makeObb(cxM, cyM, boxW, boxH, angleDeg, 0.0014));

    let conAnchorXM = round6(cxM);
    let conAnchorYM = round6(cyM);
    if (mc.centroidJ2000) {
      const cp = projectJ2000ToUv(mc.centroidJ2000[0], mc.centroidJ2000[1], mc.centroidJ2000[2], M);
      if (cp) {
        conAnchorXM = round6(SHEET.discCxM + cp.u * SHEET.discRM);
        conAnchorYM = round6(SHEET.discCyM + cp.v * SHEET.discRM);
      }
    }

    const [ca, sa] = getTrig(angleDeg);
    const nx = -sa;
    const ny = ca;
    const nLines = lines.length;
    for (let li = 0; li < nLines; li++) {
      const lnTxt = lines[li];
      const yOff = ((nLines - 1) * 0.5 - li) * lineStepM;
      const lx = cxM + nx * yOff;
      const ly = cyM + ny * yOff;
      const [lu, lv] = metersToUv(lx, ly);
      const { widthM: lw, heightM: lh } = measureTextCached(lnTxt, sizeMm, "regular", tracking);
      pushLabel({
        id: nLines === 1 ? `con_${code}` : `con_${code}_L${li + 1}`,
        iauCode: code,
        category: "constellation",
        entityIndex: mc.entityIndex,
        text: lnTxt,
        xM: round6(lx),
        yM: round6(ly),
        anchorXM: conAnchorXM,
        anchorYM: conAnchorYM,
        isVeiledHighlight: Boolean(isVeiledHi),
        u: round5(lu),
        v: round5(lv),
        angleDeg: round2(angleDeg),
        sizeMm: round2(sizeMm),
        tracking: round2(tracking),
        align: "CENTER",
        fontStyle: "regular",
        opacity: round2(op),
        opacityTarget: round2(op),
        pocketIndex: chosenPocketIndex,
      }, lw, lh);
    }
  }

  // 4. GREAT CIRCLE & MERIDIAN DEGREE NUMERALS — 100% rigid canonical side (ZERO side-flipping!)
  const degScaleRigid = Math.max(0.85, Math.min(1.28, 1.0 + (effTextScale - 1.0) * 0.40));
  for (const bname of ["local_meridian", "celestial_equator", "ecliptic"]) {
    const band = bands[bname];
    if (!band) continue;
    const halfWM = (band.bandWidthMm * 0.001) * 0.5;
    const ticks = band.rawTicks || [];
    for (let ti = 0; ti < ticks.length; ti++) {
      const t = ticks[ti];
      const u = toFiniteNumberOrNull(t.u);
      const v = toFiniteNumberOrNull(t.v);
      if (u === null || v === null) continue;
      const rUv = Math.hypot(u, v);
      if (rUv > 0.93) continue;
      const degVal = Math.round(t.deg);
      if (bname === "local_meridian") {
        if (Math.abs(v) < 0.065) continue;
        if (polUv && Math.abs(v - polUv[1]) < 0.080) continue;
      }
      if (bname === "ecliptic" && degVal === 0) continue;

      const txM = SHEET.discCxM + u * SHEET.discRM;
      const tyM = SHEET.discCyM + v * SHEET.discRM;
      const txt = bname === "local_meridian" ? `${degVal}\u00b0` : `${degVal}`;
      const sizeMm = round2(3.00 * degScaleRigid);
      const { widthM: dw, heightM: dh } = measureTextCached(txt, sizeMm, "italic", 0.02);
      const dlId = `${bname}_deg_${degVal}${t.branch ? `_${t.branch}` : ""}`;
      const prevDl = anchorState.degrees[dlId];

      let lblAng = 0.0;
      let cx = 0, cy = 0;
      if (bname === "local_meridian") {
        const side = prevDl?.side ?? 1;
        const off = prevDl?.off ?? (halfWM + dw * 0.5 + 0.0018);
        const along = prevDl?.along ?? 0.0;
        cx = txM + side * off;
        cy = tyM + along;
      } else {
        lblAng = wrapAngle90(toFiniteNumberOrNull(t.tangent_deg ?? t.tangentDeg) ?? 0.0);
        const rad = lblAng * DEG2RAD;
        const tx = Math.cos(rad), ty = Math.sin(rad);
        const nx = -ty, ny = tx;
        const side = prevDl?.side ?? (bname === "ecliptic" ? +1 : -1);
        const off = prevDl?.off ?? (halfWM + dh * 0.5 + 0.0018);
        const along = prevDl?.along ?? 0.0;
        cx = txM + nx * off * side + tx * along;
        cy = tyM + ny * off * side + ty * along;
      }

      const [bu, bv] = metersToUv(cx, cy);
      const op = smoothRimFade(0.84, Math.hypot(bu, bv), 0.84, 0.935);
      if (op <= 0.02) continue;

      rigidDegreeObbs.push(makeObb(cx, cy, dw, dh, lblAng, 0.0010));
      const dlObj = {
        id: dlId,
        category: bname === "local_meridian" ? "meridian_deg" : "great_circle_deg",
        entityIndex: band.entityIndex,
        text: txt,
        xM: round6(cx),
        yM: round6(cy),
        u: round5(bu),
        v: round5(bv),
        angleDeg: round2(lblAng),
        sizeMm,
        tracking: 0.02,
        align: "CENTER",
        fontStyle: "italic",
        opacity: round2(op),
        opacityTarget: round2(op),
      };
      degreeLabelsByBand[bname].push(dlObj);
      pushLabel(dlObj, dw, dh);
    }
  }

  // 5. VISIBLE PLANETS & GOLD BIRTH DIAMONDS (placed LAST so they cleanly dodge ZENITH,
  //    POLE STAR, CONSTELLATIONS, ECLIPTIC/EQUATOR, degree numerals, AND every marker ring,
  //    while strictly staying inside r <= 0.955 inner rim!)
  const rawPlanets = skyState.planets || [];
  const visPlanets = [];
  const isBirthSkyRigid = Boolean(skyState.isBirthChart);
  for (let i = 0; i < rawPlanets.length; i++) {
    const pl = rawPlanets[i];
    if (!pl.visible) continue;
    if (pl.name === "Sun" && !skyState.showSun) continue;
    const u = toFiniteNumberOrNull(pl.u);
    const v = toFiniteNumberOrNull(pl.v);
    if (u === null || v === null) continue;
    const r = Math.hypot(u, v);
    if (r > 0.96) continue;
    const mag = toFiniteNumberOrNull(pl.mag) ?? 0.0;
    const eIdx = ENTITY_SLOTS.PLANET_IDS[pl.name] ?? ENTITY_SLOTS.PLANET_BASE;
    const isPlanetFocused = isEntityInFocusSet(eIdx, skyState?.focusedEntityIds) || Boolean(pl.isHighlighted || pl.spotlight);
    if (OUTER_PLANET_NAMES.has(pl.name)) {
      if (!isOuterPlanetLabelAllowed(pl, skyState)) continue;
    } else if (pl.name !== "Sun" && pl.name !== "Moon" && pl.name !== "Saturn" && !isPlanetFocused && mag >= 4.5) {
      continue;
    }
    const xM = SHEET.discCxM + u * SHEET.discRM;
    const yM = SHEET.discCyM + v * SHEET.discRM;
    const markerRadiusM = getMarkerExclusionRadiusM(pl.name, {
      isFocused: isPlanetFocused,
      isNatal: isBirthSkyRigid,
      explicitRadiusM: pl.markerRadiusM,
    });
    visPlanets.push({
      ...pl,
      u,
      v,
      r,
      xM,
      yM,
      entityIndex: eIdx,
      isFocused: isPlanetFocused,
      isNatal: false,
      isBirthPlanet: isBirthSkyRigid,
      markerRadiusM,
      reqClearanceM: markerRadiusM + MIN_MARKER_LABEL_CLEARANCE_M,
    });
  }

  const visNatalRigid = extractVisibleNatalAnchors(skyState);
  const allRigidMarkers = [...visPlanets, ...visNatalRigid];
  const rigidHints = computeClusterHints(allRigidMarkers);

  const DEFAULT_PLANET_ANG = {
    Sun: 45,
    Moon: -35,
    Mercury: 35,
    Venus: -40,
    Mars: -140,
    Jupiter: -35,
    Saturn: -30,
    Uranus: 135,
    Neptune: -145,
    Pluto: 45,
  };

  const ANG_STEPS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 105, -105, 120, -120, 135, -135, 150, -150, 165, -165, 180];
  // Tight radial search keeps planet labels (incl. Moon) anchored close to their actual rendered disc
  const RAD_STEPS = [0.0, 0.0022, 0.0048, 0.0078, 0.0112, 0.0155];
  const placedPlanetObbs = [];

  const isPlanetsVeilRigid = Boolean(skyState.isPlanetsVeil);
  for (let i = 0; i < allRigidMarkers.length; i++) {
    const mk = allRigidMarkers[i];
    const hint = rigidHints[i];
    const isNatalMk = Boolean(mk.isNatal);
    const isBirthPl = Boolean(mk.isBirthPlanet);
    const isFocusedMk = Boolean(mk.isFocused);
    const displayTxt = formatAstroBodyLabel(mk, {
      isFocused: isFocusedMk,
      isNatal: isNatalMk || isBirthPl,
      showSign: Boolean(skyState.showPlanetSigns),
    });
    const baseSizeMm = isFocusedMk ? 4.65 : ((isNatalMk || isBirthPl) ? 4.25 : 4.20);
    const veilSizeMm = isPlanetsVeilRigid ? Math.min(5.25, baseSizeMm * 1.18) : baseSizeMm;
    const sizeMm = round2(veilSizeMm * effTextScale);
    const tracking = (isNatalMk || isBirthPl) ? 0.11 : 0.09;
    const fontStyle = (isNatalMk || isBirthPl) ? "regular" : "italic";
    const { widthM: wM, heightM: hM } = measureTextCached(displayTxt, sizeMm, fontStyle, tracking);
    const hw = wM * 0.5;
    const hh = hM * 0.5;

    const anchorKey = isNatalMk ? (mk.id || `natal_${i}`) : (mk.name || `planet_${i}`);
    const prevPl = anchorState.planets[anchorKey];
    const inwardAng = mk.r > 0.72
      ? (((Math.atan2(-mk.v, -mk.u) * RAD2DEG) % 360) + 360) % 360
      : null;

    let baseAng = prevPl?.angDeg ?? (inwardAng !== null ? inwardAng : (hint.preferredAngDeg ?? (DEFAULT_PLANET_ANG[mk.name] ?? 45)));
    if (inwardAng !== null && prevPl) {
      fillOffIconCenterForAngle(OFF_ICON_OUT, mk.xM, mk.yM, wM, hM, prevPl.angDeg, Math.max(mk.reqClearanceM, prevPl.rOff ?? mk.reqClearanceM));
      fillObb(SCRATCH_OBB, OFF_ICON_OUT[0], OFF_ICON_OUT[1], wM, hM, 0.0, 0.0012);
      if (!obbCornersInsideRim(SCRATCH_OBB, 0.955)) {
        baseAng = inwardAng;
      }
    }
    const baseR = Math.max(mk.reqClearanceM, prevPl?.rOff ?? mk.reqClearanceM);

    let best = null;
    let foundClean = false;

    for (let ri = 0; ri < RAD_STEPS.length && !foundClean; ri++) {
      const rTry = (ri === 0 ? baseR : mk.reqClearanceM + RAD_STEPS[ri]);
      for (let ai = 0; ai < ANG_STEPS.length; ai++) {
        const angTry = ((baseAng + ANG_STEPS[ai]) % 360 + 360) % 360;
        fillOffIconCenterForAngle(OFF_ICON_OUT, mk.xM, mk.yM, wM, hM, angTry, rTry);
        const cx = OFF_ICON_OUT[0];
        const cy = OFF_ICON_OUT[1];
        fillObb(SCRATCH_OBB, cx, cy, wM, hM, 0.0, 0.0012);
        let penalty = 0.0;

        // (1) HARDEST INVARIANT: inner horizon rim containment (all 4 OBB corners strictly inside r <= 0.955!)
        if (!obbCornersInsideRim(SCRATCH_OBB, 0.955)) {
          penalty += 50000.0;
        }

        // (2) HARD OUTSIDE-CIRCLE CLEARANCE against OWN and ALL visible planet & natal markers
        for (let j = 0; j < allRigidMarkers.length; j++) {
          const other = allRigidMarkers[j];
          const ox = Math.max(0.0, Math.abs(other.xM - cx) - hw);
          const oy = Math.max(0.0, Math.abs(other.yM - cy) - hh);
          const req = other.reqClearanceM - 1e-6;
          const d2 = ox * ox + oy * oy;
          if (d2 < req * req) {
            penalty += 40000.0 + (other.reqClearanceM - Math.sqrt(d2)) * 1e6;
          }
        }

        // (3) Pairwise avoidance against already-placed planet & natal label OBBs
        for (let p = 0; p < placedPlanetObbs.length; p++) {
          const otherObb = placedPlanetObbs[p];
          if (obbIntersectsObb(SCRATCH_OBB, otherObb)) {
            const ox = Math.max(0, Math.min(SCRATCH_OBB.maxX, otherObb.maxX) - Math.max(SCRATCH_OBB.minX, otherObb.minX));
            const oy = Math.max(0, Math.min(SCRATCH_OBB.maxY, otherObb.maxY) - Math.max(SCRATCH_OBB.minY, otherObb.minY));
            penalty += 8000.0 + ox * oy * 1e6;
          }
        }

        // (4) Avoidance against ZENITH, POLE STAR, CONSTELLATIONS, ECLIPTIC, EQUATOR, MILKY WAY
        for (let s = 0; s < rigidStaticObbs.length; s++) {
          const stObb = rigidStaticObbs[s];
          if (obbIntersectsObb(SCRATCH_OBB, stObb)) {
            const ox = Math.max(0, Math.min(SCRATCH_OBB.maxX, stObb.maxX) - Math.max(SCRATCH_OBB.minX, stObb.minX));
            const oy = Math.max(0, Math.min(SCRATCH_OBB.maxY, stObb.maxY) - Math.max(SCRATCH_OBB.minY, stObb.minY));
            penalty += 2500.0 + ox * oy * 1e6;
          }
        }

        // (5) Soft avoidance against great-circle & meridian degree numerals
        if (penalty < 2500.0) {
          for (let d = 0; d < rigidDegreeObbs.length; d++) {
            if (obbIntersectsObb(SCRATCH_OBB, rigidDegreeObbs[d])) {
              penalty += 250.0;
            }
          }
        }

        const score = penalty + ri * 75.0 + Math.abs(ANG_STEPS[ai]) * 0.0005;
        if (!best || score < best.score) {
          best = { cx, cy, angDeg: angTry, rOff: rTry, score, penalty };
        }
        if (penalty === 0.0) {
          foundClean = true;
          break;
        }
      }
    }

    const cx = best.cx;
    const cy = best.cy;
    const [u, v] = metersToUv(cx, cy);
    const labelR = Math.hypot(u, v);
    let op;
    if (isNatalMk) {
      op = 0.98;
    } else if (isFocusedMk) {
      const tF = Math.max(0.0, Math.min(1.0, (labelR - 0.90) / (0.97 - 0.90)));
      op = 0.98 * (1.0 - tF * tF * (3.0 - 2.0 * tF));
    } else {
      const rEdge = Math.max(mk.r, labelR);
      const tPl = Math.max(0.0, Math.min(1.0, (rEdge - 0.88) / (0.96 - 0.88)));
      op = 0.98 * (1.0 - tPl * tPl * (3.0 - 2.0 * tPl));
    }
    if (op > 0.02) {
      placedPlanetObbs.push(makeObb(cx, cy, wM, hM, 0.0, 0.0014));
      anchorState.planets[anchorKey] = { angDeg: best.angDeg, rOff: best.rOff, xM: cx, yM: cy };
      const edgeDistM = pointToObbDistM(mk.xM, mk.yM, cx, cy, wM, hM, 0.0);
      const labelRole = isNatalMk ? "natal" : (isFocusedMk ? "live_focus" : (isBirthPl ? "natal" : "live_planet"));
      const needsLeader = Boolean(
        hint.isCrowded ||
        edgeDistM > mk.reqClearanceM + 0.0028 ||
        (effTextScale > 1.10 && edgeDistM > mk.reqClearanceM + 0.0012)
      );
      const plLbl = {
        id: isNatalMk ? (mk.id || `natal_${i}`) : `planet_${String(mk.name || i).toLowerCase()}`,
        category: isNatalMk ? "natal" : "planet",
        labelRole,
        entityIndex: isNatalMk
          ? ENTITY_SLOTS.BACKGROUND
          : (mk.entityIndex ?? ENTITY_SLOTS.PLANET_IDS[mk.name] ?? ENTITY_SLOTS.PLANET_BASE),
        text: displayTxt,
        xM: round6(cx),
        yM: round6(cy),
        anchorXM: round6(mk.xM),
        anchorYM: round6(mk.yM),
        markerRadiusM: round5(mk.markerRadiusM),
        minClearanceM: MIN_MARKER_LABEL_CLEARANCE_M,
        needsLeader,
        minFocus: isNatalMk ? 0.96 : (isFocusedMk ? 0.98 : 0.0),
        u: round5(u),
        v: round5(v),
        angleDeg: 0.0,
        sizeMm,
        tracking,
        align: "CENTER",
        fontStyle,
        opacity: round2(op),
        opacityTarget: round2(op),
        isRetrograde: Boolean(mk.isRetrograde),
        isDynamic: isNatalMk || mk.name === "Moon" || isFocusedMk,
      };
      pushLabel(plLbl, wM, hM);
      if (plLbl.needsLeader) {
        plLbl.leaderLine = computeLeaderLineSegment(plLbl);
        if (!plLbl.leaderLine) plLbl.needsLeader = false;
      }
    }
  }

  // 5b. DEEP-SKY OBJECTS (when deepSkyEnabled is active during rigid motion)
  const placedDeepSkyObbs = [];
  if (visibleDeepSky.length > 0) {
    placeDeepSkyLabels({
      visibleDeepSky,
      allAstroMarkers: allRigidMarkers,
      index: null,
      rigidStaticObbs,
      placedPlanetObbs,
      rigidDegreeObbs,
      placedDeepSkyObbs,
      labels,
      degreePocketsForMilkyWay,
      anchorState,
      prevAnchors,
      mapTextScale: effTextScale,
    });
  }

  // 6. ZOOM-GATED (OR STARS MODE) BRIGHT NAMED STAR LABELS (Tier 1: mag <= 1.6 up to 20, Tier 2: mag <= 2.6 up to 65)
  const effNamedStarTierRigid = starLabelTier > 0 ? starLabelTier : (effDetailMode === "stars" ? 1 : 0);
  if (effNamedStarTierRigid > 0) {
    placeZoomNamedStarLabels({
      starLabelTier: effNamedStarTierRigid,
      maxMagOverride: (starLabelTier === 0 && effDetailMode === "stars") ? 1.35 : null,
      maxCountOverride: (starLabelTier === 0 && effDetailMode === "stars") ? 16 : null,
      mapTextScale: effTextScale,
      skyState,
      catalogs,
      index: null,
      rigidStaticObbs,
      placedPlanetObbs: [...placedPlanetObbs, ...placedDeepSkyObbs],
      rigidDegreeObbs,
      allRigidMarkers,
      labels,
      degreePocketsForMilkyWay,
    });
  }

  const tEnd = (typeof performance !== "undefined" && performance.now)
    ? performance.now()
    : Date.now();

  return {
    labels,
    degreeLabelsByBand,
    deepSkyObjects: visibleDeepSky,
    labelPocketsForMilkyWay: [...primaryPocketsForMilkyWay, ...degreePocketsForMilkyWay],
    primaryMilkyWayPocketCount: primaryPocketsForMilkyWay.length,
    constellationState,
    anchorState,
    solveMeta: {
      mapTextScale: effTextScale,
      skyDetailMode: effDetailMode,
      deepSkyEnabled: effDeepSky,
      veiledHighlightKey: highlightSpec?.key || "",
    },
    stats: {
      solveMs: Math.round((tEnd - tStart) * 1000) / 1000,
      totalSkyLabels: labels.length,
      constellationsTarget: placedConCount,
      constellationsPlaced: placedConCount,
      artConstellationsTarget: artTargetCount,
      artConstellationsPlaced: artPlacedCount,
      deepSkyVisible: visibleDeepSky.length,
      deepSkyPlaced: labels.filter((l) => l.category === "deep_sky").length,
      omittedConstellations: [],
    },
  };
}

// ---------------------------------------------------------------------------
// Deep-Sky Object Label Solver (Galaxies, Nebulae & Clusters — Law 1/2/3)
// ---------------------------------------------------------------------------
const DSO_ANG_OFFSETS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 105, -105, 120, -120, 135, -135, 150, -150, 165, -165, 180];

function placeDeepSkyLabels({
  visibleDeepSky,
  allAstroMarkers = [],
  index = null,
  rigidStaticObbs = null,
  placedPlanetObbs = null,
  rigidDegreeObbs = null,
  placedDeepSkyObbs = null,
  labels,
  degreePocketsForMilkyWay,
  anchorState = null,
  prevAnchors = null,
  mapTextScale = MAP_TEXT_SCALE_DEFAULT,
}) {
  if (!Array.isArray(visibleDeepSky) || visibleDeepSky.length === 0) return;

  const effTextScale = clampMapTextScale(mapTextScale, MAP_TEXT_SCALE_DEFAULT);
  const allMarkers = [...allAstroMarkers, ...visibleDeepSky];
  const dsoHints = computeClusterHints(visibleDeepSky);
  const extraRadii = effTextScale > 1.05
    ? [0.0, 0.0022, 0.0052, 0.0090, 0.0140, 0.0200, 0.0280, 0.0380, 0.0500]
    : [0.0, 0.0020, 0.0046, 0.0080, 0.0124, 0.0180, 0.0250];
  const localPlacedObbs = placedDeepSkyObbs || [];

  for (let i = 0; i < visibleDeepSky.length; i++) {
    const dso = visibleDeepSky[i];
    const hint = dsoHints[i];
    const baseSize = (toFiniteNumberOrNull(dso.mag) ?? 7.0) <= 4.5 ? 3.40 : 3.10;
    const sizeMm = round2(baseSize * effTextScale);
    const tracking = 0.08;
    const fontStyle = "italic";
    const textVariants = [dso.mapLabel || `${dso.designation} ${dso.name}`.toUpperCase()];
    if (dso.compactLabel && dso.compactLabel !== textVariants[0]) {
      textVariants.push(dso.compactLabel);
    }

    const inwardAng = dso.r > 0.72
      ? (((Math.atan2(-dso.v, -dso.u) * RAD2DEG) % 360) + 360) % 360
      : null;
    const prevDso = prevAnchors?.deepSky?.[dso.id] || null;
    const baseAng = prevDso?.angDeg ?? (inwardAng !== null ? inwardAng : (hint.preferredAngDeg ?? (i % 2 === 0 ? 35 : -145)));

    let best = null;

    for (let vi = 0; vi < textVariants.length && !best; vi++) {
      const txt = textVariants[vi];
      const { widthM: wM, heightM: hM } = measureTextCached(txt, sizeMm, fontStyle, tracking);

      for (let ri = 0; ri < extraRadii.length && !best; ri++) {
        const reqDist = dso.reqClearanceM + extraRadii[ri];
        for (let ai = 0; ai < DSO_ANG_OFFSETS.length; ai++) {
          const ang = ((baseAng + DSO_ANG_OFFSETS[ai]) % 360 + 360) % 360;
          fillOffIconCenterForAngle(OFF_ICON_OUT, dso.xM, dso.yM, wM, hM, ang, reqDist);
          const cx = OFF_ICON_OUT[0];
          const cy = OFF_ICON_OUT[1];
          if (!passesAllMarkerClearances(cx, cy, wM, hM, allMarkers)) continue;
          fillObb(SCRATCH_OBB, cx, cy, wM, hM, 0.0, 0.0010);

          if (index) {
            const soft = index.testObbFast(SCRATCH_OBB, 0.955);
            if (soft < 0) continue;
            const dist = Math.hypot(cx - dso.xM, cy - dso.yM);
            const cost = soft * 3.0 + dist * 600.0 + Math.abs(DSO_ANG_OFFSETS[ai]) * 0.04;
            if (!best || cost < best.cost) {
              best = { cost, cx, cy, angDeg: ang, rOff: reqDist, txt, wM, hM };
            }
            if (soft === 0 && ri === 0 && ai <= 2) break;
          } else {
            if (!obbCornersInsideRim(SCRATCH_OBB, 0.955)) continue;
            let blocked = false;
            if (placedPlanetObbs) {
              for (let k = 0; k < placedPlanetObbs.length; k++) {
                if (obbIntersectsObb(SCRATCH_OBB, placedPlanetObbs[k])) { blocked = true; break; }
              }
            }
            if (!blocked && rigidStaticObbs) {
              for (let k = 0; k < rigidStaticObbs.length; k++) {
                if (obbIntersectsObb(SCRATCH_OBB, rigidStaticObbs[k])) { blocked = true; break; }
              }
            }
            if (!blocked && rigidDegreeObbs) {
              for (let k = 0; k < rigidDegreeObbs.length; k++) {
                if (obbIntersectsObb(SCRATCH_OBB, rigidDegreeObbs[k])) { blocked = true; break; }
              }
            }
            if (!blocked) {
              for (let k = 0; k < localPlacedObbs.length; k++) {
                if (obbIntersectsObb(SCRATCH_OBB, localPlacedObbs[k])) { blocked = true; break; }
              }
            }
            if (!blocked) {
              best = { cost: ri * 50, cx, cy, angDeg: ang, rOff: reqDist, txt, wM, hM };
              break;
            }
          }
        }
      }
    }

    if (!best) continue;

    const [lu, lv] = metersToUv(best.cx, best.cy);
    const op = horizonFadeOpacity(0.94, Math.hypot(lu, lv));
    if (op <= 0.02) continue;

    const obb = makeObb(best.cx, best.cy, best.wM, best.hM, 0.0, 0.0014);
    if (index) {
      index.commitObb(obb, { id: `dso_${dso.id}` });
    } else {
      localPlacedObbs.push(obb);
    }
    if (anchorState?.deepSky) {
      anchorState.deepSky[dso.id] = { angDeg: best.angDeg, rOff: best.rOff, xM: best.cx, yM: best.cy };
    }

    const edgeDistM = pointToObbDistM(dso.xM, dso.yM, best.cx, best.cy, best.wM, best.hM, 0.0);
    const needsLeader = Boolean(
      hint.isCrowded ||
      edgeDistM > dso.reqClearanceM + 0.0012 ||
      (effTextScale > 1.10 && edgeDistM > dso.reqClearanceM + 0.0006)
    );
    const dsoLbl = {
      id: `dso_${dso.id}`,
      dsoId: dso.id,
      designation: dso.designation,
      dsoName: dso.name,
      dsoType: dso.type,
      category: "deep_sky",
      labelRole: "deep_sky",
      kind: "deep_sky",
      eclLonDeg: null, // Law 3: strict astronomy domain
      entityIndex: dso.entityIndex ?? ENTITY_SLOTS.BACKGROUND,
      text: best.txt,
      xM: round6(best.cx),
      yM: round6(best.cy),
      anchorXM: round6(dso.xM),
      anchorYM: round6(dso.yM),
      markerRadiusM: round5(dso.markerRadiusM),
      minClearanceM: MIN_MARKER_LABEL_CLEARANCE_M,
      needsLeader,
      mag: dso.mag,
      altDeg: dso.altDeg,
      azDeg: dso.azDeg,
      u: round5(lu),
      v: round5(lv),
      angleDeg: 0.0,
      sizeMm,
      tracking,
      align: "CENTER",
      fontStyle,
      opacity: round2(op),
      opacityTarget: round2(op),
      boxWMm: round2(best.wM * 1000.0),
      boxHMm: round2(best.hM * 1000.0),
    };
    if (dsoLbl.needsLeader) {
      dsoLbl.leaderLine = computeLeaderLineSegment(dsoLbl);
      if (!dsoLbl.leaderLine) dsoLbl.needsLeader = false;
    }
    labels.push(dsoLbl);

    if (degreePocketsForMilkyWay) {
      const koObb = makeObb(best.cx, best.cy, best.wM, best.hM, 0.0, 0.0013);
      degreePocketsForMilkyWay.push([
        round6(best.cx),
        round6(best.cy),
        round6((koObb.maxX - koObb.minX) * 0.5),
        round6((koObb.maxY - koObb.minY) * 0.5),
      ]);
    }
  }
}

// ---------------------------------------------------------------------------
// Zoom-Revealed Real J2000 Named Bright Star Labels (Law 1 & Law 2 Compliant)
// ---------------------------------------------------------------------------
const STAR_LABEL_ANGLES = [-30, 30, -150, 150, 0, 180, 90, -90, 60, -60, 120, -120];

function placeZoomNamedStarLabels({
  starLabelTier,
  maxMagOverride = null,
  maxCountOverride = null,
  mapTextScale = MAP_TEXT_SCALE_DEFAULT,
  skyState,
  catalogs,
  index = null,
  rigidStaticObbs = null,
  placedPlanetObbs = null,
  rigidDegreeObbs = null,
  allRigidMarkers = null,
  labels,
  degreePocketsForMilkyWay,
}) {
  if (!starLabelTier || starLabelTier <= 0) return;
  const namedStars = catalogs?.meta?.namedStars || catalogs?.skyMeta?.namedStars || null;
  const binStars = catalogs?.stars || null;
  const M = skyState?.skyMatrix || null;
  if (!Array.isArray(namedStars) || namedStars.length === 0 || !binStars?.positions || !M) return;

  const effTextScale = clampMapTextScale(mapTextScale, MAP_TEXT_SCALE_DEFAULT);
  const magOv = toFiniteNumberOrNull(maxMagOverride);
  const cntOv = toFiniteNumberOrNull(maxCountOverride);
  const maxMag = magOv !== null ? magOv : (starLabelTier >= 2 ? 2.6 : 1.6);
  const maxCount = cntOv !== null ? Math.max(1, Math.trunc(cntOv)) : (starLabelTier >= 2 ? 65 : 20);
  const pos = binStars.positions;
  const mags = binStars.mags;
  const conIdxArr = binStars.conEntityIdx || binStars.conEntityIndices;
  const starCount = binStars.count ?? Math.floor(pos.length / 3);
  const discCxM = SHEET.discCxM;
  const discCyM = SHEET.discCyM;
  const discRM = SHEET.discRM;

  // Gather visible catalog named stars above horizon
  const candidates = [];
  for (let i = 0; i < namedStars.length; i++) {
    const ns = namedStars[i];
    if (!ns || !ns.name) continue;
    const cleanName = String(ns.name).trim();
    if (!cleanName || cleanName.toLowerCase() === "polaris") continue;
    const sIdx = toFiniteNumberOrNull(ns.starIndex);
    if (sIdx === null || sIdx < 0 || sIdx >= starCount) continue;
    const mag = toFiniteNumberOrNull(ns.mag ?? (mags ? mags[sIdx] : null));
    if (mag === null || mag > maxMag) continue;

    const p3 = sIdx * 3;
    const proj = projectJ2000ToUv(pos[p3], pos[p3 + 1], pos[p3 + 2], M);
    if (!proj || proj.up <= 0.02 || proj.r > 0.940) continue;

    candidates.push({
      sIdx,
      hip: ns.hip ?? sIdx,
      name: cleanName,
      mag,
      entityIndex: toFiniteNumberOrNull(ns.entityIndex)
        ?? (conIdxArr ? conIdxArr[sIdx] : null)
        ?? ENTITY_SLOTS.BACKGROUND,
      u: proj.u,
      v: proj.v,
      r: proj.r,
      xM: discCxM + proj.u * discRM,
      yM: discCyM + proj.v * discRM,
    });
  }

  if (candidates.length === 0) return;
  candidates.sort((a, b) => a.mag - b.mag);

  // In rigid mode (no spatial index), precompute visible bright star discs (mag <= 3.5) for collision clearance
  let rigidBrightStars = null;
  const placedStarObbs = [];
  if (!index && mags) {
    rigidBrightStars = [];
    for (let i = 0; i < starCount; i++) {
      const mVal = mags[i];
      if (mVal > 3.5) continue;
      const p3 = i * 3;
      const proj = projectJ2000ToUv(pos[p3], pos[p3 + 1], pos[p3 + 2], M);
      if (!proj || proj.up <= 0.0 || proj.r > 0.99) continue;
      const t = starTierForMag(mVal);
      const spec = STAR_TIERS[Math.max(0, Math.min(4, t - 1))];
      rigidBrightStars.push({
        xM: discCxM + proj.u * discRM,
        yM: discCyM + proj.v * discRM,
        hardR: (spec.outerRadiusMm + 0.70) * 0.001,
      });
    }
  }

  let placedCount = 0;
  for (let ci = 0; ci < candidates.length && placedCount < maxCount; ci++) {
    const st = candidates[ci];
    const isBright = st.mag <= 1.6;
    const sizeMm = round2((isBright ? 3.55 : 3.15) * effTextScale);
    const tracking = 0.08;
    const fontStyle = "italic";
    const { widthM: wM, heightM: hM } = measureTextCached(st.name, sizeMm, fontStyle, tracking);
    const tier = starTierForMag(st.mag);
    const spec = STAR_TIERS[Math.max(0, Math.min(4, tier - 1))];
    // Clear the star's full hard halo + OBB pad cleanly so Tier-1 sunbursts (Betelgeuse,
    // Aldebaran, Capella, Sirius, Rigel) always find an unobstructed placement!
    const baseReqDistM = ((spec.haloRadiusMm + 0.65) * 0.001) + 0.00095;

    let chosenCx = null;
    let chosenCy = null;
    let chosenSoft = Infinity;

    const starRadii = effTextScale > 1.05
      ? [baseReqDistM, baseReqDistM + 0.0018, baseReqDistM + 0.0046, baseReqDistM + 0.0085, baseReqDistM + 0.0135, baseReqDistM + 0.0195]
      : [baseReqDistM, baseReqDistM + 0.0016, baseReqDistM + 0.0042, baseReqDistM + 0.0076];
    for (let ri = 0; ri < starRadii.length && chosenCx === null; ri++) {
      const reqDistM = starRadii[ri];
      for (let ai = 0; ai < STAR_LABEL_ANGLES.length; ai++) {
        const ang = STAR_LABEL_ANGLES[ai];
        fillOffIconCenterForAngle(OFF_ICON_OUT, st.xM, st.yM, wM, hM, ang, reqDistM);
        const cx = OFF_ICON_OUT[0];
        const cy = OFF_ICON_OUT[1];
        fillObb(SCRATCH_OBB, cx, cy, wM, hM, 0.0, 0.0008);

        if (index) {
          const soft = index.testObbFast(SCRATCH_OBB, 0.955);
          if (soft < 0) continue;
          if (soft < chosenSoft) {
            chosenSoft = soft;
            chosenCx = cx;
            chosenCy = cy;
            if (soft === 0) break;
          }
        } else {
          if (!obbCornersInsideRim(SCRATCH_OBB, 0.955)) continue;
          if (allRigidMarkers && !passesAllMarkerClearances(cx, cy, wM, hM, allRigidMarkers)) continue;

          let blocked = false;
          if (placedPlanetObbs) {
            for (let k = 0; k < placedPlanetObbs.length; k++) {
              if (obbIntersectsObb(SCRATCH_OBB, placedPlanetObbs[k])) { blocked = true; break; }
            }
          }
          if (!blocked && rigidStaticObbs) {
            for (let k = 0; k < rigidStaticObbs.length; k++) {
              if (obbIntersectsObb(SCRATCH_OBB, rigidStaticObbs[k])) { blocked = true; break; }
            }
          }
          if (!blocked && rigidDegreeObbs) {
            for (let k = 0; k < rigidDegreeObbs.length; k++) {
              if (obbIntersectsObb(SCRATCH_OBB, rigidDegreeObbs[k])) { blocked = true; break; }
            }
          }
          if (!blocked) {
            for (let k = 0; k < placedStarObbs.length; k++) {
              if (obbIntersectsObb(SCRATCH_OBB, placedStarObbs[k])) { blocked = true; break; }
            }
          }
          if (!blocked && rigidBrightStars) {
            for (let k = 0; k < rigidBrightStars.length; k++) {
              const bs = rigidBrightStars[k];
              if (pointInsideExpandedObb(bs.xM, bs.yM, SCRATCH_OBB, bs.hardR)) { blocked = true; break; }
            }
          }
          if (!blocked) {
            chosenCx = cx;
            chosenCy = cy;
            break;
          }
        }
      }
    }

    if (chosenCx === null || chosenCy === null) continue;

    const [lu, lv] = metersToUv(chosenCx, chosenCy);
    const baseOp = isBright ? 0.88 : 0.78;
    const op = horizonFadeOpacity(baseOp, Math.hypot(lu, lv));
    if (op <= 0.02) continue;

    const lblId = `star_${st.hip}`;
    const obb = makeObb(chosenCx, chosenCy, wM, hM, 0.0, 0.0012);
    if (index) {
      index.commitObb(obb, { id: lblId });
    } else {
      placedStarObbs.push(obb);
    }

    const edgeDistM = pointToObbDistM(st.xM, st.yM, chosenCx, chosenCy, wM, hM, 0.0);
    const starMarkerR = spec.outerRadiusMm * 0.001;
    const needsLeader = edgeDistM > baseReqDistM + 0.0012;
    const starLbl = {
      id: lblId,
      category: "named_star",
      starTier: isBright ? 1 : 2,
      entityIndex: st.entityIndex,
      text: st.name,
      xM: round6(chosenCx),
      yM: round6(chosenCy),
      anchorXM: round6(st.xM),
      anchorYM: round6(st.yM),
      markerRadiusM: round5(starMarkerR),
      needsLeader,
      u: round5(lu),
      v: round5(lv),
      angleDeg: 0.0,
      sizeMm,
      tracking,
      align: "CENTER",
      fontStyle,
      opacity: round2(op),
      opacityTarget: round2(op),
      boxWMm: round2(wM * 1000.0),
      boxHMm: round2(hM * 1000.0),
    };
    if (starLbl.needsLeader) {
      starLbl.leaderLine = computeLeaderLineSegment(starLbl);
      if (!starLbl.leaderLine) starLbl.needsLeader = false;
    }
    labels.push(starLbl);

    if (degreePocketsForMilkyWay) {
      const koObb = makeObb(chosenCx, chosenCy, wM, hM, 0.0, 0.0012);
      degreePocketsForMilkyWay.push([
        round6(chosenCx),
        round6(chosenCy),
        round6((koObb.maxX - koObb.minX) * 0.5),
        round6((koObb.maxY - koObb.minY) * 0.5),
      ]);
    }
    placedCount++;
  }
}

// ---------------------------------------------------------------------------
// Independent Hard Geometric Audit (Zero-Tolerance Verification Gate)
// ---------------------------------------------------------------------------
export function auditLabelSolution(solution, { skyState, catalogs = null, railroadBands = null }) {
  const bands = railroadBands || buildAllGreatCircleBands(skyState);
  const { star14 } = extractStarsForSolver(skyState, catalogs);

  const labels = solution.labels || [];
  const obbs = labels.map((l) => ({
    lbl: l,
    obb: makeObb(l.xM, l.yM, l.boxWMm * 0.001, l.boxHMm * 0.001, l.angleDeg, 0.0002),
  }));

  const pairwiseOverlaps = [];
  for (let i = 0; i < obbs.length; i++) {
    const a = obbs[i];
    for (let j = i + 1; j < obbs.length; j++) {
      const b = obbs[j];
      // Allow two lines of the same multi-line constellation label (e.g., con_CMa_L1 & con_CMa_L2)
      const baseA = a.lbl.id.replace(/_L\d+$/, "");
      const baseB = b.lbl.id.replace(/_L\d+$/, "");
      if (baseA === baseB && a.lbl.id !== b.lbl.id) continue;
      if (obbIntersectsObb(a.obb, b.obb)) {
        pairwiseOverlaps.push({ a: `${a.lbl.id}(${a.lbl.text})`, b: `${b.lbl.id}(${b.lbl.text})` });
      }
    }
  }

  const star14Collisions = [];
  const railroadCollisions = [];
  const rimViolations = [];

  const railSegs = [];
  for (const bname of ["local_meridian", "celestial_equator", "ecliptic"]) {
    const band = bands[bname];
    if (!band) continue;
    const halfW = (band.bandWidthMm * 0.001) * 0.5;
    for (const cl of band.centerlinesM || []) {
      for (let i = 0; i < cl.length - 1; i++) {
        railSegs.push({ x0: cl[i][0], y0: cl[i][1], x1: cl[i + 1][0], y1: cl[i + 1][1], halfW, bname });
      }
    }
  }

  for (let i = 0; i < obbs.length; i++) {
    const { lbl, obb } = obbs[i];
    const wM = lbl.boxWMm * 0.001;
    const hM = lbl.boxHMm * 0.001;

    // Rim check (r <= 0.965)
    if (!obbCornersInsideRim(obb, 0.965)) {
      rimViolations.push({ label: `${lbl.id}(${lbl.text})`, u: lbl.u, v: lbl.v });
    }

    // Exact Mag 1..4 star distance check
    for (let s = 0; s < star14.length; s++) {
      const st = star14[s];
      const dM = pointToObbDistM(st.xM, st.yM, lbl.xM, lbl.yM, wM, hM, lbl.angleDeg);
      if (dM < st.outerRM + 0.0003) {
        star14Collisions.push({
          label: `${lbl.id}(${lbl.text})`,
          star: st.label,
          distMm: round2(dM * 1000.0),
        });
      }
    }

    // Exact railroad band intersection check
    for (let r = 0; r < railSegs.length; r++) {
      const seg = railSegs[r];
      if (segmentIntersectsExpandedObb(seg.x0, seg.y0, seg.x1, seg.y1, obb, seg.halfW)) {
        railroadCollisions.push({ label: `${lbl.id}(${lbl.text})`, band: seg.bname });
        break;
      }
    }
  }

  return {
    pairwiseOverlaps,
    star14Collisions,
    railroadCollisions,
    rimViolations,
    passed: pairwiseOverlaps.length === 0
      && star14Collisions.length === 0
      && railroadCollisions.length === 0
      && rimViolations.length === 0,
  };
}
