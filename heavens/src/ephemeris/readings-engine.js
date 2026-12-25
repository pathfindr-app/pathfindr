/**
 * Map of the Heavens — Multi-Horizon Ephemeris & Temporal Transit Readings Engine
 * ===============================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Strictly obeys `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *   - Law 1: Real analytical ephemeris positions & catalog vectors only.
 *   - Law 2: Zero null-to-zero coercion (`toFiniteNumberOrNull` on every nullable numeric field).
 *   - Law 3: Strict astronomy vs. astrology domain separation:
 *            meteor showers, visible planets, and equinox/solstice sky mechanics stay in
 *            pure astronomy; tropical ecliptic aspects apply only to planets, nodes, and
 *            verified chart angles (and never to constellations or fixed stars).
 *   - Law 4: Reuses `ephemeris.js`, `astrology.js`, `compass-engine.js`, and
 *            `astro-consensus-matrix.js` without duplicating orbital math or aspect tables.
 *
 * Geocentric vs. Topocentric Note:
 *   - `computeMoonLonAtJdTt(jdTt)` extracts geocentric Meeus Ch. 47 ecliptic longitude
 *     (`eclLonDeg`), ecliptic latitude, and lunar phase metadata from `computeSolarSystem`
 *     with zero duplicated lunar series. (Inside `ephemeris.js`, topocentric parallax shifts
 *     only `raDeg`/`decDeg`/`altDeg`/`azDeg`; `eclLonDeg` and elongation remain geocentric.)
 *   - Live observer horizon angles (`liveMoment.observerAsc`, `liveMoment.observerMc`) and
 *     visible planet Alt/Az are explicitly topocentric for the observer's latitude/longitude.
 *   - When `timeUnknown === true`, natal Rising, Descendant, Midheaven, IC, Whole-Sign houses,
 *     and Hellenistic sect are honestly suppressed (`null` / `"unknown"`).
 */

import { describeProvenanceMethod } from "../ui/reading-card-state.js";
import { ENTITY_SLOTS } from "../contracts.js";
import { PLANET_GLYPHS, resolvePlanetToken } from "../data/celestial-tokens.js";
import * as ephemerisApi from "./ephemeris.js";
import {
  computeBodyEclipticLonDeg,
  computeBodyJ2000UnitVec,
  computeLunarNodes,
  computePlanetRetrogradeState,
  computePluto,
  computeSkyState,
  computeSolarSystem,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
  meanObliquityDeg,
  raDecToAltAz,
  trueObliquityDeg,
} from "./ephemeris.js";
import {
  DEFAULT_BIRTH_PROFILE,
  ZODIAC_SIGNS,
  computeAscendantAndMc,
  computeBirthChart,
  eclipticLonToZodiac,
  lonToTropicalSignParts,
} from "./astrology.js";
import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  evaluateCompassMeasurement,
  findCompassAspectForDelta,
  getCanonicalAspectOrb,
  mod360,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "./compass-engine.js";
import {
  CONSENSUS_BODIES,
  CONSENSUS_HOUSES,
  CONSENSUS_SIGNS,
  computeAspectDirectionality,
  getPlanetaryFluency,
} from "../data/astro-consensus-matrix.js";
import {
  OWNER_EBOOK_WISHLIST,
  SOURCE_CITATIONS,
  getCitationById,
  resolveCitations,
  verifyCitationIds,
} from "../data/astro-citations.js";
import {
  LUNAR_PHASE_DEFINITIONS,
  METEOR_SHOWERS,
  SEASONAL_MARKERS,
  SYNODIC_ORBITAL_FACTS,
  isSolarLonInSpan,
  shortestSolarLonDeltaDeg,
} from "../data/sky-events-catalog.js";
import {
  CLICHE_BLOCKLIST,
  LIFE_ARENAS,
  arenaForHouse,
  getHouseArenaDetail,
  lookupGlobalAspectInterpretation,
  lookupLunationInterpretation,
  lookupMeteorShowerNote,
  lookupSeasonalMarkerNote,
  lookupSignIngressInterpretation,
  lookupStationInterpretation,
  lookupTransitInterpretation,
  validateAntiClicheText,
} from "../data/transit-interpretations-db.js";
import {
  PRIMARY_SOURCE_PASSAGES,
  checkPlanetaryJoy,
  computeAnnualProfection,
  detectMutualReception,
  evaluateClassicalDignity,
  evaluateSolarCondition,
  getPrimarySourcePassage,
  resolvePrimaryPassages,
} from "../data/classical-rules-db.js";

// =============================================================================
// 1. CONSTANTS, HORIZONS & ALIAS NORMALIZATION
// =============================================================================

export const READINGS_ENGINE_VERSION = "1.1.0";

const FALLBACK_DELTA_T_DAYS = 69.2 / 86400.0;

function getDeltaTDays(jdUtc) {
  const fn = ephemerisApi?.computeDeltaTSec;
  if (typeof fn === "function") {
    const sec = toFiniteNumberOrNull(fn(jdUtc));
    if (sec !== null) return sec / 86400.0;
  }
  return FALLBACK_DELTA_T_DAYS;
}
const UNIX_EPOCH_JD = 2440587.5;
const MS_PER_DAY = 86400000.0;
const MEAN_SOLAR_DEG_PER_DAY = 0.98564736;
const MINUTES_PER_DAY = 1440.0;
const LIVE_LOOKAHEAD_DAYS = 15.0 / MINUTES_PER_DAY;
const MOON_CACHE_KEY_SCALE = 100000; // ~0.86s resolution
const MOON_CACHE_MAX_ENTRIES = 1024;

const MONTHS_SHORT = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const PLANET_SYMBOLS = PLANET_GLYPHS;
export { resolvePlanetToken };

