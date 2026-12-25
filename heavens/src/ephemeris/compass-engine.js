/**
 * Map of the Heavens — Deterministic Compass Measurement & Accuracy Engine
 * ========================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Single source of truth for:
 *   1. Strict nullable-number validation (`toFiniteNumberOrNull` — zero null->0 coercion).
 *   2. Exact J2000 spherical geometry (`computeGreatCircleSepDeg`, `j2000VecToEquatorial`)
 *      and live observer ENU Alt/Az projection (`projectJ2000ToLiveAltAz`).
 *   3. Strict domain separation between astronomical targets (88 IAU constellations,
 *      fixed stars, generic sky points) and astrological bodies/chart angles (Sun..Pluto,
 *      Ascendant, Descendant, Midheaven, IC, Lunar Nodes).
 *   4. Deterministic readout & copy routing (`evaluateCompassMeasurement`) so
 *      constellations and non-astrological targets NEVER receive fabricated planetary
 *      aspect badges or aspect psychology blurbs.
 */

import { getConstellationLore } from "../data/constellation-lore.js";

const RAD2DEG = 180.0 / Math.PI;
const COMPASS_DIRS_16 = Object.freeze([
  "N", "NNE", "NE", "ENE",
  "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW",
  "W", "WNW", "NW", "NNW",
]);

/**
 * Valid astrological bodies & chart angles eligible for tropical ecliptic aspects.
 */
export const ASTROLOGICAL_BODY_NAMES = new Set([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "Ascendant",
  "Descendant",
  "Midheaven",
  "IC",
  "North Node",
  "South Node",
  "Mean North Node",
  "Mean South Node",
]);

const ASTROLOGICAL_ALIAS_MAP = Object.freeze({
  sun: "Sun",
  sol: "Sun",
  moon: "Moon",
  luna: "Moon",
  mercury: "Mercury",
  merc: "Mercury",
  venus: "Venus",
  ven: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  jup: "Jupiter",
  saturn: "Saturn",
  sat: "Saturn",
  uranus: "Uranus",
  ura: "Uranus",
  neptune: "Neptune",
  nep: "Neptune",
  pluto: "Pluto",
  plu: "Pluto",
  ascendant: "Ascendant",
  asc: "Ascendant",
  rising: "Ascendant",
  descendant: "Descendant",
  dsc: "Descendant",
  desc: "Descendant",
  midheaven: "Midheaven",
  mc: "Midheaven",
  "medium coeli": "Midheaven",
  mediumcoeli: "Midheaven",
  ic: "IC",
  "imum coeli": "IC",
  imumcoeli: "IC",
  nadir: "IC",
  "north node": "North Node",
  northnode: "North Node",
  nn: "North Node",
  "true node": "North Node",
  truenode: "North Node",
  "true north node": "North Node",
  truenorthnode: "North Node",
  "mean node": "Mean North Node",
  "mean north node": "Mean North Node",
  meannode: "Mean North Node",
  meannorthnode: "Mean North Node",
  "south node": "South Node",
  southnode: "South Node",
  sn: "South Node",
  "true south node": "South Node",
  truesouthnode: "South Node",
  "mean south node": "Mean South Node",
  meansouthnode: "Mean South Node",
});

const ASPECT_TONE_ALIAS_MAP = Object.freeze({
  conjunction: "focus",
  conj: "focus",
  sextile: "flow",
  sext: "flow",
  trine: "flow",
  "semi-sextile": "flow",
  semisextile: "flow",
  quintile: "flow",
  biquintile: "flow",
  square: "tension",
  sq: "tension",
  opposition: "tension",
  opp: "tension",
  "semi-square": "tension",
  semisquare: "tension",
  sesquiquadrate: "tension",
  sesquisquare: "tension",
  quincunx: "tension",
  inconjunct: "tension",
});

/**
 * Single canonical body/angle name normalizer across the entire Pathfindr Astro Tool.
 * Maps all aliases (`"NorthNode"`, `"northNode"`, `"true_node"`, `"ImumCoeli"`, `"MC"`,
 * `"ASC"`, `"DSC"`, planets in any case, prefixed with Live/Birth/Natal/Transit or suffixed
 * with `(Rx)`) to canonical Title Case (`"North Node"`, `"South Node"`, `"IC"`, `"Midheaven"`,
 * `"Ascendant"`, `"Descendant"`, `"Sun"`..`"Pluto"`). Returns `null` for non-astrological or
 * empty inputs (Law 3).
 */
export function normalizeCanonicalBodyName(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\uFE0E\uFE0F]/g, "")
    .replace(/^(?:Live|Birth|Natal|Transit)\s+/i, "")
    .replace(/\s*(?:\(Rx\)|Rx|\u211e)\s*$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!cleaned) return null;
  if (Object.prototype.hasOwnProperty.call(ASTROLOGICAL_ALIAS_MAP, cleaned)) {
    return ASTROLOGICAL_ALIAS_MAP[cleaned];
  }
  const compact = cleaned.replace(/\s+/g, "");
  if (Object.prototype.hasOwnProperty.call(ASTROLOGICAL_ALIAS_MAP, compact)) {
    return ASTROLOGICAL_ALIAS_MAP[compact];
  }
  return null;
}

const CANONICAL_TARGET_DOMAINS = Object.freeze({
  natal: "natal",
  birth: "natal",
  live: "live",
  transit: "live",
  sky: "live",
  planet: "planet",
  angle: "live",
  node: "live",
  constellation: "constellation",
  con: "constellation",
  star: "star",
  fixed_star: "star",
  sky_point: "sky_point",
});

/**
 * Normalize a target ID string or target object into canonical `domain:CanonicalName`
 * (or `CanonicalName` when no domain is supplied).
 * Examples:
 *   - `normalizeCanonicalTargetId("natal:NorthNode")` -> `"natal:North Node"`
 *   - `normalizeCanonicalTargetId("true_node", "live")` -> `"live:North Node"`
 *   - `normalizeCanonicalTargetId("ImumCoeli", "natal")` -> `"natal:IC"`
 *   - `normalizeCanonicalTargetId("constellation:Her")` -> `"constellation:Her"`
 */
export function normalizeCanonicalTargetId(raw, domain = null) {
  let rawStr = "";
  let inferredDomain = null;

  if (raw && typeof raw === "object") {
    rawStr = String(raw.id ?? raw.bodyName ?? raw.name ?? raw.label ?? "").trim();
    const rk = typeof raw.kind === "string" ? raw.kind.trim().toLowerCase() : "";
    if (raw.isNatal === true || rk === "natal") inferredDomain = "natal";
    else if (rk && Object.prototype.hasOwnProperty.call(CANONICAL_TARGET_DOMAINS, rk)) {
      inferredDomain = CANONICAL_TARGET_DOMAINS[rk];
    }
  } else if (typeof raw === "string") {
    rawStr = raw.trim();
  }
  if (!rawStr) return null;

  let prefixDomain = null;
  let bodyPart = rawStr;
  const colonIdx = rawStr.indexOf(":");
  if (colonIdx > 0) {
    const rawPrefix = rawStr.slice(0, colonIdx).trim().toLowerCase();
    const rest = rawStr.slice(colonIdx + 1).trim();
    if (rest && Object.prototype.hasOwnProperty.call(CANONICAL_TARGET_DOMAINS, rawPrefix)) {
      prefixDomain = CANONICAL_TARGET_DOMAINS[rawPrefix];
      bodyPart = rest;
    }
  }

  let resolvedDomain = null;
  if (typeof domain === "string" && domain.trim()) {
    const dk = domain.trim().toLowerCase();
    resolvedDomain = CANONICAL_TARGET_DOMAINS[dk] || dk;
  } else {
    resolvedDomain = prefixDomain || inferredDomain;
  }

  const isAstroDomain =
    resolvedDomain === null ||
    resolvedDomain === "natal" ||
    resolvedDomain === "live" ||
    resolvedDomain === "planet";
  if (isAstroDomain) {
    const canonBody = normalizeCanonicalBodyName(bodyPart);
    if (canonBody) {
      return resolvedDomain ? `${resolvedDomain}:${canonBody}` : canonBody;
    }
  }

  const cleanPart = bodyPart.trim();
  if (!cleanPart) return null;
  return resolvedDomain ? `${resolvedDomain}:${cleanPart}` : cleanPart;
}