const INGRESS_BODIES = Object.freeze([
  "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);
const STATION_BODIES = Object.freeze([
  "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);
const PERSONAL_PLANETS = new Set(["Sun", "Moon", "Mercury", "Venus", "Mars"]);
const ANGLES_SET = new Set(["Ascendant", "Descendant", "Midheaven", "IC"]);
const DIURNAL_PLANETS = Object.freeze(["Sun", "Jupiter", "Saturn"]);
const NOCTURNAL_PLANETS = Object.freeze(["Moon", "Venus", "Mars"]);
const SECT_CITATIONS = Object.freeze([
  "dorotheus_carmen",
  "valens_anthologies",
  "brennan_hellenistic",
]);

const PLANET_ARENA_FALLBACK = Object.freeze({
  Sun: "career",
  Saturn: "career",
  Jupiter: "career",
  Midheaven: "career",
  Venus: "relationships",
  Moon: "relationships",
  Mars: "relationships",
  Descendant: "relationships",
  Mercury: "inner",
  Neptune: "inner",
  Pluto: "inner",
  Uranus: "inner",
  "North Node": "inner",
  "South Node": "inner",
  Ascendant: "inner",
  IC: "inner",
});

const ARENA_FALLBACK_META = Object.freeze({
  career: Object.freeze({ id: "career", label: "Work & Direction" }),
  relationships: Object.freeze({ id: "relationships", label: "Bonds & Exchange" }),
  inner: Object.freeze({ id: "inner", label: "Mind & Inner Rhythm" }),
});

// Single aspect source derived from compass-engine.js (Law 4)
const MAJOR_ASPECTS = Object.freeze(COMPASS_ASPECTS.filter((a) => a.major));
const MAJOR_ASPECT_SIGNED_TARGETS = Object.freeze(
  MAJOR_ASPECTS.map((aspect) =>
    Object.freeze({
      aspect,
      targets: aspect.angle === 0
        ? Object.freeze([0])
        : aspect.angle === 180
          ? Object.freeze([180])
          : Object.freeze([aspect.angle, -aspect.angle]),
    })
  )
);

const BODY_IMPORTANCE_WEIGHT = Object.freeze({
  Pluto: 10.0,
  Neptune: 9.2,
  Uranus: 9.0,
  Saturn: 8.6,
  Jupiter: 8.0,
  Mars: 6.8,
  Venus: 6.4,
  Mercury: 6.0,
  Sun: 7.4,
  Moon: 5.0,
  Ascendant: 7.6,
  Midheaven: 7.4,
  Descendant: 6.6,
  IC: 6.4,
  "North Node": 6.2,
  "South Node": 5.8,
});

const LUNATION_TARGETS = Object.freeze([
  Object.freeze({ angle: 0, phaseName: "New Moon", illumPct: 0 }),
  Object.freeze({ angle: 90, phaseName: "First Quarter", illumPct: 50 }),
  Object.freeze({ angle: 180, phaseName: "Full Moon", illumPct: 100 }),
  Object.freeze({ angle: 270, phaseName: "Last Quarter", illumPct: 50 }),
]);

export const READING_HORIZONS = Object.freeze({
  now: Object.freeze({
    id: "now",
    label: "Right Now",
    shortLabel: "Now",
    days: 1 / 24,
    cadenceLabel: "Live Minute",
  }),
  "24h": Object.freeze({
    id: "24h",
    label: "Today \u00b7 24h",
    shortLabel: "24h",
    days: 1,
    cadenceLabel: "24-Hour Arc",
  }),
  "7d": Object.freeze({
    id: "7d",
    label: "7 Days",
    shortLabel: "7 Days",
    days: 7,
    cadenceLabel: "Weekly Arc",
  }),
  "30d": Object.freeze({
    id: "30d",
    label: "30 Days",
    shortLabel: "30 Days",
    days: 30,
    cadenceLabel: "Lunar Month",
  }),
});

const HORIZON_ALIASES = Object.freeze({
  now: "now",
  live: "now",
  rightnow: "now",
  right_now: "now",
  "right-now": "now",
  minute: "now",
  "24h": "24h",
  "24hr": "24h",
  "1d": "24h",
  today: "24h",
  daily: "24h",
  day: "24h",
  "7d": "7d",
  week: "7d",
  week7: "7d",
  weekly: "7d",
  "30d": "30d",
  month: "30d",
  month30: "30d",
  monthly: "30d",
  lunar: "30d",
});

export function normalizeReadingHorizon(horizon = "24h") {
  if (typeof horizon !== "string") return "24h";
  const key = horizon.trim().toLowerCase().replace(/\s+/g, "_");
  return HORIZON_ALIASES[key] || "24h";
}

export function normalizeReadingMode(mode = "personal") {
  if (typeof mode !== "string") return "personal";
  const key = mode.trim().toLowerCase();
  if (
    key === "global" ||
    key === "sky" ||
    key === "weather" ||
    key === "sky_weather" ||
    key === "mundane"
  ) {
    return "global";
  }
  return "personal";
}

// =============================================================================
// 2. STRICT MATH, TIME, CITATION & PROVENANCE HELPERS
// =============================================================================

const _moonStateCache = new Map();

function wrapSigned180(deg) {
  const d = toFiniteNumberOrNull(deg);
  if (d === null) return null;
  const w = (((d + 180.0) % 360.0) + 360.0) % 360.0 - 180.0;
  return w === 0 ? 0 : w;
}

// Fast internal wrap for numbers already validated finite via toFiniteNumberOrNull.
function wrapSigned180Finite(d) {
  const w = (((d + 180.0) % 360.0) + 360.0) % 360.0 - 180.0;
  return w === 0 ? 0 : w;
}

function jdUtcToIsoUtc(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return null;
  const d = new Date(Math.round((jd - UNIX_EPOCH_JD) * MS_PER_DAY));
  if (!Number.isFinite(d.getTime())) return null;
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function formatAstroYearLabel(year) {
  if (!Number.isInteger(year)) return String(year);
  return year <= 0 ? `${1 - year} BCE` : String(year);
}

function formatIsoYearField(year) {
  if (!Number.isInteger(year)) return String(year);
  return year < 0
    ? `-${String(Math.abs(year)).padStart(4, "0")}`
    : String(year).padStart(4, "0");
}

function formatIsoLocalParts(isoLocal, tzOffsetStr = "+00:00") {
  if (typeof isoLocal !== "string") {
    return { dateLabel: null, timeLabel: null, dateTimeLabel: null, tzOffsetStr };
  }
  const m = /^([+-]?\d{1,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(isoLocal);
  if (!m) {
    return { dateLabel: isoLocal, timeLabel: null, dateTimeLabel: isoLocal, tzOffsetStr };
  }
  const year = parseInt(m[1], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const hh = m[4];
  const mm = m[5];
  const monthName = MONTHS_SHORT[monthIdx] || m[2];
  const dateLabel = `${monthName} ${day}, ${formatAstroYearLabel(year)}`;
  const timeLabel = `${hh}:${mm}`;
  const dateTimeLabel = `${monthName} ${day} \u00b7 ${timeLabel}`;
  return { dateLabel, timeLabel, dateTimeLabel, tzOffsetStr };
}

function formatTzOffsetFromMin(min) {
  const m = toFiniteNumberOrNull(min);
  if (m === null) return null;
  const rounded = Math.round(m);
  const sign = rounded < 0 ? "-" : "+";
  const abs = Math.abs(rounded);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

function sanitizeTzOffsetStr(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "+00:00";
  const trimmed = raw.trim().replace(/\u2212/g, "-");
  try {
    computeTimeState({ jdUtc: 2451545.0, tzOffsetStr: trimmed, lonDeg: 0 });
    return trimmed;
  } catch {
    return "+00:00";
  }
}

function normalizeIanaOffsetToken(rawTzName) {
  const cleaned = String(rawTzName || "")
    .replace(/\u2212/g, "-")
    .replace(/^GMT/i, "")
    .replace(/^UTC/i, "")
    .trim();
  if (!cleaned) return "+00:00";
  const m = /^([+-])(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?$/.exec(cleaned);
  if (!m) return sanitizeTzOffsetStr(cleaned);
  const sign = m[1] === "-" ? -1 : 1;
  const hh = parseInt(m[2], 10);
  const mm = parseInt(m[3] || "0", 10);
  const ss = parseInt(m[4] || "0", 10);
  return formatTzOffsetFromMin(sign * (hh * 60 + mm + Math.round(ss / 60))) || "+00:00";
}

function formatWithIanaTz(jdUtc, ianaTz) {
  if (typeof ianaTz !== "string" || !ianaTz.trim()) return null;
  const dateObj = new Date(Math.round((jdUtc - UNIX_EPOCH_JD) * MS_PER_DAY));
  if (!Number.isFinite(dateObj.getTime())) return null;
  try {
    const isAncient = dateObj.getUTCFullYear() <= 0;
    const fmtOpts = {
      timeZone: ianaTz.trim(),
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "longOffset",
    };
    if (isAncient) fmtOpts.era = "short";
    const parts = new Intl.DateTimeFormat("en-US", fmtOpts).formatToParts(dateObj);
    const get = (type) => parts.find((p) => p.type === type)?.value || "";
    const monthName = get("month");
    const day = get("day");
    const rawYearNum = parseInt(get("year"), 10);
    const eraRaw = get("era").toUpperCase();
    const isBce = eraRaw === "BC" || eraRaw === "BCE" || (isAncient && !eraRaw && dateObj.getUTCFullYear() <= 0);
    const astroYear = Number.isInteger(rawYearNum)
      ? (isBce ? 1 - Math.abs(rawYearNum) : rawYearNum)
      : dateObj.getUTCFullYear();
    const hhRaw = get("hour");
    const hh = hhRaw === "24" ? "00" : hhRaw.padStart(2, "0");
    const mm = get("minute").padStart(2, "0");
    const ss = (get("second") || "00").padStart(2, "0");
    const resolvedOffset = normalizeIanaOffsetToken(get("timeZoneName"));
    const monthIdx = MONTHS_SHORT.findIndex((m) => m.toLowerCase() === monthName.slice(0, 3).toLowerCase());
    const monthNum = monthIdx >= 0 ? String(monthIdx + 1).padStart(2, "0") : "01";
    const isoLocal = `${formatIsoYearField(astroYear)}-${monthNum}-${String(day).padStart(2, "0")}T${hh}:${mm}:${ss}${resolvedOffset}`;
    const dayInt = parseInt(day, 10);
    return {
      isoLocal,
      dateLabel: `${monthName.slice(0, 3)} ${dayInt}, ${formatAstroYearLabel(astroYear)}`,
      timeLabel: `${hh}:${mm}`,
      dateTimeLabel: `${monthName.slice(0, 3)} ${dayInt} \u00b7 ${hh}:${mm}`,
      tzOffsetStr: resolvedOffset,
      ianaTz: ianaTz.trim(),
    };
  } catch {
    return null;
  }
}

function buildTimestamp(jdUtc, startJdUtc, tzOffsetStr = "+00:00", ianaTz = null) {
  const safeJd = toFiniteNumberOrNull(jdUtc);
  const safeStart = toFiniteNumberOrNull(startJdUtc);
  const safeTz = sanitizeTzOffsetStr(tzOffsetStr);
  if (safeJd === null) {
    return {
      jdUtc: null,
      isoUtc: null,
      isoLocal: null,
      dateLabel: null,
      timeLabel: null,
      dateTimeLabel: null,
      tzOffsetStr: safeTz,
      ianaTz: typeof ianaTz === "string" && ianaTz.trim() ? ianaTz.trim() : null,
      offsetDays: null,
      offsetHours: null,
    };
  }
  const ts = computeTimeState({ jdUtc: safeJd, tzOffsetStr: safeTz, lonDeg: 0 });
  const ianaParts = formatWithIanaTz(safeJd, ianaTz);
  const localParts = ianaParts || formatIsoLocalParts(ts.datetimeLocal, safeTz);
  const offsetDays = safeStart !== null ? safeJd - safeStart : null;
  const offsetHours = offsetDays !== null ? offsetDays * 24.0 : null;
  return {
    jdUtc: safeJd,
    isoUtc: ts.datetimeUtc,
    isoLocal: ianaParts ? ianaParts.isoLocal : ts.datetimeLocal,
    dateLabel: localParts.dateLabel,
    timeLabel: localParts.timeLabel,
    dateTimeLabel: localParts.dateTimeLabel,
    tzOffsetStr: ianaParts ? ianaParts.tzOffsetStr : safeTz,
    ianaTz: ianaParts ? ianaParts.ianaTz : null,
    offsetDays,
    offsetHours,
  };
}

function formatOffsetLabel(offsetDays, offsetHours) {
  const d = toFiniteNumberOrNull(offsetDays);
  const h = toFiniteNumberOrNull(offsetHours);
  if (d === null || h === null) return "";
  if (Math.abs(h) < 0.08) return "Now";
  if (Math.abs(h) < 1.0) {
    const mins = Math.max(1, Math.round(Math.abs(h) * 60));
    return h >= 0 ? `In ${mins}m` : `${mins}m ago`;
  }
  if (Math.abs(d) < 1.5) {
    return h >= 0 ? `In ${h.toFixed(1)}h` : `${Math.abs(h).toFixed(1)}h ago`;
  }
  return d >= 0 ? `In ${d.toFixed(1)}d` : `${Math.abs(d).toFixed(1)}d ago`;
}

function formatDegInSign(lonDeg) {
  return lonToTropicalSignParts(lonDeg)?.degFormatted ?? null;
}

function getSignObjectByIndex(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx > 11) return null;
  return ZODIAC_SIGNS[idx] || null;
}

function getEntityIndexForBody(bodyName, natalTarget = null) {
  if (bodyName === "North Node") return ENTITY_SLOTS.NORTH_NODE;
  if (bodyName === "South Node") return ENTITY_SLOTS.SOUTH_NODE;
  if (Object.prototype.hasOwnProperty.call(ENTITY_SLOTS.PLANET_IDS, bodyName)) {
    return ENTITY_SLOTS.PLANET_IDS[bodyName];
  }
  const ent = natalTarget?.entityIndex;
  return Number.isInteger(ent) ? ent : null;
}

function dedupeEntityIds(ids) {
  const out = [];
  for (const raw of ids) {
    if (Number.isInteger(raw) && raw > 0 && raw < ENTITY_SLOTS.MAX_ENTITIES && !out.includes(raw)) {
      out.push(raw);
    }
  }
  return out;
}

function dedupeCitationIds(ids) {
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  if (typeof verifyCitationIds === "function" && SOURCE_CITATIONS && Object.keys(SOURCE_CITATIONS).length > 0) {
    const check = verifyCitationIds(out);
    if (check && Array.isArray(check.valid)) {
      return check.valid;
    }
    if (Array.isArray(check)) {
      return out.filter((id) => Boolean(getCitationById?.(id)));
    }
  }
  return out.filter((id) => !SOURCE_CITATIONS || Boolean(getCitationById?.(id)) || id.length > 0);
}

function safeResolveCitationObjects(ids) {
  const cleanIds = dedupeCitationIds(ids);
  if (typeof resolveCitations === "function") {
    const resolved = resolveCitations(cleanIds);
    if (Array.isArray(resolved)) return resolved;
  }
  return cleanIds.map((id) => getCitationById?.(id)).filter(Boolean);
}

function extractInterpretationFields(raw, fallback = {}) {
  if (!raw) {
    return {
      headline: fallback.headline || "",
      summary: fallback.summary || "",
      detail: fallback.detail || "",
      actionCue: fallback.actionCue || "",
      traditionNote: fallback.traditionNote || "",
      nuanceNote: "",
      motionPhaseNote: "",
      practicalFocus: "",
      focusNote: "",
      reflectionPrompt: "",
      traditionalPrinciple: "",
      astronomyNote: "",
      mundaneTheme: "",
      observingNote: "",
      tradition: null,
      citations: dedupeCitationIds(fallback.citations || []),
    };
  }
  if (typeof raw === "string") {
    return {
      headline: fallback.headline || "",
      summary: raw,
      detail: fallback.detail || "",
      actionCue: fallback.actionCue || "",
      traditionNote: fallback.traditionNote || "",
      nuanceNote: "",
      motionPhaseNote: "",
      practicalFocus: "",
      focusNote: "",
      reflectionPrompt: "",
      traditionalPrinciple: "",
      astronomyNote: "",
      mundaneTheme: "",
      observingNote: "",
      tradition: null,
      citations: dedupeCitationIds(fallback.citations || []),
    };
  }
  const headline = raw.headline || raw.title || raw.label || fallback.headline || "";
  const summary =
    raw.summary || raw.body || raw.text || raw.meaning || raw.note || raw.copy || fallback.summary || "";
  const nuanceNote = raw.nuanceNote || raw.nuance || "";
  const motionPhaseNote = raw.motionPhaseNote || "";
  const practicalFocus = raw.practicalFocus || "";
  const focusNote = raw.focusNote || "";
  const reflectionPrompt = raw.reflectionPrompt || "";
  const traditionalPrinciple = raw.traditionalPrinciple || "";
  const astronomyNote = raw.astronomyNote || "";
  const mundaneTheme = raw.mundaneTheme || "";
  const observingNote = raw.observingNote || "";
  const tradition = raw.tradition ?? null;
  const detail =
    nuanceNote ||
    practicalFocus ||
    focusNote ||
    mundaneTheme ||
    astronomyNote ||
    observingNote ||
    raw.detail ||
    raw.guidance ||
    fallback.detail ||
    "";
  const actionCue = practicalFocus || focusNote || raw.actionCue || raw.action || raw.cue || fallback.actionCue || "";
  const traditionNote =
    traditionalPrinciple ||
    raw.traditionNote ||
    (typeof tradition === "string" ? tradition : "") ||
    raw.basis ||
    fallback.traditionNote ||
    "";
  const rawCitations = Array.isArray(raw.citations)
    ? raw.citations
    : Array.isArray(raw.citationIds)
      ? raw.citationIds
      : [];
  const citations = dedupeCitationIds([...rawCitations, ...(fallback.citations || [])]);
  return {
    headline,
    summary,
    detail,
    actionCue,
    traditionNote,
    nuanceNote,
    motionPhaseNote,
    practicalFocus,
    focusNote,
    reflectionPrompt,
    traditionalPrinciple,
    astronomyNote,
    mundaneTheme,
    observingNote,
    tradition,
    citations,
  };
}

function resolveHouseForSign(signIdx, natalChart) {
  if (!natalChart || natalChart.timeUnknown === true || !natalChart.risingSign) {
    return null;
  }
  const risingIdx = toFiniteNumberOrNull(natalChart.risingSign.index);
  const sIdx = toFiniteNumberOrNull(signIdx);
  if (risingIdx === null || sIdx === null) return null;
  return (((Math.floor(sIdx) - Math.floor(risingIdx)) % 12) + 12) % 12 + 1;
}

function resolveArena({ houseNum, bodyName, timeUnknown }) {
  if (!timeUnknown && houseNum !== null && Number.isInteger(houseNum) && houseNum >= 1 && houseNum <= 12) {
    const id = arenaForHouse(houseNum) || PLANET_ARENA_FALLBACK[bodyName] || "inner";
    const meta = LIFE_ARENAS?.[id] || ARENA_FALLBACK_META[id] || { id, label: id };
    const houseDetail = getHouseArenaDetail(houseNum);
    return {
      arena: id,
      arenaLabel: meta.label || meta.title || ARENA_FALLBACK_META[id]?.label || id,
      arenaSource: "house",
      houseTheme: houseDetail?.theme || CONSENSUS_HOUSES?.[houseNum]?.theme || null,
    };
  }
  const fallbackId = PLANET_ARENA_FALLBACK[bodyName] || "inner";
  const meta = LIFE_ARENAS?.[fallbackId] || ARENA_FALLBACK_META[fallbackId] || { id: fallbackId, label: fallbackId };
  return {
    arena: fallbackId,
    arenaLabel: meta.label || meta.title || ARENA_FALLBACK_META[fallbackId]?.label || fallbackId,
    arenaSource: "planetary_domain",
    houseTheme: null,
  };
}

function sanitizeAntiCliche(text, auditBucket = null) {
  if (typeof text !== "string" || !text.trim()) return text;
  if (typeof validateAntiClicheText === "function" && Array.isArray(CLICHE_BLOCKLIST)) {
    const check = validateAntiClicheText(text);
    if (check && check.passed === false && Array.isArray(auditBucket)) {
      auditBucket.push({
        excerpt: text.slice(0, 120),
        violations: Array.isArray(check.violations) ? [...check.violations] : [],
      });
    }
  }
  return text;
}

function jdSortVal(v) {
  const n = toFiniteNumberOrNull(v);
  return n !== null ? n : Number.POSITIVE_INFINITY;
}

function dedupeIds(ids) {
  const seen = new Set();
  const out = [];
  for (const raw of ids) {
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function safeResolvePrimaryPassages(ids) {
  const cleanIds = dedupeIds(ids);
  if (cleanIds.length === 0) return [];
  if (typeof resolvePrimaryPassages === "function") {
    const resolved = resolvePrimaryPassages(cleanIds);
    if (Array.isArray(resolved)) return resolved;
  }
  return cleanIds
    .map((id) => (typeof getPrimarySourcePassage === "function" ? getPrimarySourcePassage(id) : PRIMARY_SOURCE_PASSAGES?.[id]))
    .filter(Boolean);
}

/**
 * Meeus Ch. 54 / Danjon shadow-cone eclipse classification at an exact New Moon
 * or Full Moon peak using actual lunar ecliptic latitude (`moonLatDeg`),
 * geocentric lunar distance (`distKm`), and Earth's orbital solar semi-diameter.
 * Strict Law 2: returns `null` if any required coordinate is non-finite.
 */
function classifyEclipse(phaseName, sunLonDeg, peakJdTt, moonLatDeg = null, distKmRaw = null) {
  if (phaseName !== "New Moon" && phaseName !== "Full Moon") return null;
  const sunLon = toFiniteNumberOrNull(sunLonDeg);
  const t = toFiniteNumberOrNull(peakJdTt);
  const beta = toFiniteNumberOrNull(moonLatDeg);
  const distKm = toFiniteNumberOrNull(distKmRaw);
  if (sunLon === null || t === null || beta === null || distKm === null || distKm <= 6378.137) {
    return null;
  }

  const nodes = computeLunarNodes(t);
  const dNorth = computeEclipticDeltaDeg(sunLon, nodes?.trueNorthLonDeg);
  const dSouth = computeEclipticDeltaDeg(sunLon, nodes?.trueSouthLonDeg);
  const nodeDeltaDeg = (dNorth !== null && dSouth !== null) ? Math.min(dNorth, dSouth) : null;

  // Exact lunar horizontal parallax, semi-diameter, and Earth-orbit solar semi-diameter (Meeus Ch. 54)
  const radToDeg = 180.0 / Math.PI;
  const piMoon = Math.asin(6378.137 / distKm) * radToDeg;
  const piSun = 0.002442;
  const sMoon = 0.272481 * piMoon;
  const tCenturies = (t - 2451545.0) / 36525.0;
  const meanSunAnomRad = ((357.52911 + 35999.05029 * tCenturies) * Math.PI) / 180.0;
  const sunDistAu = 1.00014 - 0.01671 * Math.cos(meanSunAnomRad) - 0.00014 * Math.cos(2.0 * meanSunAnomRad);
  const sSun = 0.266564 / sunDistAu;

  // Closest-approach angular separation perpendicular to lunar orbital inclination (~5.145°)
  const minSepDeg = Math.abs(beta) * 0.99597;

  if (phaseName === "New Moon") {
    const solarLimitDeg = piMoon - piSun + sMoon + sSun;
    if (minSepDeg <= solarLimitDeg - 0.015) {
      return {
        isEclipse: true,
        kind: "solar_eclipse",
        label: "Solar Eclipse",
        nodeDeltaDeg,
        moonLatDeg: beta,
        minSepDeg,
        limitDeg: solarLimitDeg,
        passageId: "eclipse_nodal_limit",
      };
    }
    if (minSepDeg <= solarLimitDeg + 0.015) {
      return {
        isEclipse: true,
        kind: "possible_solar_eclipse",
        label: "Grazing Solar Eclipse",
        nodeDeltaDeg,
        moonLatDeg: beta,
        minSepDeg,
        limitDeg: solarLimitDeg,
        passageId: "eclipse_nodal_limit",
      };
    }
    return null;
  }

  // Full Moon — Danjon 2% atmospheric shadow enlargement (Meeus Ch. 54)
  const sUmbra = 1.02 * (piMoon + piSun - sSun);
  const sPenum = 1.02 * (piMoon + piSun + sSun);
  if (minSepDeg <= sUmbra + sMoon) {
    return {
      isEclipse: true,
      kind: "lunar_eclipse",
      label: "Lunar Eclipse",
      nodeDeltaDeg,
      moonLatDeg: beta,
      minSepDeg,
      limitDeg: sUmbra + sMoon,
      passageId: "eclipse_nodal_limit",
    };
  }
  if (minSepDeg <= sPenum + sMoon) {
    return {
      isEclipse: true,
      kind: "penumbral_lunar_eclipse",
      label: "Penumbral Lunar Eclipse",
      nodeDeltaDeg,
      moonLatDeg: beta,
      minSepDeg,
      limitDeg: sPenum + sMoon,
      passageId: "eclipse_nodal_limit",
    };
  }
  return null;
}

/**
 * Meeus Ch. 47/50 geocentric lunar distance classification (perigee/apogee).
 */
function classifyLunarDistance(phaseName, distKmRaw) {
  const distKm = toFiniteNumberOrNull(distKmRaw);
  if (distKm !== null && distKm <= 362000) {
    return {
      kind: "perigee",
      distKm: Math.round(distKm),
      label: phaseName === "Full Moon" ? "Near Perigee (Supermoon)" : "Near Perigee",
      passageId: "lunar_perigee_apogee",
    };
  }
  if (distKm !== null && distKm >= 404000) {
    return {
      kind: "apogee",
      distKm: Math.round(distKm),
      label: phaseName === "Full Moon" ? "Near Apogee (Micromoon)" : "Near Apogee",
      passageId: "lunar_perigee_apogee",
    };
  }
  return {
    kind: "average",
    distKm: distKm !== null ? Math.round(distKm) : null,
    label: null,
    passageId: null,
  };
}

function computeBodyEclLatDegAtJdTt(bodyName, jdTt) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null || typeof bodyName !== "string") return null;
  const vec = computeBodyJ2000UnitVec(bodyName, t);
  if (!Array.isArray(vec) || vec.length < 3) return null;
  const eps0 = (23.4392911 * Math.PI) / 180.0;
  const sinBeta = Math.max(-1, Math.min(1, -vec[1] * Math.sin(eps0) + vec[2] * Math.cos(eps0)));
  return (Math.asin(sinBeta) * 180.0) / Math.PI;
}

function buildClassicalCondition({
  tBody,
  transitLonDeg,
  targetBody,
  targetLonDeg,
  sunLonDeg,
  chartSect,
  transitHouse,
  isPersonal,
  timeUnknown,
  peakJdTt = null,
}) {
  const dignity = evaluateClassicalDignity(tBody, transitLonDeg, chartSect || "unknown") || null;
  const sunDeltaCheck = computeEclipticDeltaDeg(transitLonDeg, sunLonDeg);
  const planetLatDeg = sunDeltaCheck !== null && sunDeltaCheck <= 0.3 && peakJdTt !== null
    ? computeBodyEclLatDegAtJdTt(tBody, peakJdTt)
    : null;
  const solarCondition = evaluateSolarCondition(tBody, transitLonDeg, sunLonDeg, planetLatDeg) || null;
  const receptionRaw = targetBody && toFiniteNumberOrNull(targetLonDeg) !== null
    ? detectMutualReception(tBody, transitLonDeg, targetBody, targetLonDeg)
    : null;
  const mutualReception = receptionRaw?.active ? receptionRaw : null;
  const joyRaw = isPersonal && !timeUnknown && transitHouse !== null
    ? checkPlanetaryJoy(tBody, transitHouse, timeUnknown)
    : null;
  const planetaryJoy = joyRaw?.inJoy ? joyRaw : null;

  const extraPassageIds = [];
  const extraCitationIds = [];
  if (dignity) {
    extraPassageIds.push(dignity.passageId || "essential_dignity");
    if (Array.isArray(dignity.citations)) extraCitationIds.push(...dignity.citations);
  }
  if (solarCondition?.isNotable) {
    extraPassageIds.push(solarCondition.passageId || "cazimi_combust");
    if (Array.isArray(solarCondition.citations)) extraCitationIds.push(...solarCondition.citations);
  }
  if (mutualReception) {
    extraPassageIds.push(mutualReception.passageId || "mutual_reception");
    if (Array.isArray(mutualReception.citations)) extraCitationIds.push(...mutualReception.citations);
  }
  if (planetaryJoy) {
    extraPassageIds.push(planetaryJoy.passageId || "planetary_joys");
    if (Array.isArray(planetaryJoy.citations)) extraCitationIds.push(...planetaryJoy.citations);
  }

  return {
    classicalCondition: {
      dignity,
      solarCondition,
      mutualReception,
      planetaryJoy,
    },
    extraPassageIds: dedupeIds(extraPassageIds),
    extraCitationIds: dedupeIds(extraCitationIds),
  };
}

const CLASSICAL_DIGNITY_LABELS = Object.freeze({
  "Domicile & Exaltation": "Domicile & Exaltation \u00b7 classical ruler",
  Domicile: "Domicile \u00b7 classical ruler",
  Exaltation: "Exaltation \u00b7 honored guest",
  "Detriment & Fall": "Detriment & Fall \u00b7 contrasting terrain",
  Detriment: "Detriment \u00b7 opposite domicile",
  Fall: "Fall \u00b7 opposite exaltation",
  Triplicity: "Triplicity \u00b7 elemental ally",
  Bound: "Egyptian Bound \u00b7 term dignity",
  Face: "Chaldean Face \u00b7 decan dignity",
  "Triplicity (Sect Unknown)": "Triplicity (sect unknown)",
  Peregrine: "Peregrine \u00b7 no essential dignity",
});

const CLASSICAL_DIGNITY_NOTES = Object.freeze({
  "Domicile & Exaltation": "governs its own sign and stands exalted in classical essential dignity",
  Domicile: "governs its own sign with direct classical authority",
  Exaltation: "stands exalted as an honored guest in classical dignity",
  "Detriment & Fall": "operates opposite both domicile and exaltation, requiring deliberate craft",
  Detriment: "operates opposite its classical domicile sign",
  Fall: "operates opposite its classical exaltation sign",
  Triplicity: "holds classical triplicity dignity within its elemental team",
  Bound: "holds Egyptian bound (term) dignity at this degree",
  Face: "holds Chaldean face (decan) dignity at this degree",
  "Triplicity (Sect Unknown)": "is a triplicity ruler of this element (exact triplicity weight requires birth time for sect)",
  Peregrine: "holds no classical essential dignity at this degree and takes cues from the sign ruler",
});

/**
 * Derive unified `dignity` metadata without contradicting `classicalDignity`:
 * - Classical seven planets (when `classicalDignity` is evaluated) inherit `classical_hellenistic`
 *   status (`kind`, `primaryStatus`, `score`, `isPeregrine`, `components`).
 * - Outer planets (Uranus, Neptune, Pluto) fall back cleanly to `modernRulership` (`modern_psychological`).
 */
function deriveUnifiedDignity(classicalDignity, modernRulership) {
  if (!classicalDignity) return modernRulership || null;
  const primaryStatus = classicalDignity.primaryStatus || "Peregrine";
  const score = toFiniteNumberOrNull(classicalDignity.score);
  const scoreLabel = score !== null ? ` (${score >= 0 ? "+" : ""}${score})` : "";
  const compKinds = new Set(
    Array.isArray(classicalDignity.components) ? classicalDignity.components.map((c) => c?.kind) : []
  );
  return {
    system: classicalDignity.system || "classical_hellenistic",
    kind: primaryStatus,
    primaryStatus,
    score,
    isPeregrine: Boolean(classicalDignity.isPeregrine),
    isDomicile: compKinds.has("domicile"),
    isExaltation: compKinds.has("exaltation"),
    isDetriment: compKinds.has("detriment"),
    isFall: compKinds.has("fall"),
    components: Array.isArray(classicalDignity.components) ? classicalDignity.components : [],
    label: `${CLASSICAL_DIGNITY_LABELS[primaryStatus] || primaryStatus}${scoreLabel}`,
    note: CLASSICAL_DIGNITY_NOTES[primaryStatus] || modernRulership?.note || "",
  };
}

// =============================================================================
// 3. HELLENISTIC SECT (Strict Honest `timeUnknown` Handling)
// =============================================================================

export function computeHellenisticSect(natalChart) {
  const unknownResult = {
    sect: "unknown",
    label: "Sect Unknown (Birth Time Required)",
    reason:
      "Birth time unknown \u2014 Hellenistic sect requires knowing whether the Sun was above or below the horizon at birth.",
    sunAltDeg: null,
    sectLight: null,
    beneficOfSect: null,
    maleficOfSect: null,
    diurnalPlanets: [],
    nocturnalPlanets: [],
    inSectPlanets: [],
    outOfSectPlanets: [],
    mercuryRule: null,
    citations: dedupeCitationIds(SECT_CITATIONS),
  };

  if (!natalChart || natalChart.timeUnknown === true || !Array.isArray(natalChart.placements)) {
    return unknownResult;
  }

  const sunPlacement = natalChart.placements.find((p) => p && p.name === "Sun");
  const sunAltDeg = toFiniteNumberOrNull(sunPlacement?.altDeg);
  if (sunAltDeg === null) {
    return {
      ...unknownResult,
      reason:
        "Birth Sun altitude unavailable \u2014 Hellenistic sect requires a verified local horizon altitude at birth.",
    };
  }

  const isDay = sunAltDeg >= 0.0;
  return {
    sect: isDay ? "day" : "night",
    label: isDay ? "Day Chart (Diurnal Sect)" : "Night Chart (Nocturnal Sect)",
    reason: isDay
      ? `Birth Sun sat above the local horizon (+${sunAltDeg.toFixed(1)}\u00b0 altitude), placing the chart in the diurnal sect.`
      : `Birth Sun sat below the local horizon (${sunAltDeg.toFixed(1)}\u00b0 altitude), placing the chart in the nocturnal sect.`,
    sunAltDeg,
    sectLight: isDay ? "Sun" : "Moon",
    beneficOfSect: isDay ? "Jupiter" : "Venus",
    maleficOfSect: isDay ? "Saturn" : "Mars",
    diurnalPlanets: [...DIURNAL_PLANETS],
    nocturnalPlanets: [...NOCTURNAL_PLANETS],
    inSectPlanets: isDay ? [...DIURNAL_PLANETS] : [...NOCTURNAL_PLANETS],
    outOfSectPlanets: isDay ? [...NOCTURNAL_PLANETS] : [...DIURNAL_PLANETS],
    mercuryRule:
      "Mercury follows dual sect: oriental (rising before the Sun) aligns with Day; occidental (setting after the Sun) aligns with Night.",
    citations: dedupeCitationIds(SECT_CITATIONS),
  };
}

export function computeSectRelation(bodyName, chartSect, isMorningOrEveningHint = null) {
  const sectStr =
    typeof chartSect === "object" && chartSect !== null ? chartSect.sect : chartSect;
  if (sectStr !== "day" && sectStr !== "night") return null;

  if (bodyName === "Mercury") {
    const hint = typeof isMorningOrEveningHint === "string"
      ? isMorningOrEveningHint.trim().toLowerCase()
      : "";
    if (hint === "morning" || hint === "oriental") {
      return sectStr === "day" ? "in_sect" : "out_of_sect";
    }
    if (hint === "evening" || hint === "occidental") {
      return sectStr === "night" ? "in_sect" : "out_of_sect";
    }
    return "neutral";
  }

  if (DIURNAL_PLANETS.includes(bodyName)) {
    return sectStr === "day" ? "in_sect" : "out_of_sect";
  }
  if (NOCTURNAL_PLANETS.includes(bodyName)) {
    return sectStr === "night" ? "in_sect" : "out_of_sect";
  }
  return "neutral";
}

// =============================================================================
// 4. FAST GEOCENTRIC EPHEMERIS WRAPPERS & ROOT-FINDERS
// =============================================================================

function computeMoonStateAtJdTt(jdTt) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null) return null;
  const key = Math.round(t * MOON_CACHE_KEY_SCALE);
  const cached = _moonStateCache.get(key);
  if (cached) return cached;

  const jdUtc = t - getDeltaTDays(t);
  const sys = computeSolarSystem(
    { jdUtc, jdTt: t, lstDeg: 0, obliquityDeg: meanObliquityDeg(t) },
    0
  );
  const moon = sys.find((b) => b.name === "Moon");
  const sun = sys.find((b) => b.name === "Sun");
  const moonLonDeg = toFiniteNumberOrNull(moon?.eclLonDeg);
  const sunLonDeg = toFiniteNumberOrNull(sun?.eclLonDeg);
  if (moonLonDeg === null || sunLonDeg === null) return null;

  const state = {
    moonLonDeg,
    moonLatDeg: toFiniteNumberOrNull(moon?.eclLatDeg),
    sunLonDeg,
    phaseFrac: toFiniteNumberOrNull(moon?.phaseFrac),
    phasePct: toFiniteNumberOrNull(moon?.phasePct),
    phaseName: moon?.phaseName || null,
    waxing: Boolean(moon?.waxing),
    elongDeg: toFiniteNumberOrNull(moon?.elongationDeg) ?? mod360(moonLonDeg - sunLonDeg),
    distKm: toFiniteNumberOrNull(moon?.distKm),
  };

  if (_moonStateCache.size >= MOON_CACHE_MAX_ENTRIES) {
    const oldestKey = _moonStateCache.keys().next().value;
    if (oldestKey !== undefined) _moonStateCache.delete(oldestKey);
  }
  _moonStateCache.set(key, state);
  return state;
}

/**
 * Fast geocentric Moon ecliptic longitude (degrees [0, 360)) at `jdTt`,
 * reusing `computeSolarSystem` from `ephemeris.js` (zero duplicated lunar series).
 */
export function computeMoonLonAtJdTt(jdTt) {
  const state = computeMoonStateAtJdTt(jdTt);
  return state ? state.moonLonDeg : null;
}

/**
 * Exact finite-difference geocentric lunar hourly speed (deg/hour) around `jdTt`.
 */
export function computeMoonHourlySpeedDeg(jdTt) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null) return null;
  const halfHourDays = 0.5 / 24.0;
  const lonPrev = computeMoonLonAtJdTt(t - halfHourDays);
  const lonNext = computeMoonLonAtJdTt(t + halfHourDays);
  if (lonPrev === null || lonNext === null) return null;
  return wrapSigned180(lonNext - lonPrev);
}

function getBodySpeedDegPerDay(bodyName, jdTt) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null) return null;
  if (bodyName === "Moon") {
    const perHour = computeMoonHourlySpeedDeg(t);
    return perHour !== null ? perHour * 24.0 : null;
  }
  if (bodyName === "Sun") {
    const prev = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", t - 0.5));
    const next = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", t + 0.5));
    return prev !== null && next !== null ? wrapSigned180(next - prev) : null;
  }
  if (bodyName === "North Node" || bodyName === "South Node") {
    const dt = 0.05;
    const prev = toFiniteNumberOrNull(computeLunarNodes(t - dt)?.trueNorthLonDeg);
    const next = toFiniteNumberOrNull(computeLunarNodes(t + dt)?.trueNorthLonDeg);
    return prev !== null && next !== null ? wrapSigned180(next - prev) / (2.0 * dt) : null;
  }
  return toFiniteNumberOrNull(computePlanetRetrogradeState(bodyName, t)?.dLonDegPerDay);
}

function getBodyLonAtJdTt(bodyName, jdTt) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null) return null;
  if (bodyName === "Moon") return computeMoonLonAtJdTt(t);
  if (bodyName === "North Node") return toFiniteNumberOrNull(computeLunarNodes(t)?.trueNorthLonDeg);
  if (bodyName === "South Node") return toFiniteNumberOrNull(computeLunarNodes(t)?.trueSouthLonDeg);
  return toFiniteNumberOrNull(computeBodyEclipticLonDeg(bodyName, t));
}

function getBodyJ2000VecAtJdTt(bodyName, jdTt, lonDeg = null) {
  const t = toFiniteNumberOrNull(jdTt);
  if (t === null) return null;
  const jdUtc = t - getDeltaTDays(t);
  if (bodyName === "Moon") {
    const mState = computeMoonStateAtJdTt(t);
    if (!mState || mState.moonLatDeg === null) return null;
    return eclipticLonLatToJ2000Vec(
      mState.moonLonDeg,
      mState.moonLatDeg,
      jdUtc,
      trueObliquityDeg(t)
    );
  }
  if (bodyName === "North Node" || bodyName === "South Node") {
    const useLon = toFiniteNumberOrNull(lonDeg) ?? getBodyLonAtJdTt(bodyName, t);
    if (useLon === null) return null;
    return eclipticLonLatToJ2000Vec(useLon, 0, jdUtc, trueObliquityDeg(t));
  }
  return computeBodyJ2000UnitVec(bodyName, t);
}

/**
 * Exact bisection root-finder for smooth signed-angle/velocity zero crossings.
 */
export function bisectEventJd(fnSignedDelta, jdLo, jdHi, iters = 16) {
  let lo = toFiniteNumberOrNull(jdLo);
  let hi = toFiniteNumberOrNull(jdHi);
  if (lo === null || hi === null || typeof fnSignedDelta !== "function") return null;

  let fLo = toFiniteNumberOrNull(fnSignedDelta(lo));
  let fHi = toFiniteNumberOrNull(fnSignedDelta(hi));
  if (fLo === null || fHi === null) return null;
  if (fLo === 0) return lo;
  if (fHi === 0) return hi;
  // Require valid opposite-sign bracket before bisecting.
  if (!((fLo < 0 && fHi > 0) || (fLo > 0 && fHi < 0))) return null;

  for (let i = 0; i < iters; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = toFiniteNumberOrNull(fnSignedDelta(mid));
    if (fMid === null) break;
    if (Math.abs(fMid) < 1e-6) return mid;
    if ((fLo < 0 && fMid < 0) || (fLo > 0 && fMid > 0)) {
      lo = mid;
      fLo = fMid;
    } else {
      hi = mid;
      fHi = fMid;
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Bracketed regula-falsi/Illinois refinement for smooth lunar crossings
 * (achieves < 1 second precision in ~3-4 evaluations vs 16 bisections).
 */
function refineSmoothCrossingJd(fnSignedDelta, jdLo, jdHi, fLoInit, fHiInit, maxIters = 7) {
  let lo = jdLo;
  let hi = jdHi;
  let fLo = fLoInit;
  let fHi = fHiInit;
  if (Math.abs(fLo) < 1e-6) return lo;
  if (Math.abs(fHi) < 1e-6) return hi;

  let side = 0;
  for (let i = 0; i < maxIters; i++) {
    const denom = fHi - fLo;
    if (Math.abs(denom) < 1e-12) break;
    let mid = lo - fLo * ((hi - lo) / denom);
    const span = hi - lo;
    if (mid <= lo + 0.02 * span || mid >= hi - 0.02 * span) {
      mid = 0.5 * (lo + hi);
    }
    const fMid = toFiniteNumberOrNull(fnSignedDelta(mid));
    if (fMid === null) break;
    if (Math.abs(fMid) < 1e-4 || Math.abs(hi - lo) < 1.5e-5) {
      return mid;
    }
    if ((fLo < 0 && fMid < 0) || (fLo > 0 && fMid > 0)) {
      lo = mid;
      fLo = fMid;
      if (side === -1) fHi *= 0.5;
      side = -1;
    } else {
      hi = mid;
      fHi = fMid;
      if (side === 1) fLo *= 0.5;
      side = 1;
    }
  }
  return 0.5 * (lo + hi);
}

function buildMoonGrid(startJdTt, rangeDays, stepDays) {
  const steps = Math.max(1, Math.ceil(rangeDays / stepDays));
  const jds = [];
  const states = [];
  const lons = [];
  for (let s = 0; s <= steps; s++) {
    const jd = startJdTt + Math.min(rangeDays, s * stepDays);
    const st = computeMoonStateAtJdTt(jd);
    jds.push(jd);
    states.push(st);
    lons.push(st ? st.moonLonDeg : null);
  }
  return { jds, states, lons, stepDays };
}

function isPlanetRetrogradeAt(bodyName, jdTt) {
  if (bodyName === "Sun" || bodyName === "Moon") return false;
  if (bodyName === "North Node" || bodyName === "South Node") {
    const dt = 0.05;
    const prev = toFiniteNumberOrNull(computeLunarNodes(jdTt - dt)?.trueNorthLonDeg);
    const next = toFiniteNumberOrNull(computeLunarNodes(jdTt + dt)?.trueNorthLonDeg);
    const d = prev !== null && next !== null ? wrapSigned180(next - prev) : null;
    return d !== null ? d < 0 : true;
  }
  return Boolean(computePlanetRetrogradeState(bodyName, jdTt)?.isRetrograde);
}

// =============================================================================
// 5. TEMPORAL SCANNERS (Lunations, Seasons, Meteors, Ingresses, Stations, Peaks)
// =============================================================================

export function scanLunationEvents(startJdUtc, rangeDays = 30, natalChart = null, catalogs = null, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const horizon = normalizeReadingHorizon(opts.horizon || (span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d"));
  const hasNatal = Boolean(natalChart);
  const timeUnknown = hasNatal ? Boolean(natalChart.timeUnknown || !natalChart.risingSign) : false;
  const startJdTt = sUtc + getDeltaTDays(sUtc);
  const grid = opts.moonGrid || buildMoonGrid(startJdTt, span, 0.25);

  const events = [];
  for (let s = 1; s < grid.jds.length; s++) {
    const stPrev = grid.states[s - 1];
    const stCur = grid.states[s];
    if (!stPrev || !stCur) continue;

    for (const target of LUNATION_TARGETS) {
      const prevDiff = wrapSigned180(stPrev.elongDeg - target.angle);
      const curDiff = wrapSigned180(stCur.elongDeg - target.angle);
      if (prevDiff === null || curDiff === null) continue;
      if (Math.abs(curDiff - prevDiff) >= 40.0) continue;
      const crossed = (prevDiff < 0 && curDiff >= 0) || (s === 1 && prevDiff === 0);
      if (!crossed) continue;

      const peakJdTt = prevDiff === 0 && s === 1
        ? grid.jds[s - 1]
        : refineSmoothCrossingJd(
            (jd) => {
              const m = computeMoonStateAtJdTt(jd);
              return m ? wrapSigned180(m.elongDeg - target.angle) : null;
            },
            grid.jds[s - 1],
            grid.jds[s],
            prevDiff,
            curDiff
          );
      if (peakJdTt === null) continue;

      const peakState = computeMoonStateAtJdTt(peakJdTt);
      if (!peakState) continue;
      const peakJdUtc = peakJdTt - getDeltaTDays(peakJdTt);
      const moonVec = peakState.moonLatDeg !== null
        ? eclipticLonLatToJ2000Vec(
            peakState.moonLonDeg,
            peakState.moonLatDeg,
            peakJdUtc,
            trueObliquityDeg(peakJdTt)
          )
        : null;
      const zodiac = eclipticLonToZodiac(peakState.moonLonDeg, catalogs, { j2000Vec: moonVec });
      const house = hasNatal && !timeUnknown ? resolveHouseForSign(zodiac?.index, natalChart) : null;
      const timestamp = buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz);
      const eclipse = classifyEclipse(target.phaseName, peakState.sunLonDeg, peakJdTt, peakState.moonLatDeg, peakState.distKm);
      const lunarDistance = classifyLunarDistance(target.phaseName, peakState.distKm);
      const phaseDef = LUNAR_PHASE_DEFINITIONS?.[target.phaseName] || null;
      const rawInterp = lookupLunationInterpretation({
        phaseName: target.phaseName,
        sign: zodiac?.name || null,
        house,
        timeUnknown,
        elongDeg: target.angle,
        illumPct: target.illumPct,
        horizon,
      });
      const signName = zodiac?.name || "";
      const lunationTitle = eclipse?.isEclipse
        ? (eclipse.kind === "penumbral_lunar_eclipse"
            ? `${eclipse.label}${signName ? ` in ${signName}` : ""}`.trim()
            : `${eclipse.label} (${target.phaseName})${signName ? ` in ${signName}` : ""}`.trim())
        : `${target.phaseName}${signName ? ` in ${signName}` : ""}`.trim();
      const interp = extractInterpretationFields(rawInterp, {
        headline: lunationTitle,
        summary: phaseDef?.summary || phaseDef?.meaning || `${target.phaseName} at ${zodiac?.degFormatted || ""} ${signName}.`,
        citations: [
          ...(Array.isArray(phaseDef?.citations) ? phaseDef.citations : []),
          "meeus_aa",
        ],
      });
      const primaryPassageIds = dedupeIds([
        ...(eclipse?.isEclipse ? [eclipse.passageId] : []),
        ...(lunarDistance?.passageId ? [lunarDistance.passageId] : []),
        ...(house !== null && !timeUnknown ? ["whole_sign_houses"] : []),
      ]);
      const citations = dedupeCitationIds([
        ...interp.citations,
        "meeus_aa",
        ...(eclipse?.isEclipse ? ["ptolemy_tetrabiblos"] : []),
      ]);
      const conEnt = zodiac?.iauHostEntityIndex ?? null;
      const entityIds = dedupeEntityIds([ENTITY_SLOTS.PLANET_IDS.Moon, ENTITY_SLOTS.PLANET_IDS.Sun, conEnt]);
      const lunDomain = hasNatal ? "astrology" : "astrology_mundane";
      const lunAspectAngle = target.angle === 270 ? 90 : target.angle;
      const signedElongDelta = wrapSigned180(peakState.elongDeg - target.angle);
      const peakOrbDeg = signedElongDelta !== null ? Math.abs(signedElongDelta) : null;
      const subtitleBits = [
        timestamp.dateTimeLabel,
        `${signName} ${zodiac?.degFormatted || ""}`.trim(),
        house !== null ? `House ${house}` : null,
        lunarDistance.label || null,
      ].filter(Boolean);

      events.push({
        id: `lunation_${eclipse?.isEclipse ? `${eclipse.kind}_` : ""}${target.phaseName.toLowerCase().replace(/\s+/g, "_")}_${Math.round(peakJdUtc * 100)}`,
        kind: "lunation",
        domain: lunDomain,
        astronomicalEvent: true,
        phaseName: target.phaseName,
        elongDeg: target.angle,
        elongTargetDeg: target.angle,
        illumPct: target.illumPct,
        eclipse,
        lunarDistance,
        distKm: lunarDistance.distKm,
        jdUtc: peakJdUtc,
        isoUtc: timestamp.isoUtc,
        offsetDays: timestamp.offsetDays,
        offsetHours: timestamp.offsetHours,
        timestamp,
        moonLonDeg: peakState.moonLonDeg,
        sunLonDeg: peakState.sunLonDeg,
        transitLonDeg: peakState.moonLonDeg,
        sign: zodiac?.name || null,
        signGlyph: zodiac?.glyph || null,
        degInSign: zodiac?.degInSign ?? null,
        degFormatted: zodiac?.degFormatted || null,
        iauHostCode: zodiac?.iauHostCode || null,
        iauHostName: zodiac?.iauHostName || null,
        house,
        timeUnknown,
        synodicCycleDays: toFiniteNumberOrNull(SYNODIC_ORBITAL_FACTS?.Moon?.synodicPeriodDays),
        interpretation: interp,
        title: lunationTitle,
        headline: eclipse?.isEclipse ? lunationTitle : (interp.headline || lunationTitle),
        subtitle: subtitleBits.join(" \u00b7 "),
        summary: sanitizeAntiCliche(interp.summary),
        detail: interp.detail,
        transitPlanet: "Moon",
        transitBodyName: "Moon",
        natalLabel: null,
        natalBodyName: null,
        aspectName: target.angle === 0 ? "Conjunction" : target.angle === 180 ? "Opposition" : "Square",
        angleDeg: lunAspectAngle,
        orbDeg: peakOrbDeg,
        peakOrbDeg,
        currentOrbDeg: null,
        tone: target.angle === 0 ? "peak" : target.angle === 180 ? "tension" : "pivot",
        isTransit: false,
        isExactPeakInWindow: true,
        importanceScore: eclipse?.isEclipse ? 40 : (lunarDistance.kind === "perigee" ? 14 : 10),
        transitEntityId: ENTITY_SLOTS.PLANET_IDS.Moon,
        natalEntityId: null,
        natalConEntityId: conEnt,
        entityIds,
        primaryPassageIds,
        citations,
        provenance: {
          method: "meeus_ch47_elp_regula_falsi",
          domain: lunDomain,
          astronomicalEvent: true,
          coordinateFrame: "geocentric_tropical_ecliptic_of_date",
          elongTargetDeg: target.angle,
          eclipseKind: eclipse?.kind || null,
          lunarDistanceKind: lunarDistance.kind,
          houseBasis: timeUnknown || !hasNatal ? null : "whole_sign",
          primaryPassageIds,
          citations,
        },
      });
    }
  }

  events.sort((a, b) => jdSortVal(a.jdUtc) - jdSortVal(b.jdUtc));
  return events;
}

export function scanSeasonalIngresses(startJdUtc, rangeDays = 30, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0 || !Array.isArray(SEASONAL_MARKERS)) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const hemisphere = opts.hemisphere === "southern" ? "southern" : "northern";
  const startJdTt = sUtc + getDeltaTDays(sUtc);
  const stepDays = span <= 2 ? 0.5 : 1.0;
  const steps = Math.max(1, Math.ceil(span / stepDays));

  const jds = [];
  const sunLons = [];
  for (let s = 0; s <= steps; s++) {
    const jd = startJdTt + Math.min(span, s * stepDays);
    jds.push(jd);
    sunLons.push(toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jd)));
  }

  const events = [];
  for (const marker of SEASONAL_MARKERS) {
    const targetLon = toFiniteNumberOrNull(marker?.solarLonDeg);
    if (targetLon === null) continue;

    for (let s = 1; s < jds.length; s++) {
      const lPrev = sunLons[s - 1];
      const lCur = sunLons[s];
      if (lPrev === null || lCur === null) continue;
      const prevDiff = wrapSigned180(lPrev - targetLon);
      const curDiff = wrapSigned180(lCur - targetLon);
      if (prevDiff === null || curDiff === null || Math.abs(curDiff - prevDiff) >= 30.0) continue;
      const crossed = (prevDiff < 0 && curDiff >= 0) || (s === 1 && prevDiff === 0);
      if (!crossed) continue;

      const peakJdTt = prevDiff === 0 && s === 1
        ? jds[s - 1]
        : bisectEventJd(
            (jd) => {
              const lon = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jd));
              return lon === null ? null : wrapSigned180(lon - targetLon);
            },
            jds[s - 1],
            jds[s],
            16
          );
      if (peakJdTt === null) continue;

      const peakJdUtc = peakJdTt - getDeltaTDays(peakJdTt);
      const timestamp = buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz);
      const rawNote = lookupSeasonalMarkerNote({ marker, hemisphere });
      const note = extractInterpretationFields(rawNote, {
        headline: hemisphere === "southern" ? (marker.southernName || marker.name) : (marker.northernName || marker.name),
        summary: marker.astronomyNote || "",
        citations: [...(Array.isArray(marker.citations) ? marker.citations : []), "meeus_aa"],
      });
      const citations = dedupeCitationIds([...note.citations, "meeus_aa"]);
      const markerTitle = hemisphere === "southern"
        ? (marker.southernName || marker.name)
        : (marker.northernName || marker.name);

      events.push({
        id: `season_${marker.id || Math.round(targetLon)}_${Math.round(peakJdUtc * 100)}`,
        kind: "seasonal_marker",
        domain: "astronomy",
        markerId: marker.id || null,
        name: marker.name,
        displayName: markerTitle,
        northernName: marker.northernName || null,
        southernName: marker.southernName || null,
        hemisphere,
        solarLonDeg: targetLon,
        tropicalIngressSign: marker.tropicalIngressSign || null,
        jdUtc: peakJdUtc,
        isoUtc: timestamp.isoUtc,
        offsetDays: timestamp.offsetDays,
        offsetHours: timestamp.offsetHours,
        timestamp,
        title: markerTitle,
        headline: note.headline || markerTitle,
        subtitle: `${timestamp.dateTimeLabel} \u00b7 Solar \u03bb ${targetLon}\u00b0`,
        summary: sanitizeAntiCliche(note.summary || marker.astronomyNote || ""),
        detail: marker.astronomyNote || note.detail || "",
        interpretation: note,
        transitEntityId: ENTITY_SLOTS.PLANET_IDS.Sun,
        entityIds: [ENTITY_SLOTS.PLANET_IDS.Sun],
        primaryPassageIds: [],
        citations,
        provenance: {
          method: "standish_solar_longitude_bisection",
          domain: "astronomy",
          solarLonTargetDeg: targetLon,
          primaryPassageIds: [],
          citations,
        },
      });
    }
  }

  events.sort((a, b) => jdSortVal(a.jdUtc) - jdSortVal(b.jdUtc));
  return events;
}

export function scanMeteorShowers(startJdUtc, rangeDays = 30, observerLatDeg = null, skyMatrix = null, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0 || !Array.isArray(METEOR_SHOWERS)) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const startJdTt = sUtc + getDeltaTDays(sUtc);
  const stepDays = span <= 2 ? 0.5 : 1.0;
  const steps = Math.max(1, Math.ceil(span / stepDays));

  const jds = [];
  const sunLons = [];
  for (let s = 0; s <= steps; s++) {
    const jd = startJdTt + Math.min(span, s * stepDays);
    jds.push(jd);
    sunLons.push(toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jd)));
  }
  const sunLonStart = sunLons[0];
  if (sunLonStart === null) return [];

  const lat = toFiniteNumberOrNull(observerLatDeg);
  const active = [];

  for (const shower of METEOR_SHOWERS) {
    const peakLon = toFiniteNumberOrNull(shower?.peakSolarLonDeg);
    const startLon = toFiniteNumberOrNull(shower?.activeStartSolarLonDeg);
    const endLon = toFiniteNumberOrNull(shower?.activeEndSolarLonDeg);
    if (peakLon === null || startLon === null || endLon === null) continue;

    let anyActive = false;
    for (let i = 0; i < sunLons.length; i++) {
      if (sunLons[i] !== null && isSolarLonInSpan(sunLons[i], startLon, endLon)) {
        anyActive = true;
        break;
      }
    }
    if (!anyActive) continue;

    let peakJdUtc = null;
    for (let s = 1; s < jds.length; s++) {
      const lPrev = sunLons[s - 1];
      const lCur = sunLons[s];
      if (lPrev === null || lCur === null) continue;
      const prevDiff = wrapSigned180(lPrev - peakLon);
      const curDiff = wrapSigned180(lCur - peakLon);
      if (prevDiff === null || curDiff === null || Math.abs(curDiff - prevDiff) >= 30.0) continue;
      if ((prevDiff < 0 && curDiff >= 0) || (s === 1 && prevDiff === 0)) {
        const peakJdTt = prevDiff === 0 && s === 1
          ? jds[s - 1]
          : bisectEventJd(
              (jd) => {
                const lon = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jd));
                return lon === null ? null : wrapSigned180(lon - peakLon);
              },
              jds[s - 1],
              jds[s],
              14
            );
        if (peakJdTt !== null) {
          peakJdUtc = peakJdTt - getDeltaTDays(peakJdTt);
          break;
        }
      }
    }

    const signedPeakDelta = wrapSigned180(peakLon - sunLonStart);
    const absPeakDelta = shortestSolarLonDeltaDeg(peakLon, sunLonStart);
    const fallbackDaysFromPeak =
      signedPeakDelta !== null && absPeakDelta !== null
        ? (signedPeakDelta < 0 ? -absPeakDelta : absPeakDelta) / MEAN_SOLAR_DEG_PER_DAY
        : null;
    const daysFromPeak = peakJdUtc !== null
      ? peakJdUtc - sUtc
      : fallbackDaysFromPeak;
    const isPeak = daysFromPeak !== null && Math.abs(daysFromPeak) <= 1.5;
    const isPeakNight = daysFromPeak !== null && Math.abs(daysFromPeak) <= 0.5;

    const refJdTt = peakJdUtc !== null ? peakJdUtc + getDeltaTDays(peakJdUtc) : startJdTt;
    const moonAtRef = computeMoonStateAtJdTt(refJdTt);
    const moonIllumPct = moonAtRef ? toFiniteNumberOrNull(moonAtRef.phasePct) : null;

    const radiantAltAz = (skyMatrix && shower.radiantJ2000Vec)
      ? projectJ2000ToLiveAltAz(shower.radiantJ2000Vec, skyMatrix)
      : null;

    const rawNote = lookupMeteorShowerNote({
      shower,
      isPeak,
      daysFromPeak,
      moonIllumPct,
    });
    const note = extractInterpretationFields(rawNote, {
      headline: isPeak ? `${shower.name} Peak Window` : `${shower.name} Active`,
      summary: shower.observingNote || "",
      citations: [...(Array.isArray(shower.citations) ? shower.citations : [])],
    });
    const citations = dedupeCitationIds(note.citations);
    const peakTimestamp = peakJdUtc !== null ? buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz) : null;
    const peaksInWindow = peakJdUtc !== null;
    const peakDateTag = peaksInWindow && !isPeak && peakTimestamp?.dateLabel
      ? `Peak ${peakTimestamp.dateLabel.replace(/,\s*\d{4}$/, "")} \u00b7 `
      : "";
    const meteorTitle = isPeakNight
      ? `${shower.name} (Peak Night)`
      : isPeak
        ? `${shower.name} (Near Peak)`
        : shower.name;
    const radiantIau = shower.radiantConstellationIau || null;
    const actualPolygonIau = shower.actualPolygonIau || radiantIau;

    // Law 3: Pure Astronomy record — ZERO zodiac sign, house, or aspect properties!
    active.push({
      id: `meteor_${shower.id}`,
      kind: "meteor_shower",
      domain: "astronomy",
      showerId: shower.id,
      name: shower.name,
      iauCode: radiantIau,
      peakSolarLonDeg: peakLon,
      typicalPeakLabel: shower.typicalPeakLabel || null,
      peakJdUtc,
      peakTimestamp,
      daysFromPeak,
      isPeak,
      isPeakNow: isPeak,
      isPeakNight,
      peaksInWindow,
      zhr: toFiniteNumberOrNull(shower.zhr),
      speedKmS: toFiniteNumberOrNull(shower.speedKmS),
      parentBody: shower.parentBody || null,
      radiantRaDeg: toFiniteNumberOrNull(shower.radiantRaDeg),
      radiantDecDeg: toFiniteNumberOrNull(shower.radiantDecDeg),
      radiantConstellationIau: radiantIau,
      radiantConstellationName: shower.radiantConstellationName || null,
      actualPolygonIau,
      radiantAltAz,
      observerLatDeg: lat,
      moonIllumPct,
      observingNote: shower.observingNote || "",
      interpretation: note,
      title: meteorTitle,
      headline: note.headline || meteorTitle,
      subtitle: `${peakDateTag}${shower.radiantConstellationName || radiantIau || "Radiant"}${toFiniteNumberOrNull(shower.zhr) !== null ? ` \u00b7 ZHR ~${shower.zhr}/hr` : ""}${moonIllumPct !== null ? ` \u00b7 Moon ${Math.round(moonIllumPct)}%` : ""}`,
      summary: sanitizeAntiCliche(note.summary || shower.observingNote || ""),
      detail: note.detail || "",
      entityIds: [],
      primaryPassageIds: ["meteor_showers"],
      citations,
      provenance: {
        method: "solar_longitude_catalog_window",
        domain: "astronomy",
        radiantFrame: "j2000_equatorial",
        primaryPassageIds: ["meteor_showers"],
        citations,
      },
    });
  }

  active.sort((a, b) => {
    if (a.isPeak !== b.isPeak) return a.isPeak ? -1 : 1;
    if (a.peaksInWindow !== b.peaksInWindow) return a.peaksInWindow ? -1 : 1;
    const da = a.daysFromPeak !== null ? Math.abs(a.daysFromPeak) : Number.POSITIVE_INFINITY;
    const db = b.daysFromPeak !== null ? Math.abs(b.daysFromPeak) : Number.POSITIVE_INFINITY;
    if (Math.abs(da - db) > 0.25) return da - db;
    return (b.zhr ?? -1) - (a.zhr ?? -1);
  });
  return active;
}