/**
 * Canonical aspect tone classifier (Single Source of Truth across sky overlays,
 * reading engines, and wheel views):
 *   - Square, Opposition, Semi-Square, Sesquiquadrate, Quincunx -> `"tension"`
 *   - Conjunction -> `"focus"`
 *   - Trine, Sextile, Semi-Sextile, Quintile, Biquintile -> `"flow"`
 *   - Unknown / non-aspect -> `null`
 */
export function getAspectTone(aspectName) {
  if (typeof aspectName !== "string") return null;
  const norm = aspectName.trim().toLowerCase().replace(/\s+/g, " ");
  if (!norm) return null;
  if (Object.prototype.hasOwnProperty.call(ASPECT_TONE_ALIAS_MAP, norm)) {
    return ASPECT_TONE_ALIAS_MAP[norm];
  }
  const compact = norm.replace(/[\s_-]+/g, "");
  if (Object.prototype.hasOwnProperty.call(ASPECT_TONE_ALIAS_MAP, compact)) {
    return ASPECT_TONE_ALIAS_MAP[compact];
  }
  return null;
}

const ASTROLOGICAL_KINDS = new Set(["sky", "natal", "planet", "angle", "node"]);
const NON_ASTROLOGICAL_KINDS = new Set(["constellation", "sky_point", "star", "fixed_star"]);

/**
 * Tropical ecliptic aspect table — valid ONLY between astrological bodies/chart angles.
 */
export const COMPASS_ASPECTS = Object.freeze([
  Object.freeze({
    name: "Conjunction",
    symbol: "\u260C",
    angle: 0,
    maxOrb: 8.0,
    major: true,
    tone: "Amplified Focus",
    expect: "Unites both planetary cycles at the same ecliptic longitude — expect heightened focus, fresh starts, and clear visibility around these themes.",
  }),
  Object.freeze({
    name: "Sextile",
    symbol: "\u26B9",
    angle: 60,
    maxOrb: 6.0,
    major: true,
    tone: "Open Doorway",
    expect: "Forms a 60\u00b0 cooperative alignment — supportive for conversations, practical initiative, and linking complementary ideas.",
  }),
  Object.freeze({
    name: "Square",
    symbol: "\u25A1",
    angle: 90,
    maxOrb: 7.0,
    major: true,
    tone: "Turning-Point Tension",
    expect: "Forms a 90\u00b0 quadrature — productive friction that nudges a concrete decision, clears a bottleneck, or turns restless momentum into action.",
  }),
  Object.freeze({
    name: "Trine",
    symbol: "\u25B3",
    angle: 120,
    maxOrb: 7.0,
    major: true,
    tone: "Harmonious Flow",
    expect: "Links compatible elements at 120\u00b0 — smooth momentum where effort clicks naturally with lower friction and steady confidence.",
  }),
  Object.freeze({
    name: "Opposition",
    symbol: "\u260D",
    angle: 180,
    maxOrb: 8.0,
    major: true,
    tone: "Mirror & Balance",
    expect: "Places both bodies 180\u00b0 apart across the ecliptic — expect clarity through contrast, relational feedback, or balancing two competing priorities.",
  }),
  Object.freeze({
    name: "Semi-Sextile",
    symbol: "\u26BA",
    angle: 30,
    maxOrb: 2.5,
    major: false,
    tone: "Subtle Shift",
    expect: "Connects neighboring signs at 30\u00b0 — minor fine-tuning and quiet awareness between two adjacent rhythms.",
  }),
  Object.freeze({
    name: "Semi-Square",
    symbol: "\u2220",
    angle: 45,
    maxOrb: 2.5,
    major: false,
    tone: "Low-Grade Spark",
    expect: "Creates a 45\u00b0 nudge for adjustment — small course-corrections now prevent bigger friction later.",
  }),
  Object.freeze({
    name: "Quintile",
    symbol: "Q",
    angle: 72,
    maxOrb: 2.2,
    major: false,
    tone: "Creative Spark",
    expect: "A fifth-harmonic 72\u00b0 alignment — favors original problem-solving, craftsmanship, or a lateral insight.",
  }),
  Object.freeze({
    name: "Sesquiquadrate",
    symbol: "\u26BC",
    angle: 135,
    maxOrb: 2.5,
    major: false,
    tone: "Restless Edge",
    expect: "A 135\u00b0 tension angle prompting recalibration where routine feels tight.",
  }),
  Object.freeze({
    name: "Quincunx",
    symbol: "\u26BB",
    angle: 150,
    maxOrb: 3.5,
    major: false,
    tone: "Creative Adjustment",
    expect: "Links unrelated signs at 150\u00b0 — adapting your approach unlocks an unexpected fit.",
  }),
]);

export const COMPASS_BODY_THEMES = Object.freeze({
  Sun: "core vitality, purpose, and visibility",
  Moon: "instinct, emotional rhythm, and intuition",
  Mercury: "thought, speech, plans, and signals",
  Venus: "harmony, taste, connection, and value",
  Mars: "drive, courage, initiative, and heat",
  Jupiter: "expansion, perspective, luck, and growth",
  Saturn: "structure, craft, discipline, and durability",
  Uranus: "breakthroughs, freedom, and sudden insight",
  Neptune: "imagination, atmosphere, and subtle vision",
  Pluto: "depth, transformation, and quiet power",
  Ascendant: "first-impression presence and horizon rising",
  Descendant: "relational mirror and western horizon",
  Midheaven: "direction, calling, and visible arc",
  IC: "roots, foundation, and private anchor",
  "North Node": "emerging trajectory and growth edge",
  "South Node": "familiar patterns and inherited instinct",
  "Mean North Node": "long-term averaged nodal trajectory and growth edge",
  "Mean South Node": "long-term averaged nodal release and inherited instinct",
});

const OUTER_ORB_BODIES = new Set(["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
const PERSONAL_SLOWER_ORB_BODIES = new Set(["Sun", "Mercury", "Venus", "Mars"]);

/**
 * Single canonical aspect-orb contract (Law 4) shared across Brass Compass,
 * natal charts, truth-engine, and multi-horizon transit readings.
 *
 * Returns `{ maxOrb, compassMaxOrb, orbTier, isMajor }` or `null` on invalid aspect input.
 */
export function getCanonicalAspectOrb(aspect, opts = {}) {
  const aspObj =
    typeof aspect === "string"
      ? COMPASS_ASPECTS.find((a) => a.name.toLowerCase() === aspect.trim().toLowerCase()) || null
      : aspect;
  const baseOrb = toFiniteNumberOrNull(aspObj?.maxOrb);
  if (!aspObj || baseOrb === null) return null;

  const context = typeof opts.context === "string" ? opts.context.trim().toLowerCase() : "compass";
  const horizon = typeof opts.horizon === "string" ? opts.horizon.trim().toLowerCase() : "now";
  const transitBody = typeof opts.transitBody === "string" ? opts.transitBody.trim() : "";

  if (context === "transit") {
    const horizonCap = horizon === "30d" ? 2.5 : horizon === "7d" ? 3.5 : baseOrb;
    if (horizon !== "now" && OUTER_ORB_BODIES.has(transitBody)) {
      const cap = Math.min(baseOrb, horizonCap, 2.5);
      return {
        maxOrb: cap,
        compassMaxOrb: baseOrb,
        orbTier: "transit_outer_tight",
        isMajor: Boolean(aspObj.major),
      };
    }
    if (horizon === "24h" && PERSONAL_SLOWER_ORB_BODIES.has(transitBody)) {
      const cap = Math.min(baseOrb, horizonCap, 4.0);
      return {
        maxOrb: cap,
        compassMaxOrb: baseOrb,
        orbTier: "transit_personal_24h",
        isMajor: Boolean(aspObj.major),
      };
    }
    const cap = Math.min(baseOrb, horizonCap);
    return {
      maxOrb: cap,
      compassMaxOrb: baseOrb,
      orbTier: cap < baseOrb ? `transit_horizon_${horizon}` : "compass_full",
      isMajor: Boolean(aspObj.major),
    };
  }

  if (context === "global_transit") {
    const horizonCap = horizon === "30d" ? 3.5 : horizon === "7d" ? 5.0 : baseOrb;
    const cap = Math.min(baseOrb, horizonCap);
    return {
      maxOrb: cap,
      compassMaxOrb: baseOrb,
      orbTier: cap < baseOrb ? `global_horizon_${horizon}` : "compass_full",
      isMajor: Boolean(aspObj.major),
    };
  }

  return {
    maxOrb: baseOrb,
    compassMaxOrb: baseOrb,
    orbTier: context === "natal" ? "natal_full" : "compass_full",
    isMajor: Boolean(aspObj.major),
  };
}

// =============================================================================
// 1. STRICT NUMERIC VALIDATION & SPHERICAL GEOMETRY PRIMITIVES
// =============================================================================

/**
 * Strictly convert a nullable numeric input to a finite JS number, or `null`.
 * Rejects `null`, `undefined`, booleans, objects/arrays, empty/whitespace strings,
 * `NaN`, `Infinity`, and `-Infinity`. Normalizes `-0` to `0`.
 */
export function toFiniteNumberOrNull(v) {
  if (v === null || v === undefined || typeof v === "boolean") {
    return null;
  }
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    return v === 0 ? 0 : v;
  }
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed === "") return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return null;
    return n === 0 ? 0 : n;
  }
  return null;
}

/**
 * Normalize an angle in degrees to `[0, 360)`. Returns `null` for non-finite inputs.
 */
export function mod360(deg) {
  const n = toFiniteNumberOrNull(deg);
  if (n === null) return null;
  const r = n % 360.0;
  const out = r < 0.0 ? r + 360.0 : r;
  return out === 0 || out >= 360.0 ? 0 : out;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeUnitVec3(vec) {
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

/**
 * Exact great-circle angular separation in degrees `[0, 180]` between two J2000
 * direction vectors via `atan2(|vA x vB|, vA · vB)`. Returns `null` on invalid vectors.
 */
export function computeGreatCircleSepDeg(vecA, vecB) {
  const a = normalizeUnitVec3(vecA);
  const b = normalizeUnitVec3(vecB);
  if (!a || !b) return null;
  const cx = a[1] * b[2] - a[2] * b[1];
  const cy = a[2] * b[0] - a[0] * b[2];
  const cz = a[0] * b[1] - a[1] * b[0];
  const crossLen = Math.hypot(cx, cy, cz);
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1.0, 1.0);
  return Math.atan2(crossLen, dot) * RAD2DEG;
}

/**
 * Shortest ecliptic longitude separation in degrees `[0, 180]`.
 * Uses `toFiniteNumberOrNull`; returns `null` if either longitude is missing/invalid.
 */
export function computeEclipticDeltaDeg(lonA, lonB) {
  const a = toFiniteNumberOrNull(lonA);
  const b = toFiniteNumberOrNull(lonB);
  if (a === null || b === null) return null;
  const raw = mod360(a - b);
  if (raw === null) return null;
  return raw > 180.0 ? 360.0 - raw : raw;
}

/**
 * Format J2000 Right Ascension (`0..360°`) and Declination (`-90..+90°`) cleanly.
 */
export function formatRaDec(raDeg, decDeg) {
  const ra = mod360(raDeg);
  const dec = toFiniteNumberOrNull(decDeg);
  if (ra === null || dec === null) return null;

  const raHours = ra / 15.0;
  const totalRaMin = Math.round(raHours * 60.0) % (24 * 60);
  const raH = Math.floor(totalRaMin / 60);
  const raM = totalRaMin % 60;
  const raFormatted = `${String(raH).padStart(2, "0")}h ${String(raM).padStart(2, "0")}m`;

  const totalDecMin = Math.round(Math.abs(dec) * 60.0);
  const decSign = totalDecMin === 0 ? "+" : (dec < 0 ? "-" : "+");
  const decD = Math.floor(totalDecMin / 60);
  const decM = totalDecMin % 60;
  const decFormatted = `${decSign}${String(decD).padStart(2, "0")}\u00b0 ${String(decM).padStart(2, "0")}'`;

  return { raDeg: ra, raHours, raFormatted, decDeg: dec, decFormatted };
}

/**
 * Convert a J2000 equatorial unit vector `[ex, ey, ez]` to RA/Dec coordinates.
 * Returns `{ raDeg, raHours, raFormatted, decDeg, decFormatted }` or `null`.
 */
export function j2000VecToEquatorial(vec) {
  const u = normalizeUnitVec3(vec);
  if (!u) return null;
  const raDeg = mod360(Math.atan2(u[1], u[0]) * RAD2DEG);
  const decDeg = Math.asin(clamp(u[2], -1.0, 1.0)) * RAD2DEG;
  return formatRaDec(raDeg, decDeg);
}

/**
 * Project a J2000 unit vector through the column-major 3x3 `uSkyMatrix` from
 * `heavens/src/ephemeris/ephemeris.js` (`enu.x = East`, `enu.y = North`, `enu.z = Up = sin(alt)`).
 * Accepts Float32Array(9), Float64Array(9), Array(9), or Three.js Matrix3 (`{ elements }`).
 * Returns `{ altDeg, azDeg, compassDir, aboveHorizon }` or `null`.
 */
export function projectJ2000ToLiveAltAz(vec, skyMatrix) {
  const u = normalizeUnitVec3(vec);
  if (!u || !skyMatrix) return null;

  const e = (ArrayBuffer.isView(skyMatrix) || Array.isArray(skyMatrix))
    ? skyMatrix
    : skyMatrix.elements;
  if (!e || e.length < 9) return null;
  for (let i = 0; i < 9; i++) {
    if (toFiniteNumberOrNull(e[i]) === null) return null;
  }

  // Exact Three.js / GLSL column-major matrix-vector multiply: enu = M * u
  const enuX = e[0] * u[0] + e[3] * u[1] + e[6] * u[2]; // East
  const enuY = e[1] * u[0] + e[4] * u[1] + e[7] * u[2]; // North
  const enuZ = e[2] * u[0] + e[5] * u[1] + e[8] * u[2]; // Up = sin(alt)

  const altDeg = Math.atan2(enuZ, Math.hypot(enuX, enuY)) * RAD2DEG;
  const azDeg = mod360(Math.atan2(enuX, enuY) * RAD2DEG);
  if (azDeg === null || !Number.isFinite(altDeg)) return null;

  const compassDir = COMPASS_DIRS_16[Math.round(azDeg / 22.5) % 16];
  return {
    altDeg,
    azDeg,
    compassDir,
    aboveHorizon: enuZ >= 0.0,
  };
}

const _iauBoundaryCache = new WeakMap();

function getPreparedIauBoundaries(catalogs) {
  const rawBoundaries = catalogs?.meta?.boundaries || catalogs?.boundaries;
  if (!Array.isArray(rawBoundaries) || rawBoundaries.length === 0) return null;
  const cached = _iauBoundaryCache.get(rawBoundaries);
  if (cached) return cached;

  const prepared = [];
  for (const poly of rawBoundaries) {
    if (!poly || !Array.isArray(poly.points) || poly.points.length < 3) continue;
    const pts = [];
    for (const rawPt of poly.points) {
      const u = normalizeUnitVec3(rawPt);
      if (!u) continue;
      if (pts.length > 0) {
        const prev = pts[pts.length - 1];
        if (Math.hypot(u[0] - prev[0], u[1] - prev[1], u[2] - prev[2]) < 1e-9) continue;
      }
      pts.push(u);
    }
    if (pts.length >= 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1], first[2] - last[2]) < 1e-9) {
        pts.pop();
      }
    }
    if (pts.length < 3) continue;

    let sx = 0, sy = 0, sz = 0;
    for (const p of pts) {
      sx += p[0];
      sy += p[1];
      sz += p[2];
    }
    const center = normalizeUnitVec3([sx, sy, sz]);
    if (!center) continue;

    let minDot = 1.0;
    for (const p of pts) {
      const d = clamp(p[0] * center[0] + p[1] * center[1] + p[2] * center[2], -1.0, 1.0);
      if (d < minDot) minDot = d;
    }
    const maxRadiusRad = Math.acos(minDot);
    const cosBound = Math.cos(Math.min(Math.PI, maxRadiusRad + 0.02));

    prepared.push({
      conEntityIdx: poly.conEntityIdx,
      iauCode: poly.iauCode,
      pts,
      center,
      cosBound,
    });
  }
  _iauBoundaryCache.set(rawBoundaries, prepared);
  return prepared;
}