export function scanSignIngresses(startJdUtc, rangeDays = 30, natalChart = null, catalogs = null, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const horizon = normalizeReadingHorizon(opts.horizon || (span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d"));
  const includeMoon = opts.includeMoon === true || (opts.includeMoon !== false && span <= 7);
  const hasNatal = Boolean(natalChart);
  const timeUnknown = hasNatal ? Boolean(natalChart.timeUnknown || !natalChart.risingSign) : false;
  const startJdTt = sUtc + getDeltaTDays(sUtc);

  const bodies = includeMoon ? ["Moon", ...INGRESS_BODIES] : [...INGRESS_BODIES];
  const events = [];

  for (const planet of bodies) {
    const isMoon = planet === "Moon";
    const stepDays = isMoon
      ? 0.25
      : (["Sun", "Mercury", "Venus", "Mars"].includes(planet) && span <= 35 ? 0.5 : 1.0);

    let jds;
    let lons;
    if (isMoon && opts.moonGrid) {
      jds = opts.moonGrid.jds;
      lons = opts.moonGrid.states.map((st) => (st ? st.moonLonDeg : null));
    } else {
      const steps = Math.max(1, Math.ceil(span / stepDays));
      jds = [];
      lons = [];
      for (let s = 0; s <= steps; s++) {
        const jd = startJdTt + Math.min(span, s * stepDays);
        jds.push(jd);
        lons.push(getBodyLonAtJdTt(planet, jd));
      }
    }

    for (let s = 1; s < jds.length; s++) {
      const prevLon = mod360(lons[s - 1]);
      const curLon = mod360(lons[s]);
      if (prevLon === null || curLon === null) continue;

      const prevSignIdx = Math.floor(prevLon / 30.0) % 12;
      const curSignIdx = Math.floor(curLon / 30.0) % 12;
      if (prevSignIdx === curSignIdx) continue;

      const stepDelta = wrapSigned180(curLon - prevLon);
      if (stepDelta === null || Math.abs(stepDelta) > 25.0) continue;

      const isRetrogradeIngress = stepDelta < 0;
      const boundaryLon = isRetrogradeIngress ? prevSignIdx * 30.0 : curSignIdx * 30.0;
      const prevDiff = wrapSigned180(prevLon - boundaryLon);
      const curDiff = wrapSigned180(curLon - boundaryLon);
      if (prevDiff === null || curDiff === null) continue;

      const crossingFn = (jd) => {
        const lon = getBodyLonAtJdTt(planet, jd);
        return lon === null ? null : wrapSigned180(lon - boundaryLon);
      };
      const peakJdTt = isMoon
        ? refineSmoothCrossingJd(crossingFn, jds[s - 1], jds[s], prevDiff, curDiff)
        : bisectEventJd(crossingFn, jds[s - 1], jds[s], 16);
      if (peakJdTt === null) continue;

      const peakJdUtc = peakJdTt - getDeltaTDays(peakJdTt);
      const fromSignObj = getSignObjectByIndex(prevSignIdx);
      const toSignObj = getSignObjectByIndex(curSignIdx);
      if (!fromSignObj || !toSignObj) continue;

      const house = hasNatal && !timeUnknown ? resolveHouseForSign(curSignIdx, natalChart) : null;
      const timestamp = buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz);
      const isPersonal = hasNatal;
      const rawInterp = lookupSignIngressInterpretation({
        planet,
        fromSign: fromSignObj.name,
        toSign: toSignObj.name,
        house,
        timeUnknown,
        isPersonal,
        horizon,
      });
      const interp = extractInterpretationFields(rawInterp, {
        headline: `${planet} enters ${toSignObj.name}${isRetrogradeIngress ? " (\u211E)" : ""}`,
        summary: `${planet} moves from ${fromSignObj.name} into ${toSignObj.name}${house !== null ? ` (Whole-Sign House ${house})` : ""}.`,
        citations: ["meeus_aa"],
      });
      const citations = dedupeCitationIds([...interp.citations, "meeus_aa"]);
      const entId = getEntityIndexForBody(planet);
      const arenaInfo = hasNatal ? resolveArena({ houseNum: house, bodyName: planet, timeUnknown }) : null;

      events.push({
        id: `ingress_${planet.toLowerCase()}_${toSignObj.name.toLowerCase()}_${Math.round(peakJdUtc * 100)}`,
        kind: "sign_ingress",
        domain: hasNatal ? "astrology" : "astrology_mundane",
        planet,
        symbol: PLANET_SYMBOLS[planet] || "",
        fromSign: fromSignObj.name,
        toSign: toSignObj.name,
        fromSignIdx: prevSignIdx,
        toSignIdx: curSignIdx,
        boundaryLonDeg: boundaryLon,
        transitLonDeg: boundaryLon,
        isRetrogradeIngress,
        isRetrograde: isRetrogradeIngress,
        jdUtc: peakJdUtc,
        isoUtc: timestamp.isoUtc,
        offsetDays: timestamp.offsetDays,
        offsetHours: timestamp.offsetHours,
        timestamp,
        house,
        transitHouse: house,
        natalHouse: null,
        timeUnknown,
        isPersonal,
        arena: arenaInfo?.arena || null,
        arenaLabel: arenaInfo?.arenaLabel || null,
        arenaSource: arenaInfo?.arenaSource || null,
        interpretation: interp,
        title: `${planet} enters ${toSignObj.name}${isRetrogradeIngress ? " \u211E" : ""}`,
        headline: interp.headline || `${planet} enters ${toSignObj.name}`,
        subtitle: `${timestamp.dateTimeLabel} \u00b7 ${fromSignObj.name} \u2192 ${toSignObj.name}${house !== null ? ` \u00b7 House ${house}` : ""}`,
        summary: sanitizeAntiCliche(interp.summary),
        detail: interp.detail,
        transitPlanet: planet,
        transitBodyName: planet,
        natalLabel: null,
        natalBodyName: null,
        aspectName: null,
        orbDeg: null,
        sign: toSignObj.name,
        transitSign: toSignObj.name,
        transitEntityId: entId,
        natalEntityId: null,
        natalConEntityId: null,
        entityIds: dedupeEntityIds([entId]),
        primaryPassageIds: dedupeIds([...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
        citations,
        provenance: {
          method: isMoon ? "meeus_ch47_sign_boundary_regula_falsi" : "standish_sign_boundary_bisection",
          domain: hasNatal ? "astrology" : "astrology_mundane",
          coordinateFrame: "geocentric_tropical_ecliptic_of_date",
          boundaryLonDeg: boundaryLon,
          houseBasis: timeUnknown || !hasNatal ? null : "whole_sign",
          primaryPassageIds: dedupeIds([...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
          citations,
        },
      });
    }
  }

  events.sort((a, b) => jdSortVal(a.jdUtc) - jdSortVal(b.jdUtc));
  return events;
}

export function scanStationEvents(startJdUtc, rangeDays = 30, natalChart = null, catalogs = null, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const horizon = normalizeReadingHorizon(opts.horizon || (span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d"));
  const hasNatal = Boolean(natalChart);
  const timeUnknown = hasNatal ? Boolean(natalChart.timeUnknown || !natalChart.risingSign) : false;
  const startJdTt = sUtc + getDeltaTDays(sUtc);
  const stepDays = span <= 7 ? 0.5 : (span <= 35 ? 1.0 : 2.0);
  const steps = Math.max(1, Math.ceil(span / stepDays));

  const events = [];
  for (const planet of STATION_BODIES) {
    const startRx = computePlanetRetrogradeState(planet, startJdTt);
    const startLon = toFiniteNumberOrNull(computeBodyEclipticLonDeg(planet, startJdTt));
    const startVec = catalogs ? computeBodyJ2000UnitVec(planet, startJdTt) : null;
    const startZodiac = startLon !== null ? eclipticLonToZodiac(startLon, catalogs, { j2000Vec: startVec }) : null;

    if (startRx?.isRetrograde && startZodiac) {
      const startVel = toFiniteNumberOrNull(startRx.dLonDegPerDay);
      const house = hasNatal && !timeUnknown ? resolveHouseForSign(startZodiac.index, natalChart) : null;
      const timestamp = buildTimestamp(sUtc, sUtc, tzOffsetStr, ianaTz);
      const rawInterp = lookupStationInterpretation({
        planet,
        direction: "retrograde_active",
        sign: startZodiac.name,
        degFormatted: startZodiac.degFormatted,
        house,
        timeUnknown,
        dLonDegPerDay: startVel,
        horizon,
      });
      const interp = extractInterpretationFields(rawInterp, {
        headline: `${planet} Retrograde (Active)`,
        summary: `${planet} is moving apparently westward${startVel !== null ? ` at ${startVel.toFixed(3)}\u00b0/day` : ""} in ${startZodiac.name} (${startZodiac.degFormatted}).`,
        citations: ["meeus_aa"],
      });
      const citations = dedupeCitationIds([...interp.citations, "meeus_aa"]);
      const entId = getEntityIndexForBody(planet);
      const arenaInfo = hasNatal ? resolveArena({ houseNum: house, bodyName: planet, timeUnknown }) : null;

      events.push({
        id: `station_active_${planet.toLowerCase()}`,
        kind: "station",
        type: "retrograde_active",
        direction: "retrograde_active",
        planet,
        symbol: PLANET_SYMBOLS[planet] || "",
        domain: hasNatal ? "astrology" : "astrology_mundane",
        jdUtc: sUtc,
        isoUtc: timestamp.isoUtc,
        offsetDays: 0,
        offsetHours: 0,
        timestamp,
        eclLonDeg: startZodiac.eclLonDeg,
        transitLonDeg: startZodiac.eclLonDeg,
        dLonDegPerDay: startVel,
        isRetrograde: true,
        sign: startZodiac.name,
        transitSign: startZodiac.name,
        degInSign: startZodiac.degInSign,
        degFormatted: startZodiac.degFormatted,
        transitDegFormatted: startZodiac.degFormatted,
        house,
        transitHouse: house,
        natalHouse: null,
        timeUnknown,
        arena: arenaInfo?.arena || null,
        arenaLabel: arenaInfo?.arenaLabel || null,
        arenaSource: arenaInfo?.arenaSource || null,
        interpretation: interp,
        title: `${planet} Retrograde (Active)`,
        headline: interp.headline || `${planet} Retrograde (Active)`,
        subtitle: `${startZodiac.name} ${startZodiac.degFormatted}${startVel !== null ? ` \u00b7 ${startVel.toFixed(3)}\u00b0/day` : ""}${house !== null ? ` \u00b7 House ${house}` : ""}`,
        summary: sanitizeAntiCliche(interp.summary),
        detail: interp.detail,
        transitPlanet: planet,
        transitBodyName: planet,
        natalLabel: null,
        natalBodyName: null,
        aspectName: null,
        orbDeg: null,
        transitEntityId: entId,
        natalEntityId: null,
        natalConEntityId: startZodiac.iauHostEntityIndex ?? null,
        entityIds: dedupeEntityIds([entId, startZodiac.iauHostEntityIndex]),
        primaryPassageIds: dedupeIds(["retrograde_station", ...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
        citations,
        provenance: {
          method: "standish_velocity_sign_check",
          domain: hasNatal ? "astrology" : "astrology_mundane",
          houseBasis: timeUnknown || !hasNatal ? null : "whole_sign",
          primaryPassageIds: dedupeIds(["retrograde_station", ...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
          citations,
        },
      });
    }

    let prevJd = startJdTt;
    let prevVel = toFiniteNumberOrNull(startRx?.dLonDegPerDay);
    let prevIsRx = Boolean(startRx?.isRetrograde);

    for (let s = 1; s <= steps; s++) {
      const curJd = startJdTt + Math.min(span, s * stepDays);
      const curRx = computePlanetRetrogradeState(planet, curJd);
      const curVel = toFiniteNumberOrNull(curRx?.dLonDegPerDay);
      const curIsRx = Boolean(curRx?.isRetrograde);

      if (curIsRx !== prevIsRx && prevVel !== null && curVel !== null) {
        const stationJdTt = bisectEventJd(
          (jd) => toFiniteNumberOrNull(computePlanetRetrogradeState(planet, jd)?.dLonDegPerDay),
          prevJd,
          curJd,
          16
        );
        if (stationJdTt !== null) {
          const stationJdUtc = stationJdTt - getDeltaTDays(stationJdTt);
          const stLon = toFiniteNumberOrNull(computeBodyEclipticLonDeg(planet, stationJdTt));
          const stVec = catalogs ? computeBodyJ2000UnitVec(planet, stationJdTt) : null;
          const stZodiac = stLon !== null ? eclipticLonToZodiac(stLon, catalogs, { j2000Vec: stVec }) : null;
          const enteringRx = curIsRx;
          const house = hasNatal && !timeUnknown && stZodiac
            ? resolveHouseForSign(stZodiac.index, natalChart)
            : null;
          const timestamp = buildTimestamp(stationJdUtc, sUtc, tzOffsetStr, ianaTz);
          const direction = enteringRx ? "retrograde" : "direct";
          const rawInterp = lookupStationInterpretation({
            planet,
            direction,
            sign: stZodiac?.name || null,
            degFormatted: stZodiac?.degFormatted || null,
            house,
            timeUnknown,
            dLonDegPerDay: 0,
            horizon,
          });
          const interp = extractInterpretationFields(rawInterp, {
            headline: enteringRx ? `${planet} Stations Retrograde` : `${planet} Stations Direct`,
            summary: `${planet} reverses apparent ecliptic motion to ${direction} at ${stZodiac?.name || ""} ${stZodiac?.degFormatted || ""}.`,
            citations: ["meeus_aa"],
          });
          const citations = dedupeCitationIds([...interp.citations, "meeus_aa"]);
          const entId = getEntityIndexForBody(planet);
          const arenaInfo = hasNatal ? resolveArena({ houseNum: house, bodyName: planet, timeUnknown }) : null;

          events.push({
            id: `station_${direction}_${planet.toLowerCase()}_${Math.round(stationJdUtc * 100)}`,
            kind: "station",
            type: enteringRx ? "station_retrograde" : "station_direct",
            direction,
            planet,
            symbol: PLANET_SYMBOLS[planet] || "",
            domain: hasNatal ? "astrology" : "astrology_mundane",
            jdUtc: stationJdUtc,
            isoUtc: timestamp.isoUtc,
            offsetDays: timestamp.offsetDays,
            offsetHours: timestamp.offsetHours,
            timestamp,
            eclLonDeg: stZodiac?.eclLonDeg ?? stLon,
            transitLonDeg: stZodiac?.eclLonDeg ?? stLon,
            dLonDegPerDay: 0,
            isRetrograde: enteringRx,
            sign: stZodiac?.name || null,
            transitSign: stZodiac?.name || null,
            degInSign: stZodiac?.degInSign ?? null,
            degFormatted: stZodiac?.degFormatted || null,
            transitDegFormatted: stZodiac?.degFormatted || null,
            house,
            transitHouse: house,
            natalHouse: null,
            timeUnknown,
            arena: arenaInfo?.arena || null,
            arenaLabel: arenaInfo?.arenaLabel || null,
            arenaSource: arenaInfo?.arenaSource || null,
            interpretation: interp,
            title: enteringRx ? `${planet} Stations Retrograde` : `${planet} Stations Direct`,
            headline: interp.headline || (enteringRx ? `${planet} Stations Retrograde` : `${planet} Stations Direct`),
            subtitle: `${timestamp.dateTimeLabel} \u00b7 ${stZodiac?.name || ""} ${stZodiac?.degFormatted || ""}${house !== null ? ` \u00b7 House ${house}` : ""}`,
            summary: sanitizeAntiCliche(interp.summary),
            detail: interp.detail,
            transitPlanet: planet,
            transitBodyName: planet,
            natalLabel: null,
            natalBodyName: null,
            aspectName: null,
            orbDeg: null,
            transitEntityId: entId,
            natalEntityId: null,
            natalConEntityId: stZodiac?.iauHostEntityIndex ?? null,
            entityIds: dedupeEntityIds([entId, stZodiac?.iauHostEntityIndex]),
            primaryPassageIds: dedupeIds(["retrograde_station", ...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
            citations,
            provenance: {
              method: "standish_velocity_root_bisection",
              domain: hasNatal ? "astrology" : "astrology_mundane",
              houseBasis: timeUnknown || !hasNatal ? null : "whole_sign",
              primaryPassageIds: dedupeIds(["retrograde_station", ...(house !== null && !timeUnknown ? ["whole_sign_houses"] : [])]),
              citations,
            },
          });
        }
      }

      prevJd = curJd;
      prevVel = curVel;
      prevIsRx = curIsRx;
    }
  }

  events.sort((a, b) => {
    if (a.type === "retrograde_active" && b.type !== "retrograde_active") return -1;
    if (b.type === "retrograde_active" && a.type !== "retrograde_active") return 1;
    return jdSortVal(a.offsetDays) - jdSortVal(b.offsetDays);
  });
  return events;
}

function collectNatalTargets(natalChart, timeUnknown) {
  const targets = [];
  if (!natalChart || typeof natalChart !== "object") return targets;

  if (Array.isArray(natalChart.placements)) {
    for (const p of natalChart.placements) {
      const lon = toFiniteNumberOrNull(p?.eclLonDeg);
      if (!p || lon === null) continue;
      targets.push({
        name: p.name,
        label: `Natal ${p.name}`,
        symbol: p.symbol || PLANET_SYMBOLS[p.name] || "",
        eclLonDeg: lon,
        j2000Vec: p.j2000Vec || null,
        sign: p.sign || null,
        degFormatted: p.degFormatted || formatDegInSign(lon),
        house: timeUnknown ? null : toFiniteNumberOrNull(p.house),
        entityIndex: Number.isInteger(p.entityIndex) ? p.entityIndex : getEntityIndexForBody(p.name),
        iauHostEntityIndex: Number.isInteger(p.iauHostEntityIndex)
          ? p.iauHostEntityIndex
          : (Number.isInteger(p.constellationEntityIndex) ? p.constellationEntityIndex : null),
      });
    }
  }

  const nodeDefs = [
    ["North Node", natalChart.northNodeSign, ENTITY_SLOTS.NORTH_NODE],
    ["South Node", natalChart.southNodeSign, ENTITY_SLOTS.SOUTH_NODE],
  ];
  for (const [name, obj, ent] of nodeDefs) {
    const lon = toFiniteNumberOrNull(obj?.eclLonDeg);
    if (!obj || lon === null) continue;
    targets.push({
      name,
      label: `Natal ${name}`,
      symbol: obj.symbol || PLANET_SYMBOLS[name] || "",
      eclLonDeg: lon,
      j2000Vec: obj.j2000Vec || null,
      sign: obj.name || null,
      degFormatted: obj.degFormatted || formatDegInSign(lon),
      house: timeUnknown ? null : toFiniteNumberOrNull(obj.house),
      entityIndex: ent,
      iauHostEntityIndex: Number.isInteger(obj.iauHostEntityIndex)
        ? obj.iauHostEntityIndex
        : (Number.isInteger(obj.entityIndex) ? obj.entityIndex : null),
    });
  }

  // Strictly suppress chart angles whenever birth time is unknown!
  if (!timeUnknown && natalChart.risingSign) {
    const angleDefs = [
      ["Ascendant", natalChart.risingSign],
      ["Descendant", natalChart.descendantSign],
      ["Midheaven", natalChart.mcSign],
      ["IC", natalChart.icSign],
    ];
    for (const [name, obj] of angleDefs) {
      const lon = toFiniteNumberOrNull(obj?.eclLonDeg);
      if (!obj || lon === null) continue;
      targets.push({
        name,
        label: `Natal ${name}`,
        symbol: PLANET_SYMBOLS[name] || name,
        eclLonDeg: lon,
        j2000Vec: obj.j2000Vec || null,
        sign: obj.name || null,
        degFormatted: obj.degFormatted || formatDegInSign(lon),
        house: toFiniteNumberOrNull(obj.house),
        entityIndex: null,
        iauHostEntityIndex: Number.isInteger(obj.iauHostEntityIndex)
          ? obj.iauHostEntityIndex
          : (Number.isInteger(obj.entityIndex) ? obj.entityIndex : null),
      });
    }
  }

  return targets;
}

function precomputeBodyGrid(bodyName, startJdTt, rangeDays, stepDays, moonGrid = null) {
  if (bodyName === "Moon" && moonGrid && Math.abs(moonGrid.stepDays - stepDays) < 1e-6) {
    return moonGrid;
  }
  const steps = Math.max(1, Math.ceil(rangeDays / stepDays));
  const jds = [];
  const lons = [];
  for (let s = 0; s <= steps; s++) {
    const jd = startJdTt + Math.min(rangeDays, s * stepDays);
    jds.push(jd);
    lons.push(getBodyLonAtJdTt(bodyName, jd));
  }
  return { jds, lons, stepDays };
}

const OUTER_TRANSIT_BODIES = new Set(["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
const PERSONAL_SLOWER_BODIES = new Set(["Sun", "Mercury", "Venus", "Mars"]);
const MIRROR_ANGLE_MAP = Object.freeze({
  Ascendant: "Descendant",
  Descendant: "Ascendant",
  Midheaven: "IC",
  IC: "Midheaven",
});
const PRIMARY_ANGLES = new Set(["Ascendant", "Midheaven"]);

function scoreTransitImportance(hit, horizon) {
  let score = 0;
  const isMoon = hit.transitPlanet === "Moon";
  const isOuter = OUTER_TRANSIT_BODIES.has(hit.transitPlanet);
  const weightT = BODY_IMPORTANCE_WEIGHT[hit.transitPlanet] ?? 5.0;
  const weightN = BODY_IMPORTANCE_WEIGHT[hit.natalBody] ?? 5.0;
  score += weightT * 1.4 + weightN * 1.1;

  const orb = toFiniteNumberOrNull(hit.currentOrbDeg ?? hit.orbDeg);

  if (hit.isExactPeakInWindow) {
    if (horizon === "now") score += 18;
    else if (horizon === "24h") score += isMoon ? 11 : 22;
    else if (horizon === "7d") score += isMoon ? 2 : 17;
    else score += 14;
  } else if (!isMoon && orb !== null) {
    // Parity with professional ephemeris readers (Astro.com / TimePassages / CHANI):
    // Tight currently-active slow transits provide multi-week backdrop beneath today's exact peaks.
    if (isOuter && orb <= 1.5) {
      score += horizon === "24h" ? 5 : horizon === "7d" ? 11 : 8;
    } else if (PERSONAL_SLOWER_BODIES.has(hit.transitPlanet) && orb <= 1.5) {
      score += horizon === "24h" ? 9 : horizon === "7d" ? 8 : 5;
    }
  }

  if (hit.currentMotionState === "Applying") score += horizon === "now" ? 14 : 6;
  if (hit.currentMotionState === "Exact Peak") score += 12;

  if (orb !== null) {
    score += Math.max(0, 8.0 - orb * 1.6);
  }
  if (hit.aspectName === "Conjunction" || hit.aspectName === "Opposition") score += 3.0;
  if (hit.aspectName === "Square") score += 2.2;
  if (isMoon) {
    score += horizon === "now" ? 8.0 : horizon === "24h" ? 1.5 : -6.0;
  }
  if (hit.isRetrograde) score += 1.5;

  // Speed-aware Annual Profection Year-Lord weighting:
  // A slower planet activating the Year Lord (or a slower Year Lord transiting) holds multi-day/week weight.
  // A fast 2-hour Moon pass when Moon is Year Lord gets a modest nudge so it highlights without burying slower peaks.
  if (hit.isYearLordActivated) {
    if (isMoon) {
      score += horizon === "now" ? 4.5 : horizon === "24h" ? 3.5 : 1.5;
    } else {
      score += 14.0;
    }
  }
  if (PRIMARY_ANGLES.has(hit.natalBody)) score += 0.4;
  return score;
}

function isMirrorAxisDuplicate(cand, chosen) {
  const mirror = MIRROR_ANGLE_MAP[cand?.natalBody];
  if (!mirror) return false;
  return chosen.some((c) => {
    if (c.transitPlanet !== cand.transitPlanet || c.natalBody !== mirror) return false;
    if (cand.isExactPeakInWindow && c.isExactPeakInWindow) {
      const jdA = toFiniteNumberOrNull(cand.jdUtc);
      const jdB = toFiniteNumberOrNull(c.jdUtc);
      if (jdA !== null && jdB !== null && Math.abs(jdA - jdB) < 0.03) return true;
    }
    if (!cand.isExactPeakInWindow && !c.isExactPeakInWindow) {
      const orbA = toFiniteNumberOrNull(cand.currentOrbDeg ?? cand.orbDeg);
      const orbB = toFiniteNumberOrNull(c.currentOrbDeg ?? c.orbDeg);
      if (orbA !== null && orbB !== null && Math.abs(orbA - orbB) < 0.15) return true;
    }
    return false;
  });
}

function selectDiversePersonalTransits(transitPeaks, { horizon, limit }) {
  if (!Array.isArray(transitPeaks) || transitPeaks.length === 0 || limit <= 0) return [];
  const moonCap = horizon === "now" ? 4 : horizon === "24h" ? 2 : horizon === "7d" ? 1 : 0;
  const planetCap = horizon === "7d" || horizon === "30d" ? 3 : limit;
  const outerBackdropCap = horizon === "24h" ? 2 : limit;
  const chosen = [];
  const deferred = [];
  let moonCount = 0;
  let outerBackdropCount = 0;
  const byPlanet = new Map();

  for (const hit of transitPeaks) {
    if (chosen.length >= limit) break;
    if (isMirrorAxisDuplicate(hit, chosen)) continue;
    const isMoon = hit.transitPlanet === "Moon";
    const isOuterBackdrop = !hit.isExactPeakInWindow && OUTER_TRANSIT_BODIES.has(hit.transitPlanet);
    const pCount = byPlanet.get(hit.transitPlanet) || 0;
    if (
      (isMoon && moonCount >= moonCap) ||
      (isOuterBackdrop && outerBackdropCount >= outerBackdropCap) ||
      (!isMoon && pCount >= planetCap)
    ) {
      deferred.push(hit);
      continue;
    }
    chosen.push(hit);
    if (isMoon) moonCount += 1;
    if (isOuterBackdrop) outerBackdropCount += 1;
    byPlanet.set(hit.transitPlanet, pCount + 1);
  }

  for (const hit of deferred) {
    if (chosen.length >= limit) break;
    if (isMirrorAxisDuplicate(hit, chosen)) continue;
    chosen.push(hit);
  }
  return chosen;
}

export function scanExactTransitPeaks(startJdUtc, rangeDays = 7, natalChart, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0 || !natalChart) return [];

  const timeUnknown = Boolean(natalChart.timeUnknown || !natalChart.risingSign);
  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const yearLord = typeof opts.yearLord === "string" && opts.yearLord.trim() ? opts.yearLord.trim() : null;
  const horizon = normalizeReadingHorizon(
    opts.horizon || (span <= 0.3 ? "now" : span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d")
  );
  const catalogs = opts.catalogs || null;
  const sectObj = opts.sectObj || computeHellenisticSect(natalChart);
  const dtDaysTt = getDeltaTDays(sUtc);
  const startJdTt = sUtc + dtDaysTt;
  const dirDtDays = horizon === "now" ? LIVE_LOOKAHEAD_DAYS : 0.25;

  const includeMoon = opts.includeMoon === true || (opts.includeMoon !== false && span <= 7.5);
  const transitingBodies = includeMoon
    ? ["Moon", ...INGRESS_BODIES]
    : [...INGRESS_BODIES];
  const natalTargets = collectNatalTargets(natalChart, timeUnknown);
  if (natalTargets.length === 0) return [];

  const planetStep = span <= 2.0 ? 0.25 : 0.5;
  const moonStep = 0.125;
  const maxActiveOrbCap = horizon === "30d" ? 2.5 : horizon === "7d" ? 3.5 : 8.0;

  const peaksByKey = new Map();
  const activeCandidates = [];

  for (const tBody of transitingBodies) {
    const isMoon = tBody === "Moon";
    const stepDays = isMoon ? moonStep : planetStep;
    const grid = precomputeBodyGrid(tBody, startJdTt, span, stepDays, opts.moonGrid || null);
    const startLon = grid.lons[0];
    if (startLon === null) continue;
    const lookaheadDtDays = isMoon
      ? LIVE_LOOKAHEAD_DAYS
      : (OUTER_TRANSIT_BODIES.has(tBody) ? 0.25 : dirDtDays);
    const nextLon = getBodyLonAtJdTt(tBody, startJdTt + lookaheadDtDays);

    for (const nTarget of natalTargets) {
      const nLon = nTarget.eclLonDeg;

      // 1) Detect exact zero-crossings using signed target angles (zero ±180° discontinuity!)
      for (const entry of MAJOR_ASPECT_SIGNED_TARGETS) {
        const aspect = entry.aspect;
        for (const signedTarget of entry.targets) {
          for (let s = 1; s < grid.jds.length; s++) {
            const lPrev = grid.lons[s - 1];
            const lCur = grid.lons[s];
            if (lPrev === null || lCur === null) continue;

            const prevDiff = wrapSigned180Finite(lPrev - nLon - signedTarget);
            const curDiff = wrapSigned180Finite(lCur - nLon - signedTarget);
            if (Math.abs(curDiff - prevDiff) >= 40.0) continue;

            const crossed = (prevDiff < 0 && curDiff >= 0) || (prevDiff > 0 && curDiff <= 0);
            if (!crossed) continue;

            const fn = (jd) => {
              const lon = getBodyLonAtJdTt(tBody, jd);
              return lon === null ? null : wrapSigned180(lon - nLon - signedTarget);
            };
            const peakJdTt = isMoon
              ? refineSmoothCrossingJd(fn, grid.jds[s - 1], grid.jds[s], prevDiff, curDiff)
              : bisectEventJd(fn, grid.jds[s - 1], grid.jds[s], 16);
            if (peakJdTt === null) continue;

            const lonAtPeak = getBodyLonAtJdTt(tBody, peakJdTt);
            const verifiedDelta = computeEclipticDeltaDeg(lonAtPeak, nLon);
            if (verifiedDelta === null || Math.abs(verifiedDelta - aspect.angle) > 0.08) continue;

            const peakJdUtc = peakJdTt - dtDaysTt;
            const pairKey = `${tBody}|${nTarget.name}|${aspect.name}`;
            const existingArr = peaksByKey.get(pairKey) || [];
            // Preserve retrograde double/triple hits separated by >= 0.5 days.
            if (existingArr.some((p) => Math.abs(p.peakJdUtc - peakJdUtc) < 0.5)) {
              continue;
            }
            existingArr.push({
              tBody,
              nTarget,
              aspect,
              peakJdTt,
              peakJdUtc,
              lonAtPeak,
              orbAtPeak: Math.abs(verifiedDelta - aspect.angle),
              startLon,
              nextLon,
              lookaheadDtDays,
              isExactPeakInWindow: true,
            });
            peaksByKey.set(pairKey, existingArr);
          }
        }
      }

      // 2) Active in-orb transit right now at `startJdUtc` (single canonical orb contract from compass-engine.js)
      const startDelta = computeEclipticDeltaDeg(startLon, nLon);
      if (startDelta === null) continue;
      const aspInfo = findCompassAspectForDelta(startDelta);
      if (aspInfo.match && aspInfo.match.major) {
        const orbContract = getCanonicalAspectOrb(aspInfo.match, {
          context: "transit",
          horizon,
          transitBody: tBody,
        });
        const effMaxOrb = orbContract ? orbContract.maxOrb : aspInfo.match.maxOrb;
        if (aspInfo.match.orb <= effMaxOrb) {
          const pairKey = `${tBody}|${nTarget.name}|${aspInfo.match.name}`;
          if (!peaksByKey.has(pairKey)) {
            activeCandidates.push({
              tBody,
              nTarget,
              aspect: aspInfo.match,
              orbTier: orbContract?.orbTier || "compass_full",
              effectiveMaxOrb: effMaxOrb,
              compassMaxOrb: orbContract?.compassMaxOrb ?? aspInfo.match.maxOrb,
              peakJdTt: startJdTt,
              peakJdUtc: sUtc,
              lonAtPeak: startLon,
              orbAtPeak: aspInfo.match.orb,
              startLon,
              nextLon,
              lookaheadDtDays,
              isExactPeakInWindow: false,
            });
          }
        }
      }
    }
  }

  const allCandidates = [];
  for (const arr of peaksByKey.values()) {
    for (const item of arr) allCandidates.push(item);
  }
  for (const item of activeCandidates) allCandidates.push(item);
  const results = [];

  for (const cand of allCandidates) {
    const {
      tBody,
      nTarget,
      aspect,
      peakJdTt,
      peakJdUtc,
      lonAtPeak,
      orbAtPeak,
      startLon,
      nextLon,
      lookaheadDtDays,
      isExactPeakInWindow,
    } = cand;

    const liveTransitVec = catalogs ? getBodyJ2000VecAtJdTt(tBody, startJdTt, startLon) : null;
    const liveTransitZodiac = eclipticLonToZodiac(startLon, catalogs, { j2000Vec: liveTransitVec });
    const transitVec = isExactPeakInWindow
      ? (catalogs ? getBodyJ2000VecAtJdTt(tBody, peakJdTt, lonAtPeak) : null)
      : liveTransitVec;
    const transitZodiac = isExactPeakInWindow
      ? eclipticLonToZodiac(lonAtPeak, catalogs, { j2000Vec: transitVec })
      : liveTransitZodiac;
    const transitHouse = resolveHouseForSign(transitZodiac?.index, natalChart);
    const natalHouse = timeUnknown ? null : toFiniteNumberOrNull(nTarget.house);
    const isRx = isPlanetRetrogradeAt(tBody, peakJdTt);
    const dLonDegPerDay = getBodySpeedDegPerDay(tBody, peakJdTt);
    const modernRulership = getPlanetaryFluency(tBody, transitZodiac?.name || null);
    const sunLonAtPeak = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", peakJdTt));
    let mercuryOrientHint = null;
    if (tBody === "Mercury" && sunLonAtPeak !== null && toFiniteNumberOrNull(lonAtPeak) !== null) {
      const relLon = mod360(lonAtPeak - sunLonAtPeak);
      if (relLon !== null) {
        // Oriental (morning star / diurnal): behind Sun in zodiacal order -> relLon > 180°
        // Occidental (evening star / nocturnal): ahead of Sun in zodiacal order -> relLon <= 180°
        mercuryOrientHint = relLon > 180.0 ? "oriental" : "occidental";
      }
    }
    const sectRelation = computeSectRelation(tBody, sectObj.sect, mercuryOrientHint);
    const isYearLordActivated = Boolean(
      yearLord && (tBody === yearLord || nTarget.name === yearLord)
    );
    const classicalPack = buildClassicalCondition({
      tBody,
      transitLonDeg: lonAtPeak,
      targetBody: nTarget.name,
      targetLonDeg: nTarget.eclLonDeg,
      sunLonDeg: sunLonAtPeak,
      chartSect: sectObj.sect,
      transitHouse,
      isPersonal: true,
      timeUnknown,
      peakJdTt,
    });
    const classicalDignity = classicalPack.classicalCondition?.dignity || null;
    // Keep `dignity` unified cleanly: classical seven planets inherit classical essential dignity
    // status when evaluated (never contradicting classicalDignity); outer planets use modernRulership.
    const dignity = deriveUnifiedDignity(classicalDignity, modernRulership);
    const isPersonal = true;

    const curDir = computeAspectDirectionality({
      lonA: startLon,
      lonB: nTarget.eclLonDeg,
      nextLonA: nextLon,
      nextLonB: nTarget.eclLonDeg,
      exactAngleDeg: aspect.angle,
      bodyAName: tBody,
      bodyBName: nTarget.name,
      bothNatal: false,
      fixedB: true,
      dtDays: lookaheadDtDays,
    });
    const isFutureExactPeak = isExactPeakInWindow && peakJdUtc > sUtc + 0.05;
    const rawCurOrb = toFiniteNumberOrNull(curDir?.orbDeg);
    const isCurOutOfOrb = rawCurOrb !== null && rawCurOrb > aspect.maxOrb;
    const isStaleFutureMotion = isFutureExactPeak && (curDir?.motionState === "Separating" || isCurOutOfOrb);
    const motionState = isExactPeakInWindow
      ? "Exact Peak"
      : (curDir?.motionState || "Active");
    const effectiveCurrentMotionState = isFutureExactPeak
      ? (isStaleFutureMotion ? "Upcoming Peak" : (curDir?.motionState === "Exact Peak" ? "Exact Peak" : "Applying"))
      : (curDir?.motionState || motionState);
    const cyclePhase = curDir?.cyclePhase || null;

    // Law 4 validation through single compass engine
    const compassEval = evaluateCompassMeasurement(
      { kind: "sky", label: tBody, eclLonDeg: lonAtPeak, vec: transitVec },
      { kind: "natal", label: nTarget.label, eclLonDeg: nTarget.eclLonDeg, vec: nTarget.j2000Vec },
      { catalogs }
    );

    const timestamp = buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz);
    const arenaInfo = resolveArena({
      houseNum: natalHouse !== null ? natalHouse : transitHouse,
      bodyName: nTarget.name === "Sun" || nTarget.name === "Moon" ? nTarget.name : tBody,
      timeUnknown,
    });

    const rawInterp = lookupTransitInterpretation({
      transitBody: tBody,
      natalBody: nTarget.name,
      aspectName: aspect.name,
      transitSign: transitZodiac?.name || null,
      natalSign: nTarget.sign || null,
      transitHouse,
      natalHouse,
      motionState: effectiveCurrentMotionState,
      cyclePhase,
      isRetrograde: isRx,
      dignityKind: dignity?.kind || null,
      sectRelation,
      isPersonal,
      timeUnknown,
      horizon,
      orbDeg: isExactPeakInWindow ? orbAtPeak : (curDir?.orbDeg ?? orbAtPeak),
      currentOrbDeg: isStaleFutureMotion ? null : (curDir?.orbDeg ?? null),
    });

    const fallbackHeadline = `${tBody}${isRx ? " \u211E" : ""} ${aspect.symbol} ${nTarget.label}`;
    const bodyTheme = CONSENSUS_BODIES?.[tBody]?.domainSpoken || tBody;
    const targetTheme = CONSENSUS_BODIES?.[nTarget.name]?.domainSpoken || nTarget.name;
    const interp = extractInterpretationFields(rawInterp, {
      headline: fallbackHeadline,
      summary: `${tBody} (${bodyTheme}) forms a ${aspect.angle}\u00b0 ${aspect.name.toLowerCase()} to your natal ${nTarget.name} (${targetTheme}).`,
      citations: ["ptolemy_tetrabiblos", "hand_planets_in_transit"],
    });
    const primaryPassageIds = dedupeIds([
      "tropical_aspects",
      ...classicalPack.extraPassageIds,
      ...(isYearLordActivated ? ["profections"] : []),
      ...(!timeUnknown && (natalHouse !== null || transitHouse !== null) ? ["whole_sign_houses"] : []),
      ...(sectRelation !== null ? ["sect"] : []),
    ]);
    const citations = dedupeCitationIds([
      ...interp.citations,
      ...classicalPack.extraCitationIds,
      ...(sectRelation !== null ? ["dorotheus_carmen", "brennan_hellenistic"] : []),
      ...(isYearLordActivated ? ["valens_anthologies"] : []),
    ]);

    const tEntId = getEntityIndexForBody(tBody);
    const nConEntId = timeUnknown && ANGLES_SET.has(nTarget.name)
      ? null
      : (nTarget.iauHostEntityIndex ?? null);
    const entityIds = dedupeEntityIds([tEntId, nTarget.entityIndex, nConEntId]);
    const currentOrbDeg = curDir?.orbDeg ?? orbAtPeak;
    const displayOrb = isExactPeakInWindow ? currentOrbDeg : orbAtPeak;
    const houseTag = !timeUnknown
      ? (transitHouse !== null && natalHouse !== null && transitHouse !== natalHouse
          ? `Transiting H${transitHouse} \u00b7 Natal H${natalHouse}`
          : natalHouse !== null
            ? `Natal H${natalHouse}`
            : transitHouse !== null
              ? `Transiting H${transitHouse}`
              : null)
      : null;
    const subtitleParts = [
      isExactPeakInWindow
        ? `Exact ${timestamp.dateTimeLabel}`
        : `${curDir?.motionState || "Active"} \u00b7 ${displayOrb.toFixed(1)}\u00b0 orb`,
      `${transitZodiac?.name || ""} ${transitZodiac?.degFormatted || ""}`.trim(),
      houseTag,
    ].filter(Boolean);

    const hit = {
      id: `transit_${tBody.toLowerCase()}_${aspect.name.toLowerCase()}_${nTarget.name.toLowerCase().replace(/\s+/g, "_")}_${isExactPeakInWindow ? Math.round(peakJdUtc * 100) : "active"}`,
      kind: isExactPeakInWindow ? "transit_peak" : "transit_active",
      domain: "astrology",
      isTransit: true,
      transitPlanet: tBody,
      transitBodyName: tBody,
      transitSymbol: PLANET_SYMBOLS[tBody] || "",
      natalBody: nTarget.name,
      natalBodyName: nTarget.name,
      natalLabel: nTarget.label,
      natalSymbol: nTarget.symbol,
      aspectName: aspect.name,
      aspectSymbol: aspect.symbol,
      angleDeg: aspect.angle,
      tone: aspect.tone || null,
      orbDeg: toFiniteNumberOrNull(currentOrbDeg),
      peakOrbDeg: isExactPeakInWindow ? toFiniteNumberOrNull(orbAtPeak) : null,
      currentOrbDeg: toFiniteNumberOrNull(currentOrbDeg),
      isExactPeakInWindow,
      jdUtc: peakJdUtc,
      exactJdUtc: isExactPeakInWindow ? peakJdUtc : null,
      isoUtc: timestamp.isoUtc,
      offsetDays: timestamp.offsetDays,
      offsetHours: timestamp.offsetHours,
      timestamp,
      transitLonDeg: startLon,
      currentTransitLonDeg: startLon,
      peakTransitLonDeg: lonAtPeak,
      transitSign: liveTransitZodiac?.name || null,
      transitDegFormatted: liveTransitZodiac?.degFormatted || null,
      peakSign: transitZodiac?.name || null,
      peakDegFormatted: transitZodiac?.degFormatted || null,
      natalLonDeg: nTarget.eclLonDeg,
      natalSign: nTarget.sign || null,
      natalDegFormatted: nTarget.degFormatted || null,
      transitHouse,
      natalHouse,
      timeUnknown,
      isRetrograde: isRx,
      dLonDegPerDay,
      dignity,
      modernRulership,
      classicalDignity,
      orbTier: cand.orbTier || (isExactPeakInWindow ? "exact_peak" : "compass_full"),
      effectiveMaxOrb: cand.effectiveMaxOrb ?? aspect.maxOrb,
      compassMaxOrb: cand.compassMaxOrb ?? aspect.maxOrb,
      sectRelation,
      isYearLordActivated,
      classicalCondition: classicalPack.classicalCondition,
      isPersonal,
      motionState,
      currentMotionState: effectiveCurrentMotionState,
      motionArrow: isStaleFutureMotion ? "\u2197" : (curDir?.motionArrow || "\u00b7"),
      cyclePhase,
      directionality: curDir
        ? (isStaleFutureMotion
            ? {
                ...curDir,
                motionState: effectiveCurrentMotionState,
                motionArrow: "\u2197",
                motionCue: "upcoming exact peak within this forecast window",
              }
            : curDir)
        : null,
      arena: arenaInfo.arena,
      arenaLabel: arenaInfo.arenaLabel,
      arenaSource: arenaInfo.arenaSource,
      houseTheme: arenaInfo.houseTheme,
      compassMode: compassEval?.mode || "astrological_aspect",
      interpretation: interp,
      title: fallbackHeadline,
      headline: interp.headline || fallbackHeadline,
      subtitle: subtitleParts.join(" \u00b7 "),
      summary: sanitizeAntiCliche(interp.summary),
      detail: interp.detail,
      sign: transitZodiac?.name || null,
      house: natalHouse,
      transitEntityId: tEntId,
      natalEntityId: nTarget.entityIndex,
      natalConEntityId: nConEntId,
      entityIds,
      primaryPassageIds,
      citations,
      provenance: {
        method: tBody === "Moon" ? "meeus_ch47_transit_regula_falsi" : "standish_transit_bisection",
        domain: "astrology",
        coordinateFrame: "geocentric_tropical_ecliptic_of_date",
        houseBasis: timeUnknown ? null : "whole_sign",
        sectBasis: sectObj.sect,
        yearLordActivated: isYearLordActivated,
        compassVerifiedMode: compassEval?.mode || "astrological_aspect",
        primaryPassageIds,
        citations,
      },
    };
    hit.importanceScore = scoreTransitImportance(hit, horizon);
    results.push(hit);
  }

  results.sort((a, b) => {
    if (horizon === "7d" || horizon === "30d") {
      if (a.isExactPeakInWindow !== b.isExactPeakInWindow) {
        return a.isExactPeakInWindow ? -1 : 1;
      }
    }
    return b.importanceScore - a.importanceScore;
  });
  return results;
}

export function scanGlobalAspectPeaks(startJdUtc, rangeDays = 7, opts = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0) return [];

  const tzOffsetStr = opts.tzOffsetStr || "+00:00";
  const ianaTz = opts.ianaTz || null;
  const horizon = normalizeReadingHorizon(
    opts.horizon || (span <= 0.3 ? "now" : span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d")
  );
  const catalogs = opts.catalogs || null;
  const dtDaysTt = getDeltaTDays(sUtc);
  const startJdTt = sUtc + dtDaysTt;
  const dirDtDays = horizon === "now" ? LIVE_LOOKAHEAD_DAYS : 0.25;
  const includeMoon = opts.includeMoon === true || (opts.includeMoon !== false && span <= 2.0);
  const bodies = includeMoon ? ["Moon", ...INGRESS_BODIES] : [...INGRESS_BODIES];
  const stepDays = span <= 2.0 ? 0.25 : 0.5;
  const maxActiveOrbCap = horizon === "30d" ? 3.5 : horizon === "7d" ? 5.0 : 8.0;

  const grids = new Map();
  for (const b of bodies) {
    grids.set(
      b,
      precomputeBodyGrid(b, startJdTt, span, b === "Moon" ? 0.125 : stepDays, b === "Moon" ? (opts.moonGrid || null) : null)
    );
  }

  const peaksByKey = new Map();
  const activeCandidates = [];

  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const bodyA = bodies[i];
      const bodyB = bodies[j];
      // Lunation scanner handles Sun-Moon exact quarters cleanly.
      if ((bodyA === "Sun" && bodyB === "Moon") || (bodyA === "Moon" && bodyB === "Sun")) {
        continue;
      }

      const gA = grids.get(bodyA);
      const gB = grids.get(bodyB);
      const useGrid = gA.stepDays <= gB.stepDays ? gA : gB;
      const isMoonPair = bodyA === "Moon" || bodyB === "Moon";
      const sameGrid = gA.stepDays === gB.stepDays && gA.jds.length === gB.jds.length;
      const pairLonsA = sameGrid ? gA.lons : useGrid.jds.map((jd) => getBodyLonAtJdTt(bodyA, jd));
      const pairLonsB = sameGrid ? gB.lons : useGrid.jds.map((jd) => getBodyLonAtJdTt(bodyB, jd));
      const startLonA = pairLonsA[0];
      const startLonB = pairLonsB[0];
      if (startLonA === null || startLonB === null) continue;
      const pairLookaheadDtDays = isMoonPair
        ? LIVE_LOOKAHEAD_DAYS
        : ((OUTER_TRANSIT_BODIES.has(bodyA) && OUTER_TRANSIT_BODIES.has(bodyB)) ? 0.25 : dirDtDays);
      const nextLonA = getBodyLonAtJdTt(bodyA, startJdTt + pairLookaheadDtDays);
      const nextLonB = getBodyLonAtJdTt(bodyB, startJdTt + pairLookaheadDtDays);

      for (const entry of MAJOR_ASPECT_SIGNED_TARGETS) {
        const aspect = entry.aspect;
        for (const signedTarget of entry.targets) {
          for (let s = 1; s < useGrid.jds.length; s++) {
            const lonAPrev = pairLonsA[s - 1];
            const lonBPrev = pairLonsB[s - 1];
            const lonACur = pairLonsA[s];
            const lonBCur = pairLonsB[s];
            if (lonAPrev === null || lonBPrev === null || lonACur === null || lonBCur === null) continue;

            const prevDiff = wrapSigned180Finite(lonAPrev - lonBPrev - signedTarget);
            const curDiff = wrapSigned180Finite(lonACur - lonBCur - signedTarget);
            if (Math.abs(curDiff - prevDiff) >= 40.0) continue;
            const crossed = (prevDiff < 0 && curDiff >= 0) || (prevDiff > 0 && curDiff <= 0);
            if (!crossed) continue;

            const jdPrev = useGrid.jds[s - 1];
            const jdCur = useGrid.jds[s];
            const fn = (jd) => {
              const la = getBodyLonAtJdTt(bodyA, jd);
              const lb = getBodyLonAtJdTt(bodyB, jd);
              return la === null || lb === null ? null : wrapSigned180Finite(la - lb - signedTarget);
            };
            const peakJdTt = isMoonPair
              ? refineSmoothCrossingJd(fn, jdPrev, jdCur, prevDiff, curDiff)
              : bisectEventJd(fn, jdPrev, jdCur, 16);
            if (peakJdTt === null) continue;

            const lonAPeak = getBodyLonAtJdTt(bodyA, peakJdTt);
            const lonBPeak = getBodyLonAtJdTt(bodyB, peakJdTt);
            const delta = computeEclipticDeltaDeg(lonAPeak, lonBPeak);
            if (delta === null || Math.abs(delta - aspect.angle) > 0.08) continue;

            const peakJdUtc = peakJdTt - dtDaysTt;
            const pairKey = `${bodyA}|${bodyB}|${aspect.name}`;
            const existingArr = peaksByKey.get(pairKey) || [];
            // Preserve retrograde double/triple hits separated by >= 0.5 days.
            if (existingArr.some((p) => Math.abs(p.peakJdUtc - peakJdUtc) < 0.5)) continue;
            existingArr.push({
              bodyA,
              bodyB,
              aspect,
              peakJdTt,
              peakJdUtc,
              lonAPeak,
              lonBPeak,
              orbAtPeak: Math.abs(delta - aspect.angle),
              startLonA,
              startLonB,
              nextLonA,
              nextLonB,
              pairLookaheadDtDays,
              isExactPeakInWindow: true,
            });
            peaksByKey.set(pairKey, existingArr);
          }
        }
      }

      const startDelta = computeEclipticDeltaDeg(startLonA, startLonB);
      if (startDelta === null) continue;
      const aspInfo = findCompassAspectForDelta(startDelta);
      if (aspInfo.match && aspInfo.match.major) {
        const orbContract = getCanonicalAspectOrb(aspInfo.match, {
          context: "global_transit",
          horizon,
        });
        const effCap = orbContract ? orbContract.maxOrb : aspInfo.match.maxOrb;
        if (aspInfo.match.orb <= effCap) {
          const pairKey = `${bodyA}|${bodyB}|${aspInfo.match.name}`;
          if (!peaksByKey.has(pairKey)) {
            activeCandidates.push({
              bodyA,
              bodyB,
              aspect: aspInfo.match,
              orbTier: orbContract?.orbTier || "compass_full",
              effectiveMaxOrb: effCap,
              compassMaxOrb: orbContract?.compassMaxOrb ?? aspInfo.match.maxOrb,
              peakJdTt: startJdTt,
              peakJdUtc: sUtc,
              lonAPeak: startLonA,
              lonBPeak: startLonB,
              orbAtPeak: aspInfo.match.orb,
              startLonA,
              startLonB,
              nextLonA,
              nextLonB,
              pairLookaheadDtDays,
              isExactPeakInWindow: false,
            });
          }
        }
      }
    }
  }

  const all = [];
  for (const arr of peaksByKey.values()) {
    for (const item of arr) all.push(item);
  }
  for (const item of activeCandidates) all.push(item);
  const results = [];

  for (const cand of all) {
    const {
      bodyA,
      bodyB,
      aspect,
      peakJdTt,
      peakJdUtc,
      lonAPeak,
      lonBPeak,
      orbAtPeak,
      startLonA,
      startLonB,
      nextLonA,
      nextLonB,
      pairLookaheadDtDays,
      isExactPeakInWindow,
    } = cand;

    const liveVecA = catalogs ? getBodyJ2000VecAtJdTt(bodyA, startJdTt, startLonA) : null;
    const liveVecB = catalogs ? getBodyJ2000VecAtJdTt(bodyB, startJdTt, startLonB) : null;
    const liveSignObjA = eclipticLonToZodiac(startLonA, catalogs, { j2000Vec: liveVecA });
    const liveSignObjB = eclipticLonToZodiac(startLonB, catalogs, { j2000Vec: liveVecB });
    const vecA = isExactPeakInWindow
      ? (catalogs ? getBodyJ2000VecAtJdTt(bodyA, peakJdTt, lonAPeak) : null)
      : liveVecA;
    const vecB = isExactPeakInWindow
      ? (catalogs ? getBodyJ2000VecAtJdTt(bodyB, peakJdTt, lonBPeak) : null)
      : liveVecB;
    const signObjA = isExactPeakInWindow
      ? eclipticLonToZodiac(lonAPeak, catalogs, { j2000Vec: vecA })
      : liveSignObjA;
    const signObjB = isExactPeakInWindow
      ? eclipticLonToZodiac(lonBPeak, catalogs, { j2000Vec: vecB })
      : liveSignObjB;
    const liveRxA = isPlanetRetrogradeAt(bodyA, startJdTt);
    const liveRxB = isPlanetRetrogradeAt(bodyB, startJdTt);
    const rxA = isExactPeakInWindow ? isPlanetRetrogradeAt(bodyA, peakJdTt) : liveRxA;
    const rxB = isExactPeakInWindow ? isPlanetRetrogradeAt(bodyB, peakJdTt) : liveRxB;
    const dLonDegPerDay = getBodySpeedDegPerDay(bodyA, peakJdTt);
    const sunLonAtPeak = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", peakJdTt));
    const sunIsA = bodyA === "Sun" && bodyB !== "Sun";
    const classicalPack = buildClassicalCondition({
      tBody: sunIsA ? bodyB : bodyA,
      transitLonDeg: sunIsA ? lonBPeak : lonAPeak,
      targetBody: sunIsA ? "Sun" : bodyB,
      targetLonDeg: sunIsA ? lonAPeak : lonBPeak,
      sunLonDeg: sunIsA ? lonAPeak : (bodyB === "Sun" ? lonBPeak : sunLonAtPeak),
      chartSect: "unknown",
      transitHouse: null,
      isPersonal: false,
      timeUnknown: false,
      peakJdTt,
    });
    const curDir = computeAspectDirectionality({
      lonA: startLonA,
      lonB: startLonB,
      nextLonA,
      nextLonB,
      exactAngleDeg: aspect.angle,
      bodyAName: bodyA,
      bodyBName: bodyB,
      bothNatal: false,
      dtDays: pairLookaheadDtDays,
    });
    const isFutureExactPeak = isExactPeakInWindow && peakJdUtc > sUtc + 0.05;
    const rawCurOrb = toFiniteNumberOrNull(curDir?.orbDeg);
    const isCurOutOfOrb = rawCurOrb !== null && rawCurOrb > aspect.maxOrb;
    const isStaleFutureMotion = isFutureExactPeak && (curDir?.motionState === "Separating" || isCurOutOfOrb);
    const motionState = isExactPeakInWindow ? "Exact Peak" : (curDir?.motionState || "Active");
    const effectiveCurrentMotionState = isFutureExactPeak
      ? (isStaleFutureMotion ? "Upcoming Peak" : (curDir?.motionState === "Exact Peak" ? "Exact Peak" : "Applying"))
      : (curDir?.motionState || motionState);
    const cyclePhase = curDir?.cyclePhase || null;
    const compassEval = evaluateCompassMeasurement(
      { kind: "sky", label: bodyA, eclLonDeg: lonAPeak, vec: vecA },
      { kind: "sky", label: bodyB, eclLonDeg: lonBPeak, vec: vecB },
      { catalogs }
    );
    const timestamp = buildTimestamp(peakJdUtc, sUtc, tzOffsetStr, ianaTz);
    const currentOrbDeg = toFiniteNumberOrNull(curDir?.orbDeg ?? orbAtPeak);
    const displayOrb = isExactPeakInWindow ? currentOrbDeg : orbAtPeak;

    const rawInterp = lookupGlobalAspectInterpretation({
      bodyA,
      bodyB,
      aspectName: aspect.name,
      signA: signObjA?.name || null,
      signB: signObjB?.name || null,
      motionState: effectiveCurrentMotionState,
      cyclePhase,
      isRetrogradeA: rxA,
      isRetrogradeB: rxB,
      orbDeg: isStaleFutureMotion ? orbAtPeak : displayOrb,
      horizon,
    });
    const fallbackHeadline = `${bodyA}${rxA ? " \u211E" : ""} ${aspect.symbol} ${bodyB}${rxB ? " \u211E" : ""}`;
    const interp = extractInterpretationFields(rawInterp, {
      headline: fallbackHeadline,
      summary: `${bodyA} (${signObjA?.name || ""}) forms a ${aspect.angle}\u00b0 ${aspect.name.toLowerCase()} with ${bodyB} (${signObjB?.name || ""}) in the sky.`,
      citations: ["ptolemy_tetrabiblos", "tarnas_cosmos_psyche"],
    });
    const primaryPassageIds = dedupeIds([
      "tropical_aspects",
      ...classicalPack.extraPassageIds,
    ]);
    const citations = dedupeCitationIds([
      ...interp.citations,
      ...classicalPack.extraCitationIds,
    ]);
    const entA = getEntityIndexForBody(bodyA);
    const entB = getEntityIndexForBody(bodyB);

    const score =
      (BODY_IMPORTANCE_WEIGHT[bodyA] ?? 5) * 1.2 +
      (BODY_IMPORTANCE_WEIGHT[bodyB] ?? 5) * 1.2 +
      (isExactPeakInWindow ? 12 : 0) +
      (curDir?.motionState === "Applying" ? 6 : 0) +
      Math.max(0, 8 - displayOrb * 1.4);

    results.push({
      id: `global_${bodyA.toLowerCase()}_${aspect.name.toLowerCase()}_${bodyB.toLowerCase()}_${isExactPeakInWindow ? Math.round(peakJdUtc * 100) : "active"}`,
      kind: "global_aspect",
      domain: "astrology_mundane",
      isTransit: false,
      timeUnknown: false,
      bodyA,
      bodyB,
      transitPlanet: bodyA,
      transitBodyName: bodyA,
      natalBodyName: bodyB,
      natalLabel: null,
      aspectName: aspect.name,
      aspectSymbol: aspect.symbol,
      angleDeg: aspect.angle,
      tone: aspect.tone || null,
      orbDeg: currentOrbDeg,
      peakOrbDeg: isExactPeakInWindow ? toFiniteNumberOrNull(orbAtPeak) : null,
      currentOrbDeg,
      isExactPeakInWindow,
      jdUtc: peakJdUtc,
      exactJdUtc: isExactPeakInWindow ? peakJdUtc : null,
      isoUtc: timestamp.isoUtc,
      offsetDays: timestamp.offsetDays,
      offsetHours: timestamp.offsetHours,
      timestamp,
      lonADeg: startLonA,
      lonBDeg: startLonB,
      currentLonA: startLonA,
      currentLonB: startLonB,
      peakLonA: lonAPeak,
      peakLonB: lonBPeak,
      transitLonDeg: startLonA,
      natalLonDeg: startLonB,
      signA: liveSignObjA?.name || null,
      signB: liveSignObjB?.name || null,
      transitSign: liveSignObjA?.name || null,
      natalSign: liveSignObjB?.name || null,
      degFormattedA: liveSignObjA?.degFormatted || null,
      degFormattedB: liveSignObjB?.degFormatted || null,
      transitDegFormatted: liveSignObjA?.degFormatted || null,
      natalDegFormatted: liveSignObjB?.degFormatted || null,
      peakSignA: signObjA?.name || null,
      peakSignB: signObjB?.name || null,
      peakDegFormattedA: signObjA?.degFormatted || null,
      peakDegFormattedB: signObjB?.degFormatted || null,
      bodyARx: liveRxA,
      bodyBRx: liveRxB,
      isRetrograde: liveRxA,
      isRetrogradeA: liveRxA,
      isRetrogradeB: liveRxB,
      peakBodyARx: rxA,
      peakBodyBRx: rxB,
      dLonDegPerDay,
      classicalCondition: classicalPack.classicalCondition,
      isYearLordActivated: false,
      motionState,
      currentMotionState: effectiveCurrentMotionState,
      motionArrow: isStaleFutureMotion ? "\u2197" : (curDir?.motionArrow || "\u00b7"),
      cyclePhase,
      directionality: curDir
        ? (isStaleFutureMotion
            ? {
                ...curDir,
                motionState: effectiveCurrentMotionState,
                motionArrow: "\u2197",
                motionCue: "upcoming exact peak within this forecast window",
              }
            : curDir)
        : null,
      compassMode: compassEval?.mode || "astrological_aspect",
      interpretation: interp,
      title: fallbackHeadline,
      headline: interp.headline || fallbackHeadline,
      subtitle: `${isExactPeakInWindow ? `Exact ${timestamp.dateTimeLabel}` : `${curDir?.motionState || "Active"} \u00b7 ${displayOrb.toFixed(1)}\u00b0 orb`} \u00b7 ${signObjA?.name || ""} / ${signObjB?.name || ""}`,
      summary: sanitizeAntiCliche(interp.summary),
      detail: interp.detail,
      sign: signObjA?.name || null,
      house: null,
      transitEntityId: entA,
      natalEntityId: entB,
      natalConEntityId: null,
      entityIds: dedupeEntityIds([entA, entB]),
      importanceScore: score,
      primaryPassageIds,
      citations,
      provenance: {
        method: (bodyA === "Moon" || bodyB === "Moon") ? "meeus_ch47_global_aspect_regula_falsi" : "standish_global_aspect_bisection",
        domain: "astrology_mundane",
        coordinateFrame: "geocentric_tropical_ecliptic_of_date",
        compassVerifiedMode: compassEval?.mode || "astrological_aspect",
        primaryPassageIds,
        citations,
      },
    });
  }

  results.sort((a, b) => b.importanceScore - a.importanceScore);
  return results;
}

function buildKeyDatesTimeline({
  lunations,
  seasonalMarkers,
  meteorShowers,
  signIngresses,
  stations,
  transitPeaks,
  globalAspectPeaks,
  mode,
  startJdUtc,
}) {
  const entries = [];
  const push = (item, kindLabel) => {
    const jd = toFiniteNumberOrNull(item?.jdUtc ?? item?.peakJdUtc);
    if (jd === null) return;
    entries.push({
      id: item.id,
      kind: item.kind,
      kindLabel,
      domain: item.domain,
      title: item.title || item.headline,
      subtitle: item.subtitle || "",
      jdUtc: jd,
      offsetDays: jd - startJdUtc,
      offsetLabel: formatOffsetLabel(jd - startJdUtc, (jd - startJdUtc) * 24),
      dateLabel: item.timestamp?.dateLabel || item.peakTimestamp?.dateLabel || null,
      timeLabel: item.timestamp?.timeLabel || item.peakTimestamp?.timeLabel || null,
      dateTimeLabel: item.timestamp?.dateTimeLabel || item.peakTimestamp?.dateTimeLabel || null,
      entityIds: item.entityIds || [],
    });
  };

  for (const e of lunations) push(e, "Lunar Quarter");
  for (const e of seasonalMarkers) push(e, "Seasonal Marker");
  for (const e of meteorShowers) {
    if (e.peakJdUtc !== null) push(e, "Meteor Peak");
  }
  for (const e of stations) {
    if (e.type !== "retrograde_active") push(e, "Station");
  }
  for (const e of signIngresses) push(e, "Sign Ingress");

  if (mode === "personal") {
    const exactAll = transitPeaks.filter((t) => t.isExactPeakInWindow);
    const nonMoonExact = exactAll.filter((t) => t.transitPlanet !== "Moon");
    const moonExact = exactAll.filter((t) => t.transitPlanet === "Moon");
    const timelineTransits = nonMoonExact.length > 0
      ? [...nonMoonExact.slice(0, 10), ...moonExact.slice(0, 4)]
      : exactAll.slice(0, 14);
    for (const e of timelineTransits) {
      push(e, "Exact Transit");
    }
  } else {
    for (const e of globalAspectPeaks.filter((t) => t.isExactPeakInWindow).slice(0, 12)) {
      push(e, "Sky Aspect");
    }
  }

  entries.sort((a, b) => jdSortVal(a.jdUtc) - jdSortVal(b.jdUtc));
  return entries;
}

export function scanTemporalEvents({
  startJdUtc,
  rangeDays = 30,
  natalChart = null,
  catalogs = null,
  latDeg = null,
  lonDeg = null,
  tzOffsetStr = "+00:00",
  ianaTz = null,
  mode = "personal",
  skyMatrix = null,
  horizon = null,
  includeMoonTransits = null,
  includeMoonIngresses = null,
  yearLord = null,
} = {}) {
  const sUtc = toFiniteNumberOrNull(startJdUtc);
  const span = toFiniteNumberOrNull(rangeDays);
  if (sUtc === null || span === null || span <= 0) {
    return {
      startJdUtc: sUtc,
      rangeDays: span,
      lunations: [],
      seasonalMarkers: [],
      meteorShowers: [],
      signIngresses: [],
      stations: [],
      transitPeaks: [],
      globalAspectPeaks: [],
      timeline: [],
    };
  }

  const normMode = normalizeReadingMode(mode);
  const normHorizon = normalizeReadingHorizon(
    horizon || (span <= 0.3 ? "now" : span <= 1.2 ? "24h" : span <= 8 ? "7d" : "30d")
  );
  const lat = toFiniteNumberOrNull(latDeg);
  const hemisphere = lat !== null && lat < 0 ? "southern" : "northern";
  const startJdTt = sUtc + getDeltaTDays(sUtc);
  const moonGrid = buildMoonGrid(startJdTt, span, 0.25);

  const lunations = scanLunationEvents(sUtc, span, normMode === "personal" ? natalChart : null, catalogs, {
    tzOffsetStr,
    ianaTz,
    horizon: normHorizon,
    moonGrid,
  });
  const seasonalMarkers = scanSeasonalIngresses(sUtc, span, { tzOffsetStr, ianaTz, hemisphere });
  const meteorShowers = scanMeteorShowers(sUtc, span, lat, skyMatrix, { tzOffsetStr, ianaTz });
  const signIngresses = scanSignIngresses(sUtc, span, normMode === "personal" ? natalChart : null, catalogs, {
    tzOffsetStr,
    ianaTz,
    horizon: normHorizon,
    includeMoon: includeMoonIngresses ?? (span <= 7.5),
    moonGrid,
  });
  const stations = scanStationEvents(sUtc, span, normMode === "personal" ? natalChart : null, catalogs, {
    tzOffsetStr,
    ianaTz,
    horizon: normHorizon,
  });
  const transitPeaks =
    normMode === "personal" && natalChart
      ? scanExactTransitPeaks(sUtc, span, natalChart, {
          tzOffsetStr,
          ianaTz,
          horizon: normHorizon,
          catalogs,
          includeMoon: includeMoonTransits ?? (span <= 7.5),
          yearLord,
        })
      : [];
  const globalAspectPeaks = scanGlobalAspectPeaks(sUtc, span, {
    tzOffsetStr,
    ianaTz,
    horizon: normHorizon,
    catalogs,
    includeMoon: span <= 2.0,
  });

  const timeline = buildKeyDatesTimeline({
    lunations,
    seasonalMarkers,
    meteorShowers,
    signIngresses,
    stations,
    transitPeaks,
    globalAspectPeaks,
    mode: normMode,
    startJdUtc: sUtc,
  });

  return {
    startJdUtc: sUtc,
    rangeDays: span,
    lunations,
    seasonalMarkers,
    meteorShowers,
    signIngresses,
    stations,
    transitPeaks,
    globalAspectPeaks,
    timeline,
  };
}

// =============================================================================
// 6. MULTI-HORIZON SYNTHESIS (Now · 24h · 7d · 30d | Personal & Global)
// =============================================================================

function resolveStartJdUtc(observationDate, skyState) {
  if (observationDate === null || observationDate === undefined) {
    const skyJd = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
    if (skyJd !== null) return skyJd;
    return Date.now() / MS_PER_DAY + UNIX_EPOCH_JD;
  }
  if (observationDate instanceof Date) {
    const ms = observationDate.getTime();
    if (!Number.isFinite(ms)) {
      throw new TypeError("Invalid observationDate: Date instance is NaN.");
    }
    return ms / MS_PER_DAY + UNIX_EPOCH_JD;
  }
  if (typeof observationDate === "number") {
    const num = toFiniteNumberOrNull(observationDate);
    if (num === null) {
      throw new TypeError(`Invalid observationDate: expected finite Julian Date UTC, got ${observationDate}.`);
    }
    return num;
  }
  if (typeof observationDate === "string") {
    const trimmed = observationDate.trim();
    if (!trimmed) {
      throw new TypeError("Invalid observationDate: empty string.");
    }
    const parsedMs = Date.parse(trimmed);
    if (!Number.isFinite(parsedMs)) {
      throw new TypeError(`Invalid observationDate string: ${JSON.stringify(observationDate)}.`);
    }
    return parsedMs / MS_PER_DAY + UNIX_EPOCH_JD;
  }
  throw new TypeError("Invalid observationDate: expected Date, ISO string, finite JD UTC number, or null/undefined.");
}

function buildVisiblePlanetsSection(skyState, obsLatDeg) {
  if (!skyState || !Array.isArray(skyState.planets)) return [];
  const allBodies = [...skyState.planets];
  if (skyState.timeState && toFiniteNumberOrNull(obsLatDeg) !== null && !allBodies.some((b) => b.name === "Pluto")) {
    try {
      allBodies.push(computePluto(skyState.timeState, obsLatDeg));
    } catch {
      // keep existing body list
    }
  }

  const sunBody = allBodies.find((b) => b.name === "Sun");
  const sunAlt = toFiniteNumberOrNull(sunBody?.altDeg);
  const isDaytime = sunAlt !== null && sunAlt > -2.0;

  // Law 3: Pure Astronomy section — zero zodiac signs, houses, or aspects.
  const out = [];
  for (const body of allBodies) {
    if (!body || body.name === "Sun") continue;
    const hz = (body.j2000Vec && skyState.skyMatrix)
      ? projectJ2000ToLiveAltAz(body.j2000Vec, skyState.skyMatrix)
      : null;
    const altDeg = hz?.altDeg ?? toFiniteNumberOrNull(body.altDeg);
    const azDeg = hz?.azDeg ?? toFiniteNumberOrNull(body.azDeg);
    const aboveHorizon = hz ? hz.aboveHorizon : (altDeg !== null ? altDeg >= 0 : false);
    const mag = toFiniteNumberOrNull(body.mag);
    const nakedEye = SYNODIC_ORBITAL_FACTS?.[body.name]?.nakedEye === true;
    const status = !aboveHorizon
      ? "Below horizon"
      : !nakedEye
        ? "Optical aid required"
        : isDaytime
          ? (body.name === "Moon" ? "Visible in daylight" : "Above horizon (daytime glare)")
          : "Naked-eye visible";

    out.push({
      id: `visible_${body.name.toLowerCase()}`,
      kind: "visible_planet",
      domain: "astronomy",
      name: body.name,
      symbol: body.symbol || PLANET_SYMBOLS[body.name] || "",
      altDeg,
      azDeg,
      compassDir: hz?.compassDir || null,
      aboveHorizon,
      mag,
      nakedEye,
      isRetrograde: Boolean(body.isRetrograde),
      phasePct: body.name === "Moon" ? toFiniteNumberOrNull(body.phasePct) : null,
      phaseName: body.name === "Moon" ? (body.phaseName || null) : null,
      observingStatus: status,
      primaryPassageIds: [],
      entityIndex: getEntityIndexForBody(body.name),
    });
  }
  out.sort((a, b) => {
    if (a.aboveHorizon !== b.aboveHorizon) return a.aboveHorizon ? -1 : 1;
    const magA = a.mag !== null ? a.mag : Number.POSITIVE_INFINITY;
    const magB = b.mag !== null ? b.mag : Number.POSITIVE_INFINITY;
    return magA - magB;
  });
  return out;
}

function buildLiveMomentPayload({
  skyState,
  startJdUtc,
  obsLatDeg,
  mode,
  transitPeaks,
  globalAspectPeaks,
  catalogs,
}) {
  const startJdTt = startJdUtc + getDeltaTDays(startJdUtc);
  const moonNow = computeMoonStateAtJdTt(startJdTt);
  const moonHourlySpeed = computeMoonHourlySpeedDeg(startJdTt);
  const moonVec = (moonNow && moonNow.moonLatDeg !== null)
    ? eclipticLonLatToJ2000Vec(moonNow.moonLonDeg, moonNow.moonLatDeg, startJdUtc, trueObliquityDeg(startJdTt))
    : null;
  const moonZodiac = moonNow ? eclipticLonToZodiac(moonNow.moonLonDeg, catalogs, { j2000Vec: moonVec }) : null;
  // Prefer topocentric Moon vector from skyState so liveMoment.moon.altDeg matches visiblePlanets to 0.00°
  const skyMoonBody = Array.isArray(skyState?.planets)
    ? skyState.planets.find((b) => b && b.name === "Moon")
    : null;
  const topoMoonVec = skyMoonBody?.j2000TopoVec || skyMoonBody?.j2000Vec || moonVec;
  const moonHz = (topoMoonVec && skyState?.skyMatrix) ? projectJ2000ToLiveAltAz(topoMoonVec, skyState.skyMatrix) : null;

  let observerAsc = null;
  let observerMc = null;
  const lstDeg = toFiniteNumberOrNull(skyState?.timeState?.lstDeg);
  const obliqDeg = toFiniteNumberOrNull(skyState?.timeState?.obliquityDeg);
  if (lstDeg !== null && obliqDeg !== null && obsLatDeg !== null) {
    const angles = computeAscendantAndMc(lstDeg, obsLatDeg, obliqDeg);
    if (angles) {
      const ascZ = eclipticLonToZodiac(angles.ascendantLonDeg, catalogs);
      const mcZ = eclipticLonToZodiac(angles.mcLonDeg, catalogs);
      observerAsc = {
        label: "Live Observer Ascendant (Eastern Horizon)",
        eclLonDeg: angles.ascendantLonDeg,
        sign: ascZ?.name || null,
        degFormatted: ascZ?.degFormatted || null,
        polarLatitude: angles.polarLatitude,
        polarSingular: angles.polarSingular,
        eclipticHorizonTangent: angles.eclipticHorizonTangent,
        mcBelowHorizon: angles.mcBelowHorizon,
        mcAltDeg: angles.mcAltDeg,
        rotationRateNote: "Rotates ~1\u00b0 every 4 minutes \u2014 distinct from your natal Rising sign.",
      };
      observerMc = {
        label: "Live Observer Midheaven (Upper Meridian)",
        eclLonDeg: angles.mcLonDeg,
        sign: mcZ?.name || null,
        degFormatted: mcZ?.degFormatted || null,
        polarLatitude: angles.polarLatitude,
        polarSingular: angles.polarSingular,
        eclipticHorizonTangent: angles.eclipticHorizonTangent,
        mcBelowHorizon: angles.mcBelowHorizon,
        mcAltDeg: angles.mcAltDeg,
        rotationRateNote: "Rotates ~1\u00b0 every 4 minutes \u2014 distinct from your natal Midheaven.",
      };
    }
  }

  const pool = mode === "personal" ? transitPeaks : globalAspectPeaks;
  const applyingList = pool.filter((p) => p.currentMotionState === "Applying" || p.currentMotionState === "Exact Peak");
  const tightestApplying = applyingList.length > 0
    ? [...applyingList].sort(
        (a, b) =>
          (toFiniteNumberOrNull(a.currentOrbDeg) ?? Number.POSITIVE_INFINITY) -
          (toFiniteNumberOrNull(b.currentOrbDeg) ?? Number.POSITIVE_INFINITY)
      )[0]
    : (pool[0] || null);

  return {
    moon: moonNow
      ? {
          sign: moonZodiac?.name || null,
          degFormatted: moonZodiac?.degFormatted || null,
          eclLonDeg: moonNow.moonLonDeg,
          phaseName: moonNow.phaseName,
          illumPct: moonNow.phasePct,
          waxing: moonNow.waxing,
          elongDeg: moonNow.elongDeg,
          motionPerHourDeg: moonHourlySpeed,
          altDeg: moonHz?.altDeg ?? null,
          azDeg: moonHz?.azDeg ?? null,
          compassDir: moonHz?.compassDir || null,
          aboveHorizon: moonHz?.aboveHorizon ?? null,
        }
      : null,
    observerAvailable: toFiniteNumberOrNull(obsLatDeg) !== null && Boolean(skyState),
    observerAsc,
    observerMc,
    tightestApplying: tightestApplying
      ? {
          id: tightestApplying.id,
          title: tightestApplying.title,
          aspectName: tightestApplying.aspectName,
          orbDeg: tightestApplying.currentOrbDeg ?? tightestApplying.orbDeg,
          motionState: tightestApplying.currentMotionState,
          cyclePhase: tightestApplying.cyclePhase,
          summary: tightestApplying.summary,
        }
      : null,
  };
}

function buildArenasSummary(transitPeaks, signIngresses, timeUnknown) {
  const buckets = {
    career: [],
    relationships: [],
    inner: [],
  };
  const addItem = (item) => {
    const key = item.arena && buckets[item.arena] ? item.arena : "inner";
    if (buckets[key].length < 4) {
      buckets[key].push({
        id: item.id,
        kind: item.kind,
        title: item.title,
        headline: item.headline,
        subtitle: item.subtitle,
        summary: item.summary,
        orbDeg: item.orbDeg ?? null,
        motionState: item.currentMotionState || item.motionState || null,
        house: timeUnknown ? null : (item.house ?? null),
        arenaSource: item.arenaSource || (timeUnknown ? "planetary_domain" : "house"),
        entityIds: item.entityIds || [],
      });
    }
  };

  const acceptedForArenas = [];
  for (const t of transitPeaks) {
    if (isMirrorAxisDuplicate(t, acceptedForArenas)) continue;
    acceptedForArenas.push(t);
    addItem(t);
  }
  for (const ing of signIngresses) {
    if (ing.planet === "Moon" || ing.planet === "Sun" || ing.isPersonal) addItem(ing);
  }

  const assignmentNote = timeUnknown
    ? "Assigned by planetary domain (birth time unknown \u2014 no house claimed)."
    : "Grouped by Whole-Sign natal houses.";

  const buildArena = (id) => {
    const meta = LIFE_ARENAS?.[id] || ARENA_FALLBACK_META[id];
    const items = buckets[id];
    const lead = items[0] || null;
    return {
      id,
      label: meta.label || meta.title || ARENA_FALLBACK_META[id].label,
      assignmentNote,
      itemCount: items.length,
      leadTitle: lead?.title || "Quiet background window",
      summary: lead
        ? lead.summary
        : `No tight major transits are dominating ${(meta.label || id).toLowerCase()} inside this window.`,
      items,
    };
  };

  return {
    career: buildArena("career"),
    relationships: buildArena("relationships"),
    inner: buildArena("inner"),
  };
}

function buildFramingNote(horizon, mode, timeUnknown) {
  if (mode === "global") {
    if (horizon === "now") {
      return "Live window: scans upcoming exact peaks within 6 hours and evaluates live applying/separating motion over a +15-minute lookahead, alongside the rotating observer horizon (~1\u00b0 every 4 minutes) and instantaneous lunar speed (~0.49\u00b0\u20130.63\u00b0/hour).";
    }
    if (horizon === "24h") {
      return "24-hour global sky arc: highlights today's active planetary alignments, Moon sign shifts, tonight's visible planets, and any active meteor showers.";
    }
    if (horizon === "7d") {
      return "7-day sky weather: tracks planetary aspects reaching exactness, sign ingresses, lunar quarter shifts, stations, and seasonal/meteor observing windows.";
    }
    return "30-day lunar month sky weather: spans a full synodic cycle (~29.5 days), planetary stations and retrogrades, outer/inner aspect peaks, and seasonal sky events.";
  }

  const timeNote = timeUnknown
    ? " Birth time is unknown, so readings omit natal Rising, Houses, and Hellenistic sect."
    : "";
  if (horizon === "now") {
    return `Live window: scans upcoming exact peaks within 6 hours and evaluates live applying/separating motion over a +15-minute lookahead, alongside the live rotating horizon (distinct from any natal Rising sign) and instantaneous lunar speed.${timeNote}`;
  }
  if (horizon === "24h") {
    return `Today's 24-hour arc: groups the strongest active transits and lunar shifts across Work & Direction, Bonds & Exchange, and Mind & Inner Rhythm.${timeNote}`;
  }
  if (horizon === "7d") {
    return `Weekly 7-day arc: prioritizes transits peaking this week, planetary sign ingresses, exact lunar quarters, and retrograde stations.${timeNote}`;
  }
  return `30-day lunar month arc: leads with your personal non-lunar planetary transit peaks alongside the full sequence of lunar quarters, sign ingresses, and stations (routine Moon micro-transits are omitted to keep focus on lasting arcs).${timeNote}`;
}

function formatOrbDetail(raw) {
  const peakOrb = toFiniteNumberOrNull(raw.peakOrbDeg);
  const curOrb = toFiniteNumberOrNull(raw.currentOrbDeg ?? raw.orbDeg);
  const motion = raw.currentMotionState || raw.motionState || null;
  if (raw.kind === "lunation") {
    const elong = toFiniteNumberOrNull(raw.elongTargetDeg ?? raw.elongDeg);
    return elong !== null && peakOrb !== null
      ? `Elongation ${elong}\u00b0 (peak orb ${peakOrb.toFixed(2)}\u00b0).`
      : null;
  }
  if (raw.isExactPeakInWindow && peakOrb !== null) {
    if (curOrb !== null && Math.abs(curOrb - peakOrb) > 0.15) {
      return `Peak orb ${peakOrb.toFixed(2)}\u00b0 at exact crossing; currently ${curOrb.toFixed(1)}\u00b0 away${motion ? ` (${motion.toLowerCase()})` : ""}.`;
    }
    return `Peak orb ${peakOrb.toFixed(2)}\u00b0 at exact crossing${motion ? ` (${motion.toLowerCase()})` : ""}.`;
  }
  if (curOrb !== null && raw.aspectName) {
    const angle = toFiniteNumberOrNull(raw.angleDeg);
    return `Currently ${curOrb.toFixed(2)}\u00b0 from exact ${angle !== null ? `${angle}\u00b0 ` : ""}${raw.aspectName}${motion ? ` (${motion.toLowerCase()})` : ""}.`;
  }
  return null;
}

function toUnifiedReadingItem(raw, auditBucket = null) {
  const citations = dedupeCitationIds(raw.citations || []);
  const ts = raw.timestamp || raw.peakTimestamp || null;
  const itemTimeUnknown = Boolean(raw.timeUnknown);
  const orbDetail = formatOrbDetail(raw);
  const whyText = [
    raw.provenance?.method ? `Computed using ${describeProvenanceMethod(raw.provenance.method)}.` : null,
    orbDetail,
    raw.domain === "astronomy"
      ? "Pure astronomical geometry (separate from tropical zodiac aspects)."
      : null,
    raw.house !== null && raw.house !== undefined
      ? `Placed in Whole-Sign House ${raw.house}.`
      : itemTimeUnknown && raw.domain === "astrology"
        ? "Birth time unknown \u2014 no Whole-Sign house or natal angle claimed."
        : null,
  ]
    .filter(Boolean)
    .join(" ");

  const curOrb = toFiniteNumberOrNull(raw.currentOrbDeg ?? raw.orbDeg);
  const peakOrb = toFiniteNumberOrNull(raw.peakOrbDeg);
  const rawOffDays = toFiniteNumberOrNull(raw.offsetDays);
  const isStaleUpcomingSep = Boolean(
    raw.isExactPeakInWindow &&
    raw.currentMotionState === "Separating" &&
    (rawOffDays === null || rawOffDays > 0.05)
  );

  return {
    id: raw.id,
    kind: raw.kind,
    domain: raw.domain,
    isTransit: Boolean(raw.isTransit),
    tone: raw.tone || null,
    title: raw.title || raw.headline,
    headline: raw.headline || raw.title,
    subtitle: raw.subtitle || "",
    summary: sanitizeAntiCliche(raw.summary || "", auditBucket),
    detail: sanitizeAntiCliche(raw.detail || "", auditBucket),
    interpretation: raw.interpretation || null,
    timestamp: ts,
    arena: raw.arena || null,
    arenaLabel: raw.arenaLabel || null,
    arenaSource: raw.arenaSource || null,
    transitPlanet: raw.transitPlanet || raw.planet || raw.bodyA || null,
    transitBodyName: raw.transitBodyName || raw.transitPlanet || raw.planet || raw.bodyA || null,
    natalBodyName: raw.natalBodyName || raw.natalBody || raw.bodyB || null,
    natalLabel: raw.natalLabel || null,
    bodyA: raw.bodyA || null,
    bodyB: raw.bodyB || null,
    lonADeg: toFiniteNumberOrNull(raw.lonADeg),
    lonBDeg: toFiniteNumberOrNull(raw.lonBDeg),
    currentLonA: toFiniteNumberOrNull(raw.currentLonA),
    currentLonB: toFiniteNumberOrNull(raw.currentLonB),
    peakLonA: toFiniteNumberOrNull(raw.peakLonA),
    peakLonB: toFiniteNumberOrNull(raw.peakLonB),
    signA: raw.signA || null,
    signB: raw.signB || null,
    peakSignA: raw.peakSignA || null,
    peakSignB: raw.peakSignB || null,
    degFormattedA: raw.degFormattedA || null,
    degFormattedB: raw.degFormattedB || null,
    peakDegFormattedA: raw.peakDegFormattedA || null,
    peakDegFormattedB: raw.peakDegFormattedB || null,
    bodyARx: raw.bodyARx ?? raw.isRetrogradeA ?? null,
    bodyBRx: raw.bodyBRx ?? raw.isRetrogradeB ?? null,
    isRetrogradeA: raw.isRetrogradeA ?? null,
    isRetrogradeB: raw.isRetrogradeB ?? null,
    peakBodyARx: raw.peakBodyARx ?? null,
    peakBodyBRx: raw.peakBodyBRx ?? null,
    aspectName: raw.aspectName || null,
    aspectSymbol: raw.aspectSymbol || null,
    angleDeg: toFiniteNumberOrNull(raw.angleDeg),
    orbDeg: curOrb,
    peakOrbDeg: peakOrb,
    exactOrbDeg: peakOrb,
    currentOrbDeg: toFiniteNumberOrNull(raw.currentOrbDeg),
    exactJdUtc: toFiniteNumberOrNull(raw.exactJdUtc),
    motionState: isStaleUpcomingSep
      ? (raw.motionState || "Upcoming Peak")
      : (raw.currentMotionState || raw.motionState || null),
    cyclePhase: raw.cyclePhase || null,
    transitLonDeg: toFiniteNumberOrNull(raw.transitLonDeg ?? raw.eclLonDeg ?? raw.moonLonDeg),
    currentTransitLonDeg: toFiniteNumberOrNull(raw.currentTransitLonDeg ?? raw.transitLonDeg),
    peakTransitLonDeg: toFiniteNumberOrNull(raw.peakTransitLonDeg),
    natalLonDeg: toFiniteNumberOrNull(raw.natalLonDeg),
    transitSign: raw.transitSign || raw.sign || raw.toSign || raw.signA || null,
    natalSign: raw.natalSign || raw.signB || null,
    transitDegFormatted: raw.transitDegFormatted || raw.degFormatted || raw.degFormattedA || null,
    natalDegFormatted: raw.natalDegFormatted || raw.degFormattedB || null,
    peakSign: raw.peakSign || null,
    peakDegFormatted: raw.peakDegFormatted || null,
    sign: raw.sign || raw.toSign || raw.signA || null,
    degFormatted: raw.degFormatted || raw.transitDegFormatted || raw.degFormattedA || null,
    house: raw.house ?? null,
    transitHouse: raw.transitHouse ?? null,
    natalHouse: raw.natalHouse ?? null,
    timeUnknown: itemTimeUnknown,
    isRetrograde: raw.isRetrograde ?? null,
    dLonDegPerDay: toFiniteNumberOrNull(raw.dLonDegPerDay),
    dignity: raw.dignity || null,
    modernRulership: raw.modernRulership || (raw.dignity?.system === "modern_psychological" ? raw.dignity : null),
    classicalDignity: raw.classicalDignity || raw.classicalCondition?.dignity || null,
    orbTier: raw.orbTier || null,
    effectiveMaxOrb: toFiniteNumberOrNull(raw.effectiveMaxOrb),
    compassMaxOrb: toFiniteNumberOrNull(raw.compassMaxOrb),
    sectRelation: raw.sectRelation ?? null,
    isYearLordActivated: Boolean(raw.isYearLordActivated),
    classicalCondition: raw.classicalCondition || null,
    isExactPeakInWindow: Boolean(raw.isExactPeakInWindow),
    importanceScore: toFiniteNumberOrNull(raw.importanceScore),
    // Event-specific geometry & metadata fields
    planet: raw.planet || null,
    direction: raw.direction || null,
    fromSign: raw.fromSign || null,
    toSign: raw.toSign || null,
    isRetrogradeIngress: raw.isRetrogradeIngress ?? null,
    phaseName: raw.phaseName || null,
    elongTargetDeg: toFiniteNumberOrNull(raw.elongTargetDeg ?? raw.elongDeg),
    illumPct: toFiniteNumberOrNull(raw.illumPct),
    eclipse: raw.eclipse || null,
    lunarDistance: raw.lunarDistance || null,
    distKm: toFiniteNumberOrNull(raw.distKm),
    solarLonDeg: toFiniteNumberOrNull(raw.solarLonDeg),
    displayName: raw.displayName || null,
    tropicalIngressSign: raw.tropicalIngressSign || null,
    peakSolarLonDeg: toFiniteNumberOrNull(raw.peakSolarLonDeg),
    zhr: toFiniteNumberOrNull(raw.zhr),
    speedKmS: toFiniteNumberOrNull(raw.speedKmS),
    parentBody: raw.parentBody || null,
    moonIllumPct: toFiniteNumberOrNull(raw.moonIllumPct),
    daysFromPeak: toFiniteNumberOrNull(raw.daysFromPeak),
    isPeakNow: raw.isPeakNow ?? null,
    isPeakNight: raw.isPeakNight ?? null,
    peaksInWindow: raw.peaksInWindow ?? null,
    iauCode: raw.iauCode || null,
    radiantConstellationIau: raw.radiantConstellationIau || null,
    radiantConstellationName: raw.radiantConstellationName || null,
    actualPolygonIau: raw.actualPolygonIau || null,
    radiantRaDeg: toFiniteNumberOrNull(raw.radiantRaDeg),
    radiantDecDeg: toFiniteNumberOrNull(raw.radiantDecDeg),
    radiantAltAz: raw.radiantAltAz || null,
    altDeg: toFiniteNumberOrNull(raw.altDeg),
    azDeg: toFiniteNumberOrNull(raw.azDeg),
    compassDir: raw.compassDir || null,
    aboveHorizon: raw.aboveHorizon ?? null,
    mag: toFiniteNumberOrNull(raw.mag),
    nakedEye: raw.nakedEye ?? null,
    observingStatus: raw.observingStatus || null,
    transitEntityId: Number.isInteger(raw.transitEntityId) ? raw.transitEntityId : null,
    natalEntityId: Number.isInteger(raw.natalEntityId) ? raw.natalEntityId : null,
    natalConEntityId: Number.isInteger(raw.natalConEntityId) ? raw.natalConEntityId : null,
    entityIds: dedupeEntityIds(raw.entityIds || []),
    primaryPassageIds: dedupeIds(raw.primaryPassageIds || raw.provenance?.primaryPassageIds || []),
    citations,
    citationRefs: raw.citationRefs || safeResolveCitationObjects(citations),
    provenance: raw.provenance || { method: "deterministic_ephemeris", domain: raw.domain, citations },
    why: whyText,
  };
}

function plural(n, singular, pluralForm = `${singular}s`) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function joinNaturalList(items) {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function formatStationWatch(stations) {
  if (!Array.isArray(stations) || stations.length === 0) return "";
  const upcoming = stations.filter(
    (s) => s.type === "station_retrograde" || s.type === "station_direct"
  );
  const active = stations.filter((s) => s.type === "retrograde_active");
  const clauses = [];

  if (upcoming.length > 0) {
    const upParts = upcoming.slice(0, 2).map((st) => {
      const verb = st.type === "station_retrograde" ? "stations retrograde" : "stations direct";
      const shortDate = st.timestamp?.dateLabel
        ? st.timestamp.dateLabel.replace(/,\s*\d{4}$/, "")
        : null;
      return shortDate ? `${st.planet} ${verb} ${shortDate}` : `${st.planet} ${verb}`;
    });
    clauses.push(joinNaturalList(upParts));
  }

  if (active.length > 0) {
    const rxLabels = active.slice(0, 3).map((st) => `${st.planet} (Rx)`);
    clauses.push(`${joinNaturalList(rxLabels)} currently retrograde`);
  }

  return clauses.join("; ");
}

function formatLiveLeadClause(lead) {
  if (!lead) return null;
  const peakOrb = toFiniteNumberOrNull(lead.peakOrbDeg);
  const curOrb = toFiniteNumberOrNull(lead.currentOrbDeg ?? lead.orbDeg);
  const stateLabel = (lead.motionState || "active").toLowerCase();
  if (lead.isExactPeakInWindow && peakOrb !== null && curOrb !== null && Math.abs(curOrb - peakOrb) > 0.15) {
    return `${lead.title} (peak orb ${peakOrb.toFixed(2)}\u00b0; currently ${curOrb.toFixed(1)}\u00b0 away, ${stateLabel})`;
  }
  if (curOrb !== null) {
    return `${lead.title} (${curOrb.toFixed(1)}\u00b0 orb, ${stateLabel})`;
  }
  return lead.title;
}

function buildReadingCopy({ horizon, mode, liveMoment, events, items, asOf, timeUnknown, auditBucket = null }) {
  const lead = items[0] || null;
  const moonNow = liveMoment?.moon;
  const rawPhase = moonNow?.phaseName || "";
  const moonPhaseLabel = rawPhase
    ? (/moon/i.test(rawPhase) ? rawPhase : `${rawPhase} Moon`)
    : "Moon";
  const moonDesc = moonNow?.sign
    ? `${moonPhaseLabel} in ${moonNow.sign} (${moonNow.degFormatted || ""})`
    : null;
  const moonRate = toFiniteNumberOrNull(moonNow?.motionPerHourDeg);
  const moonRateText = moonRate !== null ? `~${moonRate.toFixed(2)}\u00b0 per hour` : "its current orbital pace";

  let headline = "";
  let overview = "";

  if (mode === "global") {
    if (horizon === "now") {
      headline = lead
        ? `${lead.title} leads the live sky`
        : (moonDesc ? `${moonDesc} overhead` : "Live Sky Conditions");
      const leadClause = formatLiveLeadClause(lead);
      overview = [
        moonDesc ? `Right now the ${moonDesc} moves at ${moonRateText}.` : null,
        liveMoment?.observerAsc?.sign
          ? `At ${asOf.localLabel || "this moment"}, ${liveMoment.observerAsc.sign} ${liveMoment.observerAsc.degFormatted || ""} rises on the eastern horizon.`
          : null,
        leadClause ? `The tightest active planetary alignment is ${leadClause}.` : null,
      ].filter(Boolean).join(" ");
    } else if (horizon === "24h") {
      headline = lead ? `${lead.title} anchors today's sky` : "Today's Planetary Sky";
      const aboveNaked = (events.visiblePlanets || []).filter((p) => p.aboveHorizon && p.nakedEye);
      const visCount = aboveNaked.length;
      const glareCount = aboveNaked.filter((p) => /daytime glare/i.test(String(p.observingStatus || ""))).length;
      const visClause = visCount > 0
        ? (glareCount === visCount
            ? `${plural(visCount, "naked-eye Solar System body sits", "naked-eye Solar System bodies sit")} above your horizon (obscured by daytime glare).`
            : `${plural(visCount, "naked-eye Solar System body is", "naked-eye Solar System bodies are")} currently above your horizon.`)
        : null;
      overview = [
        lead ? `Over the next 24 hours, ${lead.title} sets the central planetary tone.` : null,
        moonDesc ? `Current lunar phase: ${moonDesc}.` : null,
        visClause,
      ].filter(Boolean).join(" ");
    } else if (horizon === "7d") {
      const eclipsesInWindow = events.lunations.filter((l) => l.eclipse?.isEclipse);
      const eclipseLead = eclipsesInWindow[0] || null;
      headline = `${eclipseLead ? eclipseLead.title : (events.lunations.length > 0 ? events.lunations[0].title : (lead?.title || "7-Day Sky Weather"))}`;
      const exactGlobalCount = events.globalAspectPeaks.filter((a) => a.isExactPeakInWindow).length;
      const stationWatch = formatStationWatch(events.stations);
      const eclipseNote = eclipseLead
        ? `Eclipse alert: ${eclipseLead.title} on ${eclipseLead.timestamp.dateLabel}.`
        : null;
      overview = [
        events.globalAspectPeaks.length > 0
          ? `${plural(exactGlobalCount, "exact planetary aspect peak")} and ${plural(events.signIngresses.length, "sign ingress", "sign ingresses")} fall within the next 7 days.`
          : "Steady planetary background across the next 7 days.",
        eclipseNote || (events.lunations.length > 0 ? `Primary lunar marker: ${events.lunations[0].title} on ${events.lunations[0].timestamp.dateLabel}.` : null),
        stationWatch ? `Station watch: ${stationWatch}.` : null,
        events.meteorShowers.length > 0 ? `Meteor watch: ${events.meteorShowers[0].title}.` : null,
      ].filter(Boolean).join(" ");
    } else {
      const eclipsesInWindow = events.lunations.filter((l) => l.eclipse?.isEclipse);
      headline = eclipsesInWindow.length > 0
        ? eclipsesInWindow[0].title
        : (events.lunations.length >= 2
            ? `${events.lunations[0].title} through ${events.lunations[events.lunations.length - 1].phaseName}`
            : (lead?.title || "30-Day Lunar Month Weather"));
      const rxCount = events.stations.filter((s) => s.type === "station_retrograde" || s.type === "station_direct").length;
      const stationWatch = formatStationWatch(events.stations);
      const showerLabel = events.meteorShowers.length === 1
        ? "Active meteor shower window"
        : "Active meteor shower windows";
      const eclipseClause = eclipsesInWindow.length > 0
        ? `${plural(eclipsesInWindow.length, "eclipse")} in window: ${eclipsesInWindow.slice(0, 2).map((e) => `${e.title} (${e.timestamp.dateLabel.replace(/,\s*\d{4}$/, "")})`).join("; ")}.`
        : null;
      overview = [
        `This 30-day lunar month spans ${plural(events.lunations.length, "primary lunar quarter")}, ${plural(events.signIngresses.length, "planetary sign ingress", "planetary sign ingresses")}, and ${plural(rxCount, "station change")}.`,
        eclipseClause,
        stationWatch ? `Retrograde/station focus: ${stationWatch}.` : null,
        events.seasonalMarkers.length > 0 ? `Seasonal turn: ${events.seasonalMarkers[0].displayName} (${events.seasonalMarkers[0].timestamp.dateLabel}).` : null,
        events.meteorShowers.length > 0 ? `${showerLabel}: ${events.meteorShowers.slice(0, 2).map((m) => m.name).join(", ")}.` : null,
      ].filter(Boolean).join(" ");
    }
  } else {
    if (horizon === "now") {
      headline = lead ? `Now: ${lead.title}` : (moonDesc ? `Now: ${moonDesc}` : "Live Personal Transit Check");
      const leadClause = formatLiveLeadClause(lead);
      overview = [
        leadClause ? `Tightest active contact right now is ${leadClause}.` : "No tight major transit peaks sit inside this exact minute.",
        moonDesc ? `The ${moonDesc} shifts ${moonRateText}.` : null,
        liveMoment?.observerAsc?.sign && !timeUnknown
          ? `Local eastern horizon currently crosses ${liveMoment.observerAsc.sign} ${liveMoment.observerAsc.degFormatted || ""} (distinct from your natal Rising).`
          : null,
      ].filter(Boolean).join(" ");
    } else if (horizon === "24h") {
      headline = lead ? `Today: ${lead.title}` : "Today's 24-Hour Personal Arc";
      const exactDayCount = events.transitPeaks.filter((t) => t.isExactPeakInWindow).length;
      overview = [
        lead ? `${lead.title} leads the next 24 hours (${lead.arenaLabel || "personal focus"}).` : "A quiet 24-hour transit window between major peaks.",
        `${plural(exactDayCount, "exact transit peak")} ${exactDayCount === 1 ? "completes" : "complete"} within 24 hours.`,
        timeUnknown ? "Houses and sect are withheld because birth time is unknown." : null,
      ].filter(Boolean).join(" ");
    } else if (horizon === "7d") {
      headline = lead ? `This Week: ${lead.title}` : "Your 7-Day Transit Arc";
      const exactWeekCount = events.transitPeaks.filter((t) => t.isExactPeakInWindow).length;
      const stationWatch = formatStationWatch(events.stations);
      const eclipsesInWindow = events.lunations.filter((l) => l.eclipse?.isEclipse);
      const eclipseClause = eclipsesInWindow.length > 0
        ? `Eclipse alert: ${eclipsesInWindow[0].title} (${eclipsesInWindow[0].timestamp.dateLabel.replace(/,\s*\d{4}$/, "")}).`
        : null;
      overview = [
        `${plural(exactWeekCount, "exact personal transit peak")}, ${plural(events.signIngresses.length, "sign ingress", "sign ingresses")}, and ${plural(events.lunations.length, "lunar quarter")} land in the next 7 days.`,
        eclipseClause,
        stationWatch ? `Station watch: ${stationWatch}.` : null,
      ].filter(Boolean).join(" ");
    } else {
      headline = lead ? `30-Day Arc: ${lead.title}` : "Your 30-Day Lunar Month Arc";
      const exactMonthCount = events.transitPeaks.filter((t) => t.isExactPeakInWindow).length;
      const stationWatch = formatStationWatch(events.stations);
      const eclipsesInWindow = events.lunations.filter((l) => l.eclipse?.isEclipse);
      const eclipseClause = eclipsesInWindow.length > 0
        ? `${plural(eclipsesInWindow.length, "eclipse")} in window: ${eclipsesInWindow.slice(0, 2).map((e) => `${e.title} (${e.timestamp.dateLabel.replace(/,\s*\d{4}$/, "")})`).join("; ")}.`
        : null;
      overview = [
        `Over the next 30 days, ${plural(exactMonthCount, "exact planetary transit peak")}, ${plural(events.lunations.length, "lunar quarter")}, and ${plural(events.signIngresses.length, "planetary sign ingress", "planetary sign ingresses")} shape your chart.`,
        eclipseClause,
        stationWatch ? `Retrograde/station focus: ${stationWatch}.` : null,
      ].filter(Boolean).join(" ");
    }
  }

  return {
    headline: sanitizeAntiCliche(headline, auditBucket),
    overview: sanitizeAntiCliche(overview, auditBucket),
  };
}

function selectFeaturedItems({ mode, horizon, events, auditBucket = null }) {
  const rawList = [];
  if (mode === "personal") {
    if (horizon === "now") {
      rawList.push(...selectDiversePersonalTransits(events.transitPeaks, { horizon, limit: 6 }));
      if (rawList.length < 3) rawList.push(...events.globalAspectPeaks.slice(0, 2));
    } else if (horizon === "24h") {
      rawList.push(...selectDiversePersonalTransits(events.transitPeaks, { horizon, limit: 7 }));
      rawList.push(...events.lunations.slice(0, 2));
      rawList.push(...events.signIngresses.slice(0, 2));
      rawList.push(...events.stations.filter((s) => s.type !== "retrograde_active").slice(0, 1));
    } else if (horizon === "7d") {
      rawList.push(...selectDiversePersonalTransits(events.transitPeaks, { horizon, limit: 6 }));
      const orderedLunations = [
        ...events.lunations.filter((l) => l.eclipse?.isEclipse),
        ...events.lunations.filter((l) => !l.eclipse?.isEclipse),
      ];
      rawList.push(...orderedLunations.slice(0, 2));
      const orderedStations = [
        ...events.stations.filter((s) => s.type !== "retrograde_active"),
        ...events.stations.filter((s) => s.type === "retrograde_active"),
      ];
      rawList.push(...orderedStations.slice(0, 2));
      rawList.push(...events.signIngresses.slice(0, 3));
    } else {
      // N8: Lead personal 30d with exact slower-body personal transit peaks,
      // then eclipses, upcoming stations, sign ingresses, lunations, and active retrogrades.
      const exactPersonal = events.transitPeaks.filter((t) => t.isExactPeakInWindow);
      const personalPool = selectDiversePersonalTransits(
        exactPersonal.length >= 6 ? exactPersonal : events.transitPeaks,
        { horizon, limit: 8 }
      );
      const eclipses = events.lunations.filter((l) => l.eclipse?.isEclipse);
      const regularLunations = events.lunations.filter((l) => !l.eclipse?.isEclipse);
      const upcomingStations = events.stations.filter((s) => s.type !== "retrograde_active");
      const activeStations = events.stations.filter((s) => s.type === "retrograde_active");
      rawList.push(...personalPool);
      rawList.push(...eclipses);
      rawList.push(...upcomingStations.slice(0, 2));
      rawList.push(...events.signIngresses.slice(0, 3));
      rawList.push(...regularLunations.slice(0, 4));
      rawList.push(...activeStations.slice(0, 2));
    }
  } else {
    if (horizon === "now") {
      rawList.push(...events.globalAspectPeaks.slice(0, 6));
      rawList.push(...events.meteorShowers.filter((m) => m.isPeak).slice(0, 2));
    } else if (horizon === "24h") {
      rawList.push(...events.globalAspectPeaks.slice(0, 6));
      rawList.push(...events.lunations.slice(0, 2));
      rawList.push(...events.signIngresses.slice(0, 2));
      rawList.push(...events.meteorShowers.slice(0, 2));
    } else if (horizon === "7d") {
      const orderedLunations = [
        ...events.lunations.filter((l) => l.eclipse?.isEclipse),
        ...events.lunations.filter((l) => !l.eclipse?.isEclipse),
      ];
      rawList.push(...orderedLunations.slice(0, 2));
      rawList.push(...events.globalAspectPeaks.slice(0, 5));
      const orderedStations = [
        ...events.stations.filter((s) => s.type !== "retrograde_active"),
        ...events.stations.filter((s) => s.type === "retrograde_active"),
      ];
      rawList.push(...orderedStations.slice(0, 2));
      rawList.push(...events.signIngresses.slice(0, 3));
      rawList.push(...events.seasonalMarkers.slice(0, 2));
      rawList.push(...events.meteorShowers.slice(0, 3));
    } else {
      const orderedLunations = [
        ...events.lunations.filter((l) => l.eclipse?.isEclipse),
        ...events.lunations.filter((l) => !l.eclipse?.isEclipse),
      ];
      rawList.push(...orderedLunations.slice(0, 4));
      rawList.push(...events.seasonalMarkers.slice(0, 2));
      const orderedStations = [
        ...events.stations.filter((s) => s.type !== "retrograde_active"),
        ...events.stations.filter((s) => s.type === "retrograde_active"),
      ];
      rawList.push(...orderedStations.slice(0, 3));
      rawList.push(...events.globalAspectPeaks.slice(0, 5));
      rawList.push(...events.signIngresses.slice(0, 4));
      rawList.push(...events.meteorShowers.slice(0, 4));
    }
  }

  const seen = new Set();
  const seenDignitySect = new Set();
  const deduped = [];
  for (const r of rawList) {
    if (!r || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    const unified = toUnifiedReadingItem(r, auditBucket);
    if ((unified.kind === "transit_peak" || unified.kind === "transit_active") && unified.interpretation) {
      const focus = unified.interpretation.practicalFocus || "";
      const nuance = unified.interpretation.nuanceNote || "";
      const motionPhase = unified.interpretation.motionPhaseNote || "";
      const dsKey = `${unified.transitPlanet || ""}|${unified.transitSign || ""}|${unified.dignity?.kind || ""}|${unified.sectRelation || ""}`;
      const alreadyExplained = seenDignitySect.has(dsKey);
      seenDignitySect.add(dsKey);
      const timingNote = alreadyExplained && motionPhase ? motionPhase : nuance;
      const composed = [focus, timingNote].filter(Boolean).join(" ").trim();
      if (composed) {
        unified.detail = sanitizeAntiCliche(composed, auditBucket);
      }
    }
    deduped.push(unified);
  }
  return deduped;
}

export function computeMultiHorizonReading({
  birthProfile = null,
  natalChart = null,
  skyState = null,
  observationDate = null,
  latDeg = null,
  lonDeg = null,
  tzOffsetStr = null,
  ianaTz = null,
  horizon = "24h",
  mode = "personal",
  catalogs = null,
} = {}) {
  const normHorizon = normalizeReadingHorizon(horizon);
  const normMode = normalizeReadingMode(mode);
  const horizonMeta = READING_HORIZONS[normHorizon];
  const clicheViolations = [];

  const resolvedProfile =
    normMode === "personal"
      ? (birthProfile && typeof birthProfile === "object"
          ? birthProfile
          : (natalChart?.profile || DEFAULT_BIRTH_PROFILE))
      : null;
  const resolvedNatalChart =
    normMode === "personal"
      ? (natalChart || computeBirthChart(resolvedProfile, catalogs))
      : null;
  const timeUnknown = normMode === "personal"
    ? Boolean(resolvedNatalChart?.timeUnknown || !resolvedNatalChart?.risingSign)
    : false;

  // Law 1 & Law 2: Global mode NEVER inherits birthProfile coordinates or timezone,
  // and NEVER fabricates (0, 0) Null Island observer geometry when coordinates are absent.
  // Callers who legitimately pass numeric `0` are preserved by `toFiniteNumberOrNull`.
  const obsLatDeg = normMode === "global"
    ? (toFiniteNumberOrNull(latDeg) ?? toFiniteNumberOrNull(skyState?.latDeg) ?? null)
    : (toFiniteNumberOrNull(latDeg) ??
        toFiniteNumberOrNull(skyState?.latDeg) ??
        toFiniteNumberOrNull(resolvedProfile?.latDeg) ??
        DEFAULT_BIRTH_PROFILE.latDeg);
  const obsLonDeg = normMode === "global"
    ? (toFiniteNumberOrNull(lonDeg) ?? toFiniteNumberOrNull(skyState?.lonDeg) ?? null)
    : (toFiniteNumberOrNull(lonDeg) ??
        toFiniteNumberOrNull(skyState?.lonDeg) ??
        toFiniteNumberOrNull(resolvedProfile?.lonDeg) ??
        DEFAULT_BIRTH_PROFILE.lonDeg);
  const hasObserverCoords = obsLatDeg !== null && obsLonDeg !== null;

  const skyTzFromMin = formatTzOffsetFromMin(toFiniteNumberOrNull(skyState?.timeState?.tzOffsetMin));
  const rawTz =
    (typeof tzOffsetStr === "string" && tzOffsetStr.trim() ? tzOffsetStr.trim() : null) ||
    (typeof skyState?.timeState?.tzOffsetStr === "string" && skyState.timeState.tzOffsetStr.trim()
      ? skyState.timeState.tzOffsetStr.trim()
      : null) ||
    skyTzFromMin ||
    (normMode === "personal" ? resolvedProfile?.tzOffsetStr : null) ||
    "+00:00";
  const effectiveTz = sanitizeTzOffsetStr(rawTz);
  const effectiveIanaTz =
    (typeof ianaTz === "string" && ianaTz.trim() ? ianaTz.trim() : null) ||
    (normMode === "personal" && typeof resolvedProfile?.ianaTz === "string" ? resolvedProfile.ianaTz.trim() : null) ||
    null;

  const startJdUtc = resolveStartJdUtc(observationDate, skyState);

  const skyJd = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
  const skyLat = toFiniteNumberOrNull(skyState?.latDeg);
  const skyLon = toFiniteNumberOrNull(skyState?.lonDeg);
  const canReuseSky = Boolean(
    hasObserverCoords &&
    skyState &&
    skyJd !== null &&
    skyLat !== null &&
    skyLon !== null &&
    Math.abs(skyJd - startJdUtc) < 1e-4 &&
    Math.abs(skyLat - obsLatDeg) < 0.05 &&
    Math.abs(skyLon - obsLonDeg) < 0.05
  );

  const activeSkyState = canReuseSky
    ? skyState
    : (hasObserverCoords
        ? computeSkyState(
            {
              jdUtc: startJdUtc,
              latDeg: obsLatDeg,
              lonDeg: obsLonDeg,
              tzOffsetStr: effectiveTz,
              includeGreatCircles: false,
              includeGraticule: false,
              skipStarCounts: true,
            },
            catalogs
          )
        : null);

  const asOfTs = buildTimestamp(startJdUtc, startJdUtc, effectiveTz, effectiveIanaTz);
  const hemisphere = obsLatDeg === null ? null : (obsLatDeg < 0 ? "southern" : "northern");
  const asOf = {
    jdUtc: startJdUtc,
    isoUtc: asOfTs.isoUtc,
    isoLocal: asOfTs.isoLocal,
    localLabel: asOfTs.dateTimeLabel,
    dateLabel: asOfTs.dateLabel,
    timeLabel: asOfTs.timeLabel,
    tzOffsetStr: asOfTs.tzOffsetStr,
    ianaTz: asOfTs.ianaTz,
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    hemisphere,
    observerAvailable: hasObserverCoords,
  };

  const sect = normMode === "personal" ? computeHellenisticSect(resolvedNatalChart) : null;
  const localDateMatch = typeof asOfTs.isoLocal === "string"
    ? /^(-?\d{1,4}-\d{2}-\d{2})/.exec(asOfTs.isoLocal)
    : null;
  const profection = normMode === "personal"
    ? (computeAnnualProfection(resolvedNatalChart, startJdUtc, {
        targetLocalDateStr: localDateMatch ? localDateMatch[1] : null,
      }) || null)
    : null;
  const yearLord = profection?.available && profection.yearLord ? profection.yearLord : null;
  const scanSpanDays = normHorizon === "now" ? 0.25 : horizonMeta.days;

  const events = scanTemporalEvents({
    startJdUtc,
    rangeDays: scanSpanDays,
    natalChart: resolvedNatalChart,
    catalogs,
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: effectiveTz,
    ianaTz: effectiveIanaTz,
    mode: normMode,
    skyMatrix: activeSkyState?.skyMatrix || null,
    horizon: normHorizon,
    includeMoonTransits: normHorizon !== "30d",
    includeMoonIngresses: normHorizon === "24h" || normHorizon === "7d",
    yearLord,
  });

  const visiblePlanets = buildVisiblePlanetsSection(activeSkyState, obsLatDeg);
  const liveMoment = buildLiveMomentPayload({
    skyState: activeSkyState,
    startJdUtc,
    obsLatDeg,
    mode: normMode,
    transitPeaks: events.transitPeaks,
    globalAspectPeaks: events.globalAspectPeaks,
    catalogs,
  });

  const items = selectFeaturedItems({ mode: normMode, horizon: normHorizon, events, auditBucket: clicheViolations });
  const copy = buildReadingCopy({
    horizon: normHorizon,
    mode: normMode,
    liveMoment,
    events: { ...events, visiblePlanets },
    items,
    asOf,
    timeUnknown,
    auditBucket: clicheViolations,
  });
  const framingNote = buildFramingNote(normHorizon, normMode, timeUnknown);

  const arenas =
    normMode === "personal" && normHorizon !== "now"
      ? buildArenasSummary(events.transitPeaks, events.signIngresses, timeUnknown)
      : null;

  const subjectSummary =
    normMode === "personal" && resolvedNatalChart
      ? {
          label: resolvedProfile?.firstName || "Chart Holder",
          dateStr: resolvedProfile?.dateStr || null,
          timeStr: timeUnknown ? null : (resolvedProfile?.timeStr || null),
          locationLabel: resolvedProfile?.label || resolvedProfile?.locationName || null,
          timeUnknown,
          sunSign: resolvedNatalChart.sunSign?.name || null,
          sunDegFormatted: resolvedNatalChart.sunSign?.degFormatted || null,
          moonSign: resolvedNatalChart.moonSign?.name || null,
          moonDegFormatted: resolvedNatalChart.moonSign?.degFormatted || null,
          risingSign: timeUnknown ? null : (resolvedNatalChart.risingSign?.name || null),
          risingDegFormatted: timeUnknown ? null : (resolvedNatalChart.risingSign?.degFormatted || null),
          mcSign: timeUnknown ? null : (resolvedNatalChart.mcSign?.name || null),
          sect: sect?.sect || "unknown",
          summaryText: resolvedNatalChart.summaryText || "",
        }
      : null;

  const activeEntityIds = dedupeEntityIds([
    ...items.flatMap((it) => it.entityIds || []),
    ...(normMode === "global" ? visiblePlanets.filter((p) => p.aboveHorizon).map((p) => p.entityIndex) : []),
  ]);

  const allCitationIds = dedupeCitationIds([
    "meeus_aa",
    ...items.flatMap((it) => it.citations || []),
    ...(sect ? sect.citations : []),
    ...(Array.isArray(profection?.citations) ? profection.citations : []),
  ]);
  const allPrimaryPassageIds = dedupeIds([
    ...items.flatMap((it) => it.primaryPassageIds || []),
    ...(profection?.available && profection.passageId ? [profection.passageId] : []),
  ]);
  const resolvedCitationList = safeResolveCitationObjects(allCitationIds);

  const diffTimeBucket = normHorizon === "now"
    ? Math.floor(startJdUtc * 1440) // minute-level key
    : Math.floor(startJdUtc); // day-level key
  const diffSubject = normMode === "personal"
    ? `${resolvedProfile?.dateStr || "na"}_${timeUnknown ? "tu" : (resolvedProfile?.timeStr || "na")}_${resolvedNatalChart?.sunSign?.name || "na"}`
    : "global";
  const topIds = items.slice(0, 3).map((it) => it.id).join(",");
  const differentiationKey = `${normMode}|${normHorizon}|${diffSubject}|${diffTimeBucket}|${topIds}`;

  return {
    schemaVersion: "heavens.readings.v1",
    engineVersion: READINGS_ENGINE_VERSION,
    mode: normMode,
    horizon: normHorizon,
    horizonMeta,
    domain: normMode === "personal" ? "astrology" : "astronomy_mundane",
    timeUnknown,
    asOf,
    subjectSummary,
    sect,
    profection,
    headline: copy.headline,
    framingNote,
    overview: copy.overview,
    arenas,
    liveMoment,
    items,
    sections: {
      lunations: events.lunations,
      ingresses: events.signIngresses,
      stations: events.stations,
      transitPeaks: events.transitPeaks,
      globalAspectPeaks: events.globalAspectPeaks,
      meteorShowers: events.meteorShowers,
      seasonalMarkers: events.seasonalMarkers,
      visiblePlanets,
    },
    keyDatesTimeline: events.timeline,
    activeEntityIds,
    provenance: {
      method: "deterministic_ephemeris_rule_synthesis",
      citations: resolvedCitationList,
      citationIds: allCitationIds,
      primaryPassageIds: allPrimaryPassageIds,
      explanationCount: items.length,
      ebookWishlistCount: Array.isArray(OWNER_EBOOK_WISHLIST) ? OWNER_EBOOK_WISHLIST.length : 0,
      synodicMonthDays: toFiniteNumberOrNull(SYNODIC_ORBITAL_FACTS?.Moon?.synodicPeriodDays),
      antiClicheAudit: {
        passed: clicheViolations.length === 0,
        violationCount: clicheViolations.length,
        violations: clicheViolations,
      },
    },
    differentiationKey,
  };
}

export function computePersonalReadingForHorizon(args = {}) {
  return computeMultiHorizonReading({ ...args, mode: "personal" });
}

export function computeGlobalSkyWeatherForHorizon(args = {}) {
  return computeMultiHorizonReading({ ...args, mode: "global" });
}

// =============================================================================
// 7. AUDIT TRAIL: "Why are you telling me this?"
// =============================================================================

function formatStationDirectionLabel(direction) {
  if (direction === "retrograde_active") return "Retrograde (Active)";
  if (direction === "retrograde") return "Stations Retrograde";
  if (direction === "direct") return "Stations Direct";
  return direction || "";
}

export function explainReadingItem(item) {
  if (!item || typeof item !== "object") {
    return {
      title: "Reading Item",
      domain: "unknown",
      whyText: "No reading item supplied.",
      geometrySummary: "",
      traditionSummary: "",
      primaryPassages: [],
      primaryPassageIds: [],
      citations: [],
      citationIds: [],
    };
  }

  const domain = item.domain || "astrology";
  const citations = dedupeCitationIds(
    Array.isArray(item.citations)
      ? item.citations
      : Array.isArray(item.provenance?.citations)
        ? item.provenance.citations
        : []
  );
  const citationRefs =
    Array.isArray(item.citationRefs) && item.citationRefs.length > 0
      ? item.citationRefs
      : safeResolveCitationObjects(citations);
  const primaryPassageIds = dedupeIds(
    Array.isArray(item.primaryPassageIds)
      ? item.primaryPassageIds
      : Array.isArray(item.provenance?.primaryPassageIds)
        ? item.provenance.primaryPassageIds
        : []
  );
  // Strict Law 3: zero astrology passages on pure astronomy items.
  const filteredPassageIds = domain === "astronomy"
    ? primaryPassageIds.filter((id) => id === "meteor_showers" || id === "lunar_perigee_apogee" || id === "eclipse_nodal_limit")
    : primaryPassageIds;
  const primaryPassages = safeResolvePrimaryPassages(filteredPassageIds);

  const geomParts = [];
  if (item.kind === "meteor_shower") {
    const peakLon = toFiniteNumberOrNull(item.peakSolarLonDeg);
    if (peakLon !== null) geomParts.push(`Peak solar longitude ${peakLon.toFixed(1)}\u00b0`);
    const zhr = toFiniteNumberOrNull(item.zhr);
    if (zhr !== null) geomParts.push(`ZHR ~${zhr}/hr`);
    const moonPct = toFiniteNumberOrNull(item.moonIllumPct);
    if (moonPct !== null) geomParts.push(`Moon ${Math.round(moonPct)}% illuminated`);
    if (item.radiantConstellationName || item.radiantConstellationIau) {
      geomParts.push(`Radiant in ${item.radiantConstellationName || item.radiantConstellationIau}`);
    }
    if (geomParts.length === 0) geomParts.push("Annual atmospheric debris stream (solar-longitude window)");
  } else if (item.kind === "seasonal_marker") {
    const solLon = toFiniteNumberOrNull(item.solarLonDeg);
    if (solLon !== null) {
      geomParts.push(`Sun crosses ${solLon}\u00b0 tropical ecliptic longitude`);
    }
    if (item.tropicalIngressSign) {
      geomParts.push(`Marks ${item.tropicalIngressSign} cardinal anchor`);
    }
    if (geomParts.length === 0) geomParts.push("Equinox/solstice solar longitude crossing");
  } else if (item.kind === "visible_planet") {
    const alt = toFiniteNumberOrNull(item.altDeg);
    const az = toFiniteNumberOrNull(item.azDeg);
    const mag = toFiniteNumberOrNull(item.mag);
    if (alt !== null) {
      geomParts.push(`Alt ${alt >= 0 ? "+" : ""}${alt.toFixed(1)}\u00b0`);
    }
    if (az !== null) {
      geomParts.push(`Az ${az.toFixed(0)}\u00b0${item.compassDir ? ` (${item.compassDir})` : ""}`);
    }
    if (mag !== null) geomParts.push(`mag ${mag.toFixed(1)}`);
    if (item.observingStatus) geomParts.push(item.observingStatus);
    if (geomParts.length === 0) geomParts.push("Topocentric observer sky position");
  } else if (item.kind === "lunation") {
    const angle = toFiniteNumberOrNull(item.angleDeg);
    const elong = toFiniteNumberOrNull(item.elongTargetDeg ?? item.elongDeg);
    const peakOrb = toFiniteNumberOrNull(item.peakOrbDeg ?? item.exactOrbDeg ?? item.orbDeg);
    geomParts.push(
      `${angle !== null ? `${angle}\u00b0 ` : ""}${item.aspectName || item.phaseName || "Lunar Quarter"}${elong !== null && elong !== angle ? ` (elong ${elong}\u00b0)` : ""}${peakOrb !== null ? ` \u00b7 peak orb ${peakOrb.toFixed(2)}\u00b0` : ""}`
    );
    if (item.sign) {
      geomParts.push(`${item.sign}${item.degFormatted ? ` ${item.degFormatted}` : ""}`);
    }
    if (item.eclipse?.isEclipse) {
      const nDelta = toFiniteNumberOrNull(item.eclipse.nodeDeltaDeg);
      geomParts.push(`${item.eclipse.label}${nDelta !== null ? ` (Sun ${nDelta.toFixed(1)}\u00b0 from lunar node)` : ""}`);
    }
    if (item.lunarDistance?.label) {
      const dk = toFiniteNumberOrNull(item.lunarDistance.distKm);
      geomParts.push(`${item.lunarDistance.label}${dk !== null ? ` (${dk.toLocaleString("en-US")} km)` : ""}`);
    }
  } else if (item.aspectName) {
    const angle = toFiniteNumberOrNull(item.angleDeg);
    const peakOrb = toFiniteNumberOrNull(item.peakOrbDeg);
    const curOrb = toFiniteNumberOrNull(item.currentOrbDeg ?? item.orbDeg);
    const aspectTitle = `${angle !== null ? `${angle}\u00b0 ` : ""}${item.aspectName}`;
    if (item.isExactPeakInWindow && peakOrb !== null) {
      if (curOrb !== null && Math.abs(curOrb - peakOrb) > 0.15) {
        geomParts.push(`${aspectTitle} (peak orb ${peakOrb.toFixed(2)}\u00b0; currently ${curOrb.toFixed(1)}\u00b0 away)`);
      } else {
        geomParts.push(`${aspectTitle} (peak orb ${peakOrb.toFixed(2)}\u00b0)`);
      }
    } else if (curOrb !== null) {
      geomParts.push(`${aspectTitle} (${curOrb.toFixed(2)}\u00b0 orb)`);
    } else {
      geomParts.push(aspectTitle);
    }
    if (item.motionState) geomParts.push(item.motionState);
    if (item.cyclePhase) geomParts.push(`${item.cyclePhase} phase`);
  } else if (item.kind === "sign_ingress") {
    const arrow = `${item.fromSign || ""} \u2192 ${item.toSign || item.sign || ""}`.trim();
    if (arrow && arrow !== "\u2192") geomParts.push(arrow);
    if (item.isRetrogradeIngress) geomParts.push("retrograde boundary crossing");
    if (geomParts.length === 0) geomParts.push("Tropical 30\u00b0 sign boundary crossing");
  } else if (item.kind === "station") {
    const dirLabel = formatStationDirectionLabel(item.direction);
    const head = `${item.planet || item.transitPlanet || ""} ${dirLabel}`.trim();
    if (head) geomParts.push(head);
    if (item.sign) geomParts.push(`${item.sign} ${item.degFormatted || ""}`.trim());
    const vel = toFiniteNumberOrNull(item.dLonDegPerDay);
    if (vel !== null) geomParts.push(`${vel.toFixed(3)}\u00b0/day`);
  }

  const interp = item.interpretation || {};
  const signMeta = item.sign ? CONSENSUS_SIGNS?.[item.sign] : null;
  const traditionParts = [];
  if (domain === "astronomy") {
    traditionParts.push("Pure positional astronomy & observing conditions \u2014 zero zodiac aspects applied.");
    if (interp.astronomyNote) traditionParts.push(interp.astronomyNote);
    if (interp.observingNote) traditionParts.push(interp.observingNote);
  } else {
    if (item.house !== null && item.house !== undefined && CONSENSUS_HOUSES?.[item.house]) {
      traditionParts.push(`Whole-Sign House ${item.house}: ${CONSENSUS_HOUSES[item.house].theme}.`);
    } else if (domain === "astrology" && item.timeUnknown === true) {
      traditionParts.push("No birth time provided \u2014 houses, angles, and sect are omitted.");
    }
    if (signMeta?.style) {
      traditionParts.push(`${item.sign} seasonal style: ${signMeta.style}.`);
    }
    if (interp.traditionalPrinciple) {
      traditionParts.push(interp.traditionalPrinciple);
    } else if (interp.traditionNote) {
      traditionParts.push(interp.traditionNote);
    }
    if (interp.astronomyNote) {
      traditionParts.push(interp.astronomyNote);
    }
    if (interp.practicalFocus || interp.focusNote) {
      traditionParts.push(interp.practicalFocus || interp.focusNote);
    }
    const cc = item.classicalCondition || null;
    const classicalDig = item.classicalDignity || cc?.dignity || null;
    const modernDig = item.modernRulership || (item.dignity?.system === "modern_psychological" ? item.dignity : null);
    if (classicalDig && toFiniteNumberOrNull(classicalDig.score) !== null) {
      const status = classicalDig.primaryStatus || (classicalDig.isPeregrine ? "Peregrine" : "");
      traditionParts.push(
        `Classical dignity${status ? ` (${status})` : ""}: score ${classicalDig.score >= 0 ? "+" : ""}${classicalDig.score}.`
      );
    } else if (modernDig?.label) {
      traditionParts.push(`Modern rulership fluency: ${modernDig.label}.`);
    }
    if (item.sectRelation === "in_sect") {
      traditionParts.push("Hellenistic sect: in-sect planet (supports smoother expression).");
    } else if (item.sectRelation === "out_of_sect") {
      traditionParts.push("Hellenistic sect: out-of-sect planet (tends toward sharper contrast).");
    }
    if (item.isYearLordActivated) {
      traditionParts.push("Annual profection: activates the current Year Lord (heightened focus for this solar year).");
    }
    if (cc?.solarCondition?.isNotable && cc.solarCondition.note) {
      traditionParts.push(`${cc.solarCondition.label || "Solar condition"}: ${cc.solarCondition.note}`);
    }
    if (cc?.mutualReception?.active && cc.mutualReception.note) {
      traditionParts.push(`${cc.mutualReception.label || "Mutual reception"}: ${cc.mutualReception.note}`);
    }
    if (cc?.planetaryJoy?.inJoy && cc.planetaryJoy.note) {
      traditionParts.push(`Planetary joy: ${cc.planetaryJoy.note}`);
    }
    if (item.eclipse?.isEclipse) {
      traditionParts.push(`${item.eclipse.label} falls within Meeus Ch. 54 nodal limits.`);
    }
    if (item.lunarDistance?.label) {
      traditionParts.push(`Lunar distance: ${item.lunarDistance.label}.`);
    }
  }

  const whyText = item.why || [
    item.provenance?.method ? `Calculated using ${describeProvenanceMethod(item.provenance.method)}.` : "Calculated from analytical ephemeris.",
    geomParts.length > 0 ? `${geomParts.join(" \u00b7 ")}.` : null,
  ].filter(Boolean).join(" ");

  return {
    title: item.title || item.headline || "Reading Item",
    domain,
    whyText,
    geometrySummary: geomParts.join(" \u00b7 "),
    traditionSummary: traditionParts.join(" "),
    primaryPassages,
    primaryPassageIds: filteredPassageIds,
    citations: citationRefs,
    citationIds: citations,
  };
}