const IAU_NUDGE_EPS = 1e-7;
const IAU_NUDGE_ANGLES = Object.freeze([
  0.37,
  0.37 + Math.PI * 0.25,
  0.37 + Math.PI * 0.5,
  0.37 + Math.PI * 0.75,
  0.37 + Math.PI,
  0.37 + Math.PI * 1.25,
  0.37 + Math.PI * 1.5,
  0.37 + Math.PI * 1.75,
]);

function computeSphericalWinding(P, pts) {
  const n = pts.length;
  let winding = 0.0;
  for (let j = 0; j < n; j++) {
    const A = pts[j];
    const B = pts[(j + 1) % n];
    const pa = P[0] * A[0] + P[1] * A[1] + P[2] * A[2];
    const pb = P[0] * B[0] + P[1] * B[1] + P[2] * B[2];
    const ab = A[0] * B[0] + A[1] * B[1] + A[2] * B[2];
    const cx = A[1] * B[2] - A[2] * B[1];
    const cy = A[2] * B[0] - A[0] * B[2];
    const cz = A[0] * B[1] - A[1] * B[0];
    const det = P[0] * cx + P[1] * cy + P[2] * cz;
    const denom = ab - pa * pb;
    winding += Math.atan2(det, denom);
  }
  return winding;
}

function maxCosToPolygonBoundary(P, pts) {
  let bestCos = -1.0;
  const n = pts.length;
  for (let j = 0; j < n; j++) {
    const A = pts[j];
    const B = pts[(j + 1) % n];
    const pa = P[0] * A[0] + P[1] * A[1] + P[2] * A[2];
    const pb = P[0] * B[0] + P[1] * B[1] + P[2] * B[2];
    let edgeCos = pa > pb ? pa : pb;

    const nx = A[1] * B[2] - A[2] * B[1];
    const ny = A[2] * B[0] - A[0] * B[2];
    const nz = A[0] * B[1] - A[1] * B[0];
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-12) {
      const hx = nx / nLen;
      const hy = ny / nLen;
      const hz = nz / nLen;
      const pn = P[0] * hx + P[1] * hy + P[2] * hz;
      const qx = P[0] - pn * hx;
      const qy = P[1] - pn * hy;
      const qz = P[2] - pn * hz;
      const qLen = Math.hypot(qx, qy, qz);
      if (qLen > 1e-12) {
        const s1 =
          (A[1] * qz - A[2] * qy) * hx +
          (A[2] * qx - A[0] * qz) * hy +
          (A[0] * qy - A[1] * qx) * hz;
        const s2 =
          (qy * B[2] - qz * B[1]) * hx +
          (qz * B[0] - qx * B[2]) * hy +
          (qx * B[1] - qy * B[0]) * hz;
        if (s1 >= 0.0 && s2 >= 0.0 && qLen > edgeCos) {
          edgeCos = qLen;
        }
      }
    }

    if (edgeCos > bestCos) bestCos = edgeCos;
  }
  return clamp(bestCos, -1.0, 1.0);
}

function buildIauConstellationHit(poly, catalogs) {
  const meta =
    catalogs?.constellationByEntity?.get?.(poly.conEntityIdx) ||
    (Array.isArray(catalogs?.meta?.constellations)
      ? catalogs.meta.constellations.find((c) => c && c.entityIndex === poly.conEntityIdx)
      : null);
  return {
    entityIndex: poly.conEntityIdx,
    iauCode: meta?.iauCode || poly.iauCode || null,
    name: meta?.name || poly.iauCode || null,
  };
}

/**
 * Exact spherical point-in-polygon IAU constellation boundary lookup over
 * `sky_meta.json.boundaries` (89 closed J2000 polygons covering all 88 IAU regions,
 * including both Serpens Caput & Serpens Cauda).
 *
 * Includes deterministic tangent-plane micro-nudge and nearest-boundary tie-breaker
 * fallbacks so points landing directly on exact polygon vertices or great-circle
 * edges resolve cleanly to a valid adjacent IAU constellation while invalid vectors
 * strictly return `null` (Law 2).
 *
 * Returns `{ entityIndex, iauCode, name }` or `null`.
 */
export function findIauConstellationForJ2000Vec(vec, catalogs) {
  const P = normalizeUnitVec3(vec);
  if (!P) return null;
  const polys = getPreparedIauBoundaries(catalogs);
  if (!polys || polys.length === 0) return null;

  const candidates = [];
  for (let i = 0; i < polys.length; i++) {
    const poly = polys[i];
    const dCenter = P[0] * poly.center[0] + P[1] * poly.center[1] + P[2] * poly.center[2];
    if (dCenter < poly.cosBound) continue;
    candidates.push(poly);

    if (Math.abs(computeSphericalWinding(P, poly.pts)) > Math.PI) {
      return buildIauConstellationHit(poly, catalogs);
    }
  }

  // Exact vertex / boundary-edge fallback 1: deterministic 1e-7 rad tangent micro-nudges
  // shifted off cardinal RA/Dec axes so boundary points step cleanly into an adjacent polygon.
  const searchList = candidates.length > 0 ? candidates : polys;
  const rx = Math.abs(P[2]) < 0.9 ? 0.0 : 1.0;
  const ry = 0.0;
  const rz = Math.abs(P[2]) < 0.9 ? 1.0 : 0.0;
  const t1 = normalizeUnitVec3([
    ry * P[2] - rz * P[1],
    rz * P[0] - rx * P[2],
    rx * P[1] - ry * P[0],
  ]);
  if (t1) {
    const t2 = [
      P[1] * t1[2] - P[2] * t1[1],
      P[2] * t1[0] - P[0] * t1[2],
      P[0] * t1[1] - P[1] * t1[0],
    ];
    for (let k = 0; k < IAU_NUDGE_ANGLES.length; k++) {
      const ang = IAU_NUDGE_ANGLES[k];
      const ca = Math.cos(ang) * IAU_NUDGE_EPS;
      const sa = Math.sin(ang) * IAU_NUDGE_EPS;
      const pNudge = normalizeUnitVec3([
        P[0] + ca * t1[0] + sa * t2[0],
        P[1] + ca * t1[1] + sa * t2[1],
        P[2] + ca * t1[2] + sa * t2[2],
      ]);
      if (!pNudge) continue;
      for (let i = 0; i < searchList.length; i++) {
        const poly = searchList[i];
        if (Math.abs(computeSphericalWinding(pNudge, poly.pts)) > Math.PI) {
          return buildIauConstellationHit(poly, catalogs);
        }
      }
    }
  }

  // Exact vertex / boundary-edge fallback 2: deterministic nearest boundary edge/vertex tie-breaker
  let bestPoly = null;
  let bestCos = -2.0;
  for (let i = 0; i < searchList.length; i++) {
    const poly = searchList[i];
    const edgeCos = maxCosToPolygonBoundary(P, poly.pts);
    if (edgeCos > bestCos) {
      bestCos = edgeCos;
      bestPoly = poly;
    }
  }
  return bestPoly ? buildIauConstellationHit(bestPoly, catalogs) : null;
}

// =============================================================================
// 2. TARGET CLASSIFICATION & DOMAIN SEPARATION
// =============================================================================

/**
 * Normalize a body name/label to a canonical astrological key (exact match only;
 * never substring matching against unrelated constellation/star names).
 */
export function extractBodyArchetypeKey(pt) {
  if (!pt || typeof pt !== "object") return null;
  const kind = typeof pt.kind === "string" ? pt.kind.toLowerCase() : "";
  if (NON_ASTROLOGICAL_KINDS.has(kind)) return null;

  const ent = pt.entityIndex;
  const isConEntity = Number.isInteger(ent) && ent >= 1 && ent <= 88;
  const isStarEntity = Number.isInteger(ent) && ent >= 140;
  if ((isConEntity || isStarEntity) && kind !== "natal" && !pt.isNatal) return null;

  const candidates = [pt.bodyName, pt.shortName, pt.label, pt.name];
  for (const cand of candidates) {
    const canon = normalizeCanonicalBodyName(cand);
    if (canon) return canon;
  }
  return null;
}

/**
 * Returns `true` when `pt` represents one of the 88 IAU constellations.
 */
export function isConstellationTarget(pt) {
  if (!pt || typeof pt !== "object") return false;
  const kind = typeof pt.kind === "string" ? pt.kind.toLowerCase() : "";
  if (kind === "constellation") return true;
  if (kind && kind !== "constellation") return false;
  if (pt.isNatal) return false;
  return Number.isInteger(pt.entityIndex) && pt.entityIndex >= 1 && pt.entityIndex <= 88;
}

/**
 * Classify a compass target into the canonical taxonomy:
 * `"sky_planet" | "natal_body" | "constellation" | "fixed_star" | "sky_point"`.
 */
export function classifyCompassTarget(pt) {
  if (!pt || typeof pt !== "object") return "sky_point";
  const kind = typeof pt.kind === "string" ? pt.kind.toLowerCase() : "";
  if (kind === "constellation") return "constellation";
  if (kind === "star" || kind === "fixed_star") return "fixed_star";
  if (kind === "sky_point") return "sky_point";
  if (kind === "natal" || pt.isNatal === true) return "natal_body";
  if (ASTROLOGICAL_KINDS.has(kind)) return "sky_planet";
  if (Number.isInteger(pt.entityIndex)) {
    if (pt.entityIndex >= 1 && pt.entityIndex <= 88) return "constellation";
    if (pt.entityIndex >= 100 && pt.entityIndex <= 111) return "sky_planet";
    if (pt.entityIndex >= 140) return "fixed_star";
  }
  return "sky_point";
}

/**
 * Strict astrological eligibility gate — 100% aligned with `classifyCompassTarget(pt)`.
 * Returns `true` ONLY when:
 *   1. `pt` is NOT a `constellation`, `fixed_star`, or `sky_point`.
 *   2. `pt` is an astrological kind (`"sky"`, `"natal"`, `"planet"`, `"angle"`, `"node"`),
 *      carries `isNatal: true`, OR has a planet/node `entityIndex` (`100..111`).
 *   3. `pt` identifies a valid astrological body/angle (`ASTROLOGICAL_BODY_NAMES`) OR carries `isNatal: true`.
 *   4. `pt.eclLonDeg` is a genuinely finite number (`toFiniteNumberOrNull(pt.eclLonDeg) !== null`).
 */
export function isAstrologicalTarget(pt) {
  if (!pt || typeof pt !== "object") return false;
  const kind = typeof pt.kind === "string" ? pt.kind.toLowerCase() : "";
  if (NON_ASTROLOGICAL_KINDS.has(kind)) return false;
  if (isConstellationTarget(pt)) return false;

  const ent = pt.entityIndex;
  const isNatalFlag = pt.isNatal === true || kind === "natal";
  if (Number.isInteger(ent) && ent >= 140 && !isNatalFlag) return false;

  const isPlanetEntity = Number.isInteger(ent) && ent >= 100 && ent <= 111;
  if (!ASTROLOGICAL_KINDS.has(kind) && !isNatalFlag && !isPlanetEntity) {
    return false;
  }

  const lon = toFiniteNumberOrNull(pt.eclLonDeg);
  if (lon === null) return false;

  const bodyKey = extractBodyArchetypeKey(pt);
  const hasValidBody = bodyKey !== null && ASTROLOGICAL_BODY_NAMES.has(bodyKey);
  return hasValidBody || isNatalFlag;
}

// =============================================================================
// 3. ECLIPTIC ASPECT MATCHING (ASTROLOGICAL BODIES ONLY)
// =============================================================================

/**
 * Match a verified ecliptic longitude delta `[0, 180]` against `COMPASS_ASPECTS`.
 * Returns `{ match, nearest, nearestGap }` — all `null` when `eclDelta` is null/non-finite.
 */
export function findCompassAspectForDelta(eclDelta) {
  const raw = toFiniteNumberOrNull(eclDelta);
  if (raw === null) {
    return { match: null, nearest: null, nearestGap: null };
  }
  const wrapped = mod360(raw);
  const delta = wrapped > 180.0 ? 360.0 - wrapped : wrapped;

  let match = null;
  let matchOrb = Infinity;
  let nearest = null;
  let nearestGap = Infinity;

  for (const a of COMPASS_ASPECTS) {
    const orb = Math.abs(delta - a.angle);
    if (a.major && orb < nearestGap) {
      nearestGap = orb;
      nearest = a;
    }
    if (
      orb <= a.maxOrb &&
      (!match || (a.major && !match.major) || (a.major === match.major && orb < matchOrb))
    ) {
      match = a;
      matchOrb = orb;
    }
  }

  return {
    match: match ? { ...match, orb: matchOrb } : null,
    nearest,
    nearestGap: Number.isFinite(nearestGap) ? nearestGap : null,
  };
}

// =============================================================================
// 4. DETERMINISTIC COMPASS EVALUATION & COPY ROUTING
// =============================================================================

function lookupConstellationMeta(pt, catalogs) {
  if (!pt || !catalogs) return null;
  const idx = Number.isInteger(pt.constellationEntityIndex)
    ? pt.constellationEntityIndex
    : (Number.isInteger(pt.entityIndex) && pt.entityIndex >= 1 && pt.entityIndex <= 88
      ? pt.entityIndex
      : null);

  if (idx !== null) {
    const fromByEnt = catalogs.constellationByEntity?.get?.(idx);
    if (fromByEnt) return fromByEnt;
    const list = catalogs.meta?.constellations || catalogs.constellations;
    if (Array.isArray(list)) {
      const hit = list.find((c) => c && c.entityIndex === idx);
      if (hit) return hit;
    }
  }

  const code = typeof pt.iauCode === "string" ? pt.iauCode.trim().toLowerCase() : "";
  if (code) {
    const fromCode = catalogs.constellationByCode?.get?.(code);
    if (fromCode) return fromCode;
  }

  const nameLower = typeof (pt.label || pt.name) === "string"
    ? String(pt.label || pt.name).trim().toLowerCase()
    : "";
  if (nameLower) {
    const list = catalogs.meta?.constellations
      || (Array.isArray(catalogs.constellations) ? catalogs.constellations : null)
      || (catalogs.constellationByEntity instanceof Map ? Array.from(catalogs.constellationByEntity.values()) : null);
    if (Array.isArray(list)) {
      const hit = list.find((c) => c && typeof c.name === "string" && c.name.toLowerCase() === nameLower);
      if (hit) return hit;
    }
  }

  return null;
}

function resolveLoreForConstellation(iauCode, name, ctx) {
  if (!iauCode && !name) return null;
  const custom = ctx?.constellationLore;
  if (typeof custom === "function") {
    return custom(iauCode, name) || null;
  }
  if (custom && typeof custom === "object" && iauCode && custom[iauCode]) {
    return custom[iauCode];
  }
  if (iauCode) {
    return getConstellationLore(iauCode, name);
  }
  return null;
}

function buildTargetAstroInfo(pt, ctx) {
  const isCon = isConstellationTarget(pt);
  const isAstro = isAstrologicalTarget(pt);
  const conMeta = isCon ? lookupConstellationMeta(pt, ctx?.catalogs) : null;
  const vec = normalizeUnitVec3(pt?.vec) || normalizeUnitVec3(conMeta?.centroidJ2000) || null;
  const equatorial = vec ? j2000VecToEquatorial(vec) : null;
  const horizontal = (vec && ctx?.skyMatrix) ? projectJ2000ToLiveAltAz(vec, ctx.skyMatrix) : null;
  const angularRadiusDeg = toFiniteNumberOrNull(conMeta?.angularRadiusDeg ?? pt?.angularRadiusDeg);
  const iauCode = conMeta?.iauCode ?? pt?.iauCode ?? null;
  const constellationName = conMeta?.name ?? (isCon ? (pt?.label || pt?.name || null) : (pt?.hostConName || null));
  const eclLonDeg = isCon ? null : toFiniteNumberOrNull(pt?.eclLonDeg);

  return {
    vec,
    equatorial,
    horizontal,
    angularRadiusDeg,
    iauCode,
    constellationName,
    eclLonDeg,
    isConstellation: isCon,
    isAstrological: isAstro,
    taxonomy: classifyCompassTarget(pt),
  };
}

function formatVisibilitySentence(labelA, horizA, labelB, horizB) {
  if (!horizA && !horizB) return "";
  if (horizA && horizB) {
    if (horizA.aboveHorizon && horizB.aboveHorizon) {
      return `Both are currently above your horizon (${labelA} at +${horizA.altDeg.toFixed(0)}\u00b0 ${horizA.compassDir}, ${labelB} at +${horizB.altDeg.toFixed(0)}\u00b0 ${horizB.compassDir}).`;
    }
    if (!horizA.aboveHorizon && !horizB.aboveHorizon) {
      return `Both are currently below your local horizon (${labelA} at ${horizA.altDeg.toFixed(0)}\u00b0 ${horizA.compassDir}, ${labelB} at ${horizB.altDeg.toFixed(0)}\u00b0 ${horizB.compassDir}).`;
    }
    const fmtOne = (lbl, h) => `${lbl} is ${h.aboveHorizon ? "above" : "below"} the horizon (${h.altDeg >= 0 ? "+" : ""}${h.altDeg.toFixed(0)}\u00b0 ${h.compassDir})`;
    return `${fmtOne(labelA, horizA)}; ${fmtOne(labelB, horizB)}.`;
  }
  const h = horizA || horizB;
  const lbl = horizA ? labelA : labelB;
  return `${lbl} is currently ${h.aboveHorizon ? "above" : "below"} the horizon (${h.altDeg >= 0 ? "+" : ""}${h.altDeg.toFixed(0)}\u00b0 ${h.compassDir}).`;
}

function formatShortLoreTag(label, astro, ctx) {
  const lore = resolveLoreForConstellation(astro.iauCode, label, ctx);
  const parts = [];
  if (lore?.meaning && lore.meaning.toLowerCase() !== label.toLowerCase()) {
    parts.push(`"${lore.meaning}"`);
  }
  if (astro.angularRadiusDeg !== null) {
    parts.push(`~${astro.angularRadiusDeg.toFixed(1)}\u00b0 radius`);
  }
  return parts.length > 0 ? `${label} (${parts.join(", ")})` : label;
}

/**
 * Evaluate a two-point Brass Compass measurement deterministically.
 *
 * @param {object} ptA First target point (Anchor A)
 * @param {object} ptB Second target point (Target B)
 * @param {object} [ctx] Optional context: `{ demoMeasurement, skyMatrix, catalogs, constellationLore }`
 * @returns {object|null} Structured readout object
 */
export function evaluateCompassMeasurement(ptA, ptB, ctx = {}) {
  if (!ptA || !ptB || typeof ptA !== "object" || typeof ptB !== "object") {
    return null;
  }

  const labelA = String(ptA.label || ptA.name || "Target A").trim();
  const labelB = String(ptB.label || ptB.name || "Target B").trim();

  const astroA = buildTargetAstroInfo(ptA, ctx);
  const astroB = buildTargetAstroInfo(ptB, ctx);

  const isAstroA = astroA.isAstrological;
  const isAstroB = astroB.isAstrological;
  const isConA = astroA.isConstellation;
  const isConB = astroB.isConstellation;

  let mode;
  if (isAstroA && isAstroB) {
    mode = "astrological_aspect";
  } else if (isConA && isConB) {
    mode = "constellation_pair";
  } else if ((isAstroA && isConB) || (isConA && isAstroB)) {
    mode = "body_to_constellation";
  } else {
    mode = "sky_geometry";
  }

  // Exact J2000 great-circle separation (prefer direct vectors; fall back to demoMeasurement)
  let sepDeg = computeGreatCircleSepDeg(astroA.vec, astroB.vec);
  if (sepDeg === null) {
    sepDeg = toFiniteNumberOrNull(ctx?.demoMeasurement?.greatCircleDeg);
  }
  const sepText = sepDeg !== null ? `${sepDeg.toFixed(1)}\u00b0 sky arc` : "";

  // Strict ecliptic longitude delta: NEVER computed when either target is a constellation!
  let eclDelta = null;
  if (!isConA && !isConB) {
    if (mode === "astrological_aspect" || mode === "sky_geometry") {
      eclDelta = computeEclipticDeltaDeg(astroA.eclLonDeg, astroB.eclLonDeg);
    }
  }

  // Strict astrological aspect evaluation: ONLY in `astrological_aspect` mode!
  let aspectMatch = null;
  let nearestAspect = null;
  let nearestGap = null;
  if (mode === "astrological_aspect" && eclDelta !== null) {
    const info = findCompassAspectForDelta(eclDelta);
    aspectMatch = info.match;
    nearestAspect = info.nearest;
    nearestGap = info.nearestGap;
  }

  // Deterministic readout copy per domain mode
  let aspectText = "";
  let badgeText = "";
  let badgeClass = "compass-insight-badge is-neutral";
  let anglesText = "";
  let meaningText = "";

  if (mode === "astrological_aspect") {
    const signA = ptA.tropicalSign || ptA.signName || null;
    const signB = ptB.tropicalSign || ptB.signName || null;
    const conA = signA && signA !== labelA ? ` (${signA})` : "";
    const conB = signB && signB !== labelB ? ` (${signB})` : "";
    const keyA = extractBodyArchetypeKey(ptA);
    const keyB = extractBodyArchetypeKey(ptB);
    const themeA = keyA ? COMPASS_BODY_THEMES[keyA] : null;
    const themeB = keyB ? COMPASS_BODY_THEMES[keyB] : null;
    const sepPart = sepText ? ` \u00b7 ${sepText}` : "";

    if (aspectMatch) {
      aspectText = `${aspectMatch.symbol} ${aspectMatch.angle}\u00b0 ${aspectMatch.name} (${aspectMatch.orb.toFixed(1)}\u00b0 orb)`;
      badgeText = `${aspectMatch.symbol} ${aspectMatch.angle}\u00b0 ${aspectMatch.name.toUpperCase()} \u00b7 ${aspectMatch.orb.toFixed(1)}\u00b0 ORB`;
      badgeClass = `compass-insight-badge is-aspect${aspectMatch.major ? " is-major" : ""}`;
      anglesText = `${labelA}${conA} \u2194 ${labelB}${conB}${sepPart} \u00b7 \u0394\u03bb ${eclDelta.toFixed(1)}\u00b0`;
      const pairNote = themeA && themeB
        ? `${keyA} (${themeA}) meets ${keyB} (${themeB}). `
        : "";
      meaningText = `${aspectMatch.tone}: ${pairNote}${aspectMatch.expect}`;
    } else {
      aspectText = `\u0394\u03bb ${eclDelta.toFixed(1)}\u00b0`;
      badgeText = `NO EXACT ASPECT \u00b7 \u0394\u03bb ${eclDelta.toFixed(1)}\u00b0`;
      badgeClass = "compass-insight-badge is-neutral";
      const nearStr = nearestAspect && nearestGap !== null
        ? ` \u00b7 Nearest: ${nearestAspect.angle}\u00b0 ${nearestAspect.name} (${nearestGap.toFixed(1)}\u00b0 away)`
        : "";
      anglesText = `${labelA}${conA} \u2194 ${labelB}${conB}${sepPart}${nearStr}`;
      meaningText = themeA && themeB
        ? `Highlighting ${keyA} (${themeA}) alongside ${keyB} (${themeB}) \u2014 outside major aspect orb right now, so they operate independently. Anchor A stays pinned: tap any other body to compare.`
        : `Measuring tropical ecliptic separation (\u0394\u03bb ${eclDelta.toFixed(1)}\u00b0) between ${labelA} and ${labelB} \u2014 currently outside major aspect orb.`;
    }
  } else if (mode === "constellation_pair") {
    const sepStr = sepDeg !== null ? `${sepDeg.toFixed(1)}\u00b0` : "\u2014";
    aspectText = sepDeg !== null ? `${sepStr} Fixed Sky Arc` : "Fixed Sky Arc";
    badgeText = `CELESTIAL SEPARATION \u00b7 ${sepStr} ARC`;
    badgeClass = "compass-insight-badge is-neutral is-astronomical";

    const eqA = astroA.equatorial ? ` (${astroA.equatorial.raFormatted}, ${astroA.equatorial.decFormatted})` : "";
    const eqB = astroB.equatorial ? ` (${astroB.equatorial.raFormatted}, ${astroB.equatorial.decFormatted})` : "";
    anglesText = `${labelA}${eqA} \u2194 ${labelB}${eqB} \u00b7 ${sepStr} J2000 great-circle arc`;

    const descA = formatShortLoreTag(labelA, astroA, ctx);
    const descB = formatShortLoreTag(labelB, astroB, ctx);
    const visText = formatVisibilitySentence(labelA, astroA.horizontal, labelB, astroB.horizontal);
    const loreA = resolveLoreForConstellation(astroA.iauCode, labelA, ctx);
    const loreB = resolveLoreForConstellation(astroB.iauCode, labelB, ctx);
    const eraNote = loreA?.era && loreB?.era
      ? ` Catalog origins: ${labelA} \u2014 ${loreA.era}; ${labelB} \u2014 ${loreB.era}.`
      : "";

    meaningText = `True J2000 angular separation between fixed IAU constellation centroids ${descA} and ${descB} is ${sepStr}.${visText ? ` ${visText}` : ""}${eraNote}`;
  } else if (mode === "body_to_constellation") {
    const bodyIsA = isAstroA;
    const bodyPt = bodyIsA ? ptA : ptB;
    const conPt = bodyIsA ? ptB : ptA;
    const bodyLabel = bodyIsA ? labelA : labelB;
    const conLabel = bodyIsA ? labelB : labelA;
    const bodyAstro = bodyIsA ? astroA : astroB;
    const conAstro = bodyIsA ? astroB : astroA;

    const sepStr = sepDeg !== null ? `${sepDeg.toFixed(1)}\u00b0` : "\u2014";
    const conEntityIdx = Number.isInteger(conPt.entityIndex)
      ? conPt.entityIndex
      : (Number.isInteger(conPt.constellationEntityIndex) ? conPt.constellationEntityIndex : null);
    const trueHost = bodyAstro.vec
      ? findIauConstellationForJ2000Vec(bodyAstro.vec, ctx?.catalogs)
      : null;
    const isHosted = trueHost
      ? Boolean(
          (conEntityIdx !== null && trueHost.entityIndex === conEntityIdx) ||
          (conAstro.iauCode && trueHost.iauCode && conAstro.iauCode.toLowerCase() === trueHost.iauCode.toLowerCase())
        )
      : Boolean(
          (conEntityIdx !== null && bodyPt.hostConEntityIndex === conEntityIdx) ||
          (conAstro.constellationName && bodyPt.hostConName && conAstro.constellationName.toLowerCase() === bodyPt.hostConName.toLowerCase())
        );

    aspectText = isHosted
      ? `Inside ${conLabel} (${sepStr} from center)`
      : `${sepStr} Sky Arc to ${conLabel}`;
    badgeText = isHosted
      ? `HOST CONSTELLATION \u00b7 ${sepStr} FROM CENTER`
      : `CELESTIAL SEPARATION \u00b7 ${sepStr} ARC`;
    badgeClass = "compass-insight-badge is-neutral is-astronomical";

    const conEq = conAstro.equatorial
      ? ` \u00b7 ${conLabel} J2000 ${conAstro.equatorial.raFormatted}, ${conAstro.equatorial.decFormatted}`
      : "";
    anglesText = `${labelA} \u2194 ${labelB}${sepText ? ` \u00b7 ${sepText}` : ""}${conEq}`;

    const descCon = formatShortLoreTag(conLabel, conAstro, ctx);
    const visText = formatVisibilitySentence(bodyLabel, bodyAstro.horizontal, conLabel, conAstro.horizontal);
    const actualHostNote = !isHosted && trueHost?.name
      ? ` (${bodyLabel} currently sits inside IAU ${trueHost.name}.)`
      : "";
    const hostClause = isHosted
      ? `${bodyLabel} lies inside the IAU ${conLabel} boundary (${sepStr} from its J2000 centroid).`
      : `${bodyLabel} is ${sepStr} along the celestial sphere from the J2000 centroid of ${descCon}.${actualHostNote}`;
    const loreCon = resolveLoreForConstellation(conAstro.iauCode, conLabel, ctx);
    const loreNote = loreCon?.note ? ` ${loreCon.note}` : "";

    meaningText = `${hostClause}${visText ? ` ${visText}` : ""}${loreNote}`;
  } else {
    const sepStr = sepDeg !== null ? `${sepDeg.toFixed(1)}\u00b0` : "\u2014";
    aspectText = eclDelta !== null
      ? `${sepStr} Arc \u00b7 \u0394\u03bb ${eclDelta.toFixed(1)}\u00b0`
      : `${sepStr} Great-Circle Arc`;
    badgeText = `SKY GEOMETRY \u00b7 ${sepStr} ARC`;
    badgeClass = "compass-insight-badge is-neutral is-astronomical";

    const eqA = astroA.equatorial ? ` (${astroA.equatorial.raFormatted}, ${astroA.equatorial.decFormatted})` : "";
    const eqB = astroB.equatorial ? ` (${astroB.equatorial.raFormatted}, ${astroB.equatorial.decFormatted})` : "";
    const eclPart = eclDelta !== null ? ` \u00b7 \u0394\u03bb ${eclDelta.toFixed(1)}\u00b0` : "";
    anglesText = `${labelA}${eqA} \u2194 ${labelB}${eqB}${sepText ? ` \u00b7 ${sepText}` : ""}${eclPart}`;

    const visText = formatVisibilitySentence(labelA, astroA.horizontal, labelB, astroB.horizontal);
    meaningText = `True J2000 great-circle arc between ${labelA} and ${labelB} is ${sepStr}.${visText ? ` ${visText}` : ""}`;
  }

  return {
    mode,
    sepDeg,
    sepText,
    eclDelta,
    aspectMatch,
    nearestAspect,
    nearestGap,
    aspectText,
    badgeText,
    badgeClass,
    anglesText,
    meaningText,
    astroA,
    astroB,
  };
}

/**
 * Evaluate a single pinned Anchor A readout deterministically before Target B is chosen.
 * Routes constellations & sky points to accurate astronomical metadata (J2000 RA/Dec,
 * live observer altitude/visibility, IAU span, factual lore) and astrological bodies
 * to planetary/chart-angle copy.
 */
export function evaluateCompassAnchor(ptA, ctx = {}) {
  if (!ptA || typeof ptA !== "object") return null;

  const slotTag = ctx?.slotLabel === "B" ? "TARGET B" : "ANCHOR A";
  const slotPhrase = ctx?.slotLabel === "B" ? "Target B" : "Anchor A";
  const otherPhrase = ctx?.slotLabel === "B" ? "Anchor A" : "a second target";
  const labelA = String(ptA.label || ptA.name || slotPhrase).trim();
  const astroA = buildTargetAstroInfo(ptA, ctx);

  if (astroA.isConstellation) {
    const eqPart = astroA.equatorial
      ? `J2000 ${astroA.equatorial.raFormatted}, ${astroA.equatorial.decFormatted}`
      : null;
    const spanPart = astroA.angularRadiusDeg !== null
      ? `~${astroA.angularRadiusDeg.toFixed(1)}\u00b0 radius`
      : null;
    const hzPart = astroA.horizontal
      ? `${astroA.horizontal.aboveHorizon ? "Above" : "Below"} horizon (${astroA.horizontal.altDeg >= 0 ? "+" : ""}${astroA.horizontal.altDeg.toFixed(0)}\u00b0 ${astroA.horizontal.compassDir})`
      : null;
    const metaParts = [eqPart, spanPart, hzPart].filter(Boolean);
    const codeTag = astroA.iauCode ? ` (${astroA.iauCode})` : "";
    const lore = resolveLoreForConstellation(astroA.iauCode, labelA, ctx);
    const loreBits = [];
    if (lore?.meaning && lore.meaning.toLowerCase() !== labelA.toLowerCase()) {
      loreBits.push(`"${lore.meaning}"`);
    }
    if (lore?.era) {
      loreBits.push(lore.era);
    }
    const lorePrefix = loreBits.length > 0 ? `${labelA} (${loreBits.join(" \u00b7 ")}). ` : "";
    const visSentence = formatVisibilitySentence(labelA, astroA.horizontal, null, null);

    return {
      mode: "anchor_constellation",
      badgeText: `${slotTag} PINNED \u00b7 CONSTELLATION`,
      badgeClass: "compass-insight-badge is-armed is-astronomical",
      anglesText: `${labelA}${codeTag}${metaParts.length ? ` \u00b7 ${metaParts.join(" \u00b7 ")}` : ""}`,
      meaningText: `${lorePrefix}${visSentence ? `${visSentence} ` : ""}Pick ${otherPhrase} (constellation, planet, or sky point) to measure true J2000 great-circle separation.`,
      astroA,
    };
  }

  if (astroA.isAstrological) {
    const signA = ptA.tropicalSign || ptA.signName || null;
    const signSuffix = signA && signA !== labelA ? ` (${signA})` : "";
    const keyA = extractBodyArchetypeKey(ptA);
    const themeA = keyA ? COMPASS_BODY_THEMES[keyA] : null;
    return {
      mode: "anchor_astrological",
      badgeText: `${slotTag} PINNED`,
      badgeClass: "compass-insight-badge is-armed",
      anglesText: `${labelA}${signSuffix} \u00b7 Pick ${otherPhrase} (planet, natal placement, or constellation) to measure`,
      meaningText: themeA
        ? `${keyA} speaks to ${themeA}. ${slotPhrase} stays locked on ${labelA} while you compare planetary aspects or sky distances.`
        : `${slotPhrase} is locked on ${labelA}. Pick ${otherPhrase} (planet, natal placement, or constellation) to compare.`,
      astroA,
    };
  }

  const eqPart = astroA.equatorial
    ? `J2000 ${astroA.equatorial.raFormatted}, ${astroA.equatorial.decFormatted}`
    : null;
  const hzPart = astroA.horizontal
    ? `${astroA.horizontal.aboveHorizon ? "Above" : "Below"} horizon (${astroA.horizontal.altDeg >= 0 ? "+" : ""}${astroA.horizontal.altDeg.toFixed(0)}\u00b0 ${astroA.horizontal.compassDir})`
    : null;
  const metaParts = [eqPart, hzPart].filter(Boolean);
  return {
    mode: "anchor_sky_geometry",
    badgeText: `${slotTag} PINNED \u00b7 SKY POINT`,
    badgeClass: "compass-insight-badge is-armed is-astronomical",
    anglesText: `${labelA}${metaParts.length ? ` \u00b7 ${metaParts.join(" \u00b7 ")}` : ""}`,
    meaningText: `${slotPhrase} is locked on ${labelA}. Pick ${otherPhrase} on the sky, in Ephemeris, or in your Natal Chart to measure exact J2000 angular separation.`,
    astroA,
  };
}
