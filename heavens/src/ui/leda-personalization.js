/**
 * Map of the Heavens — Personalized & Premium Leda Walkthrough Compiler (V2)
 * ==========================================================================
 * Pure ES module (zero DOM dependencies, works identically in browser & Node).
 *
 * Compiles ANY user's live astronomically calculated Birth Chart, Daily Transits,
 * and 30-Day Outlook into the EXACT declarative `GUIDED_LESSONS` step/beat schema
 * consumed by the V1 Guided Instrument Engine:
 *   - `guided-camera.js`            (Internal Aperture Lens zoom + S-curve LST slew)
 *   - `guided-instrument-collar.js` (7 exterior copperplate telemetry modes + in-circle orreries)
 *   - `guided-tour-board.js`        (Field Notebook dock, copperplate legends & mini-diagrams)
 *   - `app.js`                      (Transport controls, beat sync & `beat.realDate` star-map jumps)
 *
 * Privacy Guarantee (Zero-DB-PII):
 *   - All birth chart calculations run 100% on-device.
 *   - `computeAnonymousChartSignature(birthProfile)` derives a non-reversible FNV-1a
 *     bucket signature for ephemeral TTS caching so raw birthdates and locations
 *     NEVER need to be transmitted or stored in any database.
 */

import {
  SHOWCASE_PERSONAS,
  ZODIAC_SIGNS,
  computeBirthChart,
  eclipticLonToZodiac,
  scanOutlookAlerts,
} from "../ephemeris/astrology.js";
import {
  CONSENSUS_ASPECTS,
  CONSENSUS_BODIES,
  CONSENSUS_ELEMENTS,
  CONSENSUS_HOUSES,
  CONSENSUS_RETROGRADE,
  CONSENSUS_SIGNS,
} from "../data/astro-consensus-matrix.js";
import { isNativeIOS, resolveHeavensApiUrl } from "./entitlements.js";
import {
  computeBodyEclipticLonDeg,
  computeDeltaTSec,
  computePluto,
  computeSolarSystem,
  computeTimeState,
  dateToJdUtc,
} from "../ephemeris/ephemeris.js";
import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  mod360 as strictMod360,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { computeVerifiedTruthSnapshot } from "../ephemeris/truth-engine.js";
import {
  computePersonalReadingForHorizon,
  scanLunationEvents,
} from "../ephemeris/readings-engine.js";
import { resolveTimezoneForDate } from "./world-location-picker.js";
import {
  buildSceneDirectiveBeat,
  verifyLessonDirectives,
} from "./scene-directive.js";

export const LEDA_SESSION_MODES = Object.freeze({
  COURSE_V1: "course_v1",
  DAILY_LEDA: "daily_leda",
  MONTHLY_LEDA: "monthly_leda",
  NATAL_INTRO: "natal_intro",
});

export const SUPPORTED_COLLAR_MODES = Object.freeze([
  "dual_layer",
  "degree_tracker",
  "houses_dial",
  "aspect_vernier",
  "pace_compare",
  "precession_dial",
  "element_triad",
]);

export const SUPPORTED_PORTAL_KINDS = Object.freeze([
  "off",
  "planetary_pace",
  "aspect_hinge",
  "retrograde",
]);

export const SUPPORTED_DIAGRAM_KINDS = Object.freeze([
  "aspect_protractor",
  "retrograde_orbit",
  "precession_wobble",
  "natal_card",
  "active_transit",
  "houses_wheel",
  "elements_triad",
  "rhythm_compare",
  "sign_slice",
  "planet_key",
]);

export const LEDA_AUDIO_DEFAULTS = Object.freeze({
  endpoint: "/api/heavens-leda-narration",
  voiceId: "leda-v1",
  wpm: 155,
  fallbackMode: "captioned_instrument",
});

const VALID_PLANET_NAMES = new Set([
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
]);

const VALID_SIGN_NAMES = new Set(ZODIAC_SIGNS.map((s) => s.name));

const VALID_STATIC_FOCUS_TOKENS = new Set([
  "center",
  "natal_core",
  "live_planets",
  "transit_beam",
  "moon",
  "outer_pair",
  "horizon:east",
  "aspect_hinge",
  "aspect_pair",
  "precession_wedge",
]);

// Window-duration metadata complementing canonical CONSENSUS_BODIES (zero duplicated definitions)
const PLANET_WINDOW_META = Object.freeze({
  Sun: Object.freeze({ windowLabel: "2 to 4 days", shortWindow: "2–4 days", fast: false }),
  Moon: Object.freeze({ windowLabel: "6 to 24 hours", shortWindow: "6–24 hr", fast: true }),
  Mercury: Object.freeze({ windowLabel: "2 to 5 days", shortWindow: "2–5 days", fast: true }),
  Venus: Object.freeze({ windowLabel: "3 to 7 days", shortWindow: "3–7 days", fast: true }),
  Mars: Object.freeze({ windowLabel: "1 to 2 weeks", shortWindow: "1–2 wks", fast: false }),
  Jupiter: Object.freeze({ windowLabel: "2 to 6 weeks", shortWindow: "2–6 wks", fast: false }),
  Saturn: Object.freeze({ windowLabel: "1 to 3 months", shortWindow: "1–3 mos", fast: false }),
  Uranus: Object.freeze({ windowLabel: "several months", shortWindow: "months", fast: false }),
  Neptune: Object.freeze({ windowLabel: "several months", shortWindow: "months", fast: false }),
  Pluto: Object.freeze({ windowLabel: "many months", shortWindow: "months", fast: false }),
  Ascendant: Object.freeze({ windowLabel: "today’s active window", shortWindow: "active", fast: false }),
  Midheaven: Object.freeze({ windowLabel: "today’s active window", shortWindow: "active", fast: false }),
  Descendant: Object.freeze({ windowLabel: "today’s active window", shortWindow: "active", fast: false }),
  IC: Object.freeze({ windowLabel: "today’s active window", shortWindow: "active", fast: false }),
  "North Node": Object.freeze({ windowLabel: "several weeks", shortWindow: "weeks", fast: false }),
  "South Node": Object.freeze({ windowLabel: "several weeks", shortWindow: "weeks", fast: false }),
});

const RETROGRADE_ASPECT_META = Object.freeze({
  name: "Retrograde",
  angleDeg: 0,
  divisor: 1,
  symbol: "\u211E",
  storyStage: "conjunction",
  accent: "cinnabar",
  shortVibe: "Pit-Stop & Polish",
  plainMeaning: `enters a passing-lane pit stop in your sky — ${CONSENSUS_RETROGRADE.outerPlanets.spokenMeaning}`,
  actionCue: CONSENSUS_RETROGRADE.innerPlanets.actionCue,
});

const MONTH_ABBR = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

const MONTH_FULL = Object.freeze([
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]);

// ---------------------------------------------------------------------------
// Pure Utilities
// ---------------------------------------------------------------------------

function mod360(deg) {
  return strictMod360(deg);
}

function shortestArcDeg(a, b) {
  return computeEclipticDeltaDeg(a, b);
}

function deltaTDaysAt(jdUtc) {
  const sec = toFiniteNumberOrNull(computeDeltaTSec(jdUtc));
  return (sec !== null ? sec : 69.2) / 86400.0;
}

function formatLocalCalendarDateStr(dateObj = new Date()) {
  const d = dateObj instanceof Date && Number.isFinite(dateObj.getTime()) ? dateObj : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function resolveDateStrForObserver(dateObj, observerLocation = null, skyState = null) {
  const d = dateObj instanceof Date && Number.isFinite(dateObj.getTime()) ? dateObj : new Date();
  const ianaTz = observerLocation?.ianaTz || skyState?.ianaTz || null;
  if (ianaTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
    try {
      const formatted = new Intl.DateTimeFormat("en-CA", {
        timeZone: ianaTz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
    } catch { /* fall through */ }
  }
  const tzOffStr = observerLocation?.tzOffsetStr || skyState?.tzOffsetStr || null;
  if (typeof tzOffStr === "string") {
    const m = tzOffStr.trim().match(/^([+-])(\d{2}):(\d{2})$/);
    if (m) {
      const offMin = (m[1] === "-" ? -1 : 1) * (parseInt(m[2], 10) * 60 + parseInt(m[3], 10));
      const shifted = new Date(d.getTime() + offMin * 60000);
      if (Number.isFinite(shifted.getTime())) return shifted.toISOString().slice(0, 10);
    }
  }
  return formatLocalCalendarDateStr(d);
}

function normalizeIsoDateStr(dateInput, { observerLocation = null, skyState = null } = {}) {
  if (typeof dateInput === "string") {
    const m = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const parsed = Date.parse(dateInput);
    if (Number.isFinite(parsed)) {
      return resolveDateStrForObserver(new Date(parsed), observerLocation, skyState);
    }
  }
  if (dateInput instanceof Date && Number.isFinite(dateInput.getTime())) {
    return resolveDateStrForObserver(dateInput, observerLocation, skyState);
  }
  const skyDateStr = typeof skyState?.dateStr === "string" ? skyState.dateStr.trim() : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(skyDateStr)) return skyDateStr;
  const skyLocal = typeof skyState?.timeState?.datetimeLocal === "string" ? skyState.timeState.datetimeLocal.trim() : "";
  const lm = skyLocal.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (lm) return `${lm[1]}-${lm[2]}-${lm[3]}`;
  const skyJdUtc = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
  if (skyJdUtc !== null) {
    const ms = Math.round((skyJdUtc - 2440587.5) * 86400000.0);
    if (Number.isFinite(ms)) {
      return resolveDateStrForObserver(new Date(ms), observerLocation, skyState);
    }
  }
  return resolveDateStrForObserver(new Date(), observerLocation, skyState);
}

function ensureTenPlanetList(planets, timeState = null, latDeg = 0) {
  const seen = new Set();
  const deduped = [];
  for (const p of Array.isArray(planets) ? planets : []) {
    if (!p || typeof p.name !== "string" || seen.has(p.name)) continue;
    seen.add(p.name);
    deduped.push(p);
  }
  if (!seen.has("Pluto") && timeState) {
    try {
      const pluto = computePluto(timeState, toFiniteNumberOrNull(latDeg) ?? 0);
      if (pluto && pluto.name === "Pluto") {
        seen.add("Pluto");
        deduped.push(pluto);
      }
    } catch { /* ignore if timeState incomplete */ }
  }
  return deduped;
}

function resolveObservationContext({
  nowDateStr = null,
  nowTimeStr = null,
  observerLocation = null,
  skyState = null,
  birthProfile,
  defaultLocalTime = "12:00:00",
}) {
  const dateBucket = normalizeIsoDateStr(nowDateStr, { observerLocation, skyState });
  const obsLat = toFiniteNumberOrNull(observerLocation?.latDeg)
    ?? toFiniteNumberOrNull(skyState?.latDeg)
    ?? birthProfile.latDeg;
  const obsLon = toFiniteNumberOrNull(observerLocation?.lonDeg)
    ?? toFiniteNumberOrNull(skyState?.lonDeg)
    ?? birthProfile.lonDeg;
  const obsIanaTz = observerLocation?.ianaTz || skyState?.ianaTz || birthProfile.ianaTz || null;
  const cleanTimeStr = typeof nowTimeStr === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(nowTimeStr.trim())
    ? (nowTimeStr.trim().length === 5 ? `${nowTimeStr.trim()}:00` : nowTimeStr.trim())
    : (typeof skyState?.timeStr === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(skyState.timeStr.trim())
        ? skyState.timeStr.trim()
        : null);
  const obsTimeForTz = typeof nowDateStr === "string" && nowDateStr.includes("T")
    ? nowDateStr.trim().slice(11, 19)
    : (cleanTimeStr || defaultLocalTime);
  const resolvedObsTz = resolveTimezoneForDate(obsIanaTz, dateBucket, obsLon, obsTimeForTz);
  const obsTzOffsetStr = resolvedObsTz?.tzOffsetStr || observerLocation?.tzOffsetStr || skyState?.tzOffsetStr || birthProfile.tzOffsetStr;
  const skyJdUtc = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
  let obsInput;
  if (typeof nowDateStr === "string" && nowDateStr.includes("T")) {
    obsInput = nowDateStr.trim();
  } else if (!nowDateStr && skyJdUtc !== null) {
    obsInput = skyState?.timeState?.datetimeUtc || jdUtcToIsoTimestamp(skyJdUtc);
  } else if (cleanTimeStr && obsTzOffsetStr) {
    obsInput = `${dateBucket}T${cleanTimeStr}${obsTzOffsetStr}`;
  } else {
    obsInput = dateBucket;
  }
  return {
    dateBucket,
    obsInput,
    obsLat,
    obsLon,
    obsIanaTz,
    obsTzOffsetStr,
    skyPlanets: skyState?.planets ? ensureTenPlanetList(skyState.planets, skyState.timeState, obsLat) : null,
  };
}

function jdUtcToIsoDateStr(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return normalizeIsoDateStr();
  const ms = Math.round((jd - 2440587.5) * 86400000.0);
  if (!Number.isFinite(ms)) return normalizeIsoDateStr();
  return new Date(ms).toISOString().slice(0, 10);
}

function jdUtcToIsoTimestamp(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return `${normalizeIsoDateStr()}T18:00:00Z`;
  const ms = Math.round((jd - 2440587.5) * 86400000.0);
  if (!Number.isFinite(ms)) return `${normalizeIsoDateStr()}T18:00:00Z`;
  const d = new Date(ms);
  return `${d.toISOString().slice(0, 19)}Z`;
}

function formatDateUpper(isoDateStr) {
  const [y, m, d] = normalizeIsoDateStr(isoDateStr).split("-").map(Number);
  return `${MONTH_ABBR[(m - 1) % 12]} ${d}, ${y}`;
}

function formatDateSpoken(isoDateStr) {
  const [y, m, d] = normalizeIsoDateStr(isoDateStr).split("-").map(Number);
  return `${MONTH_FULL[(m - 1) % 12]} ${d}, ${y}`;
}

function formatWholeDeg(signObjOrDeg) {
  if (signObjOrDeg && typeof signObjOrDeg === "object") {
    const raw = toFiniteNumberOrNull(signObjOrDeg.degInSign);
    if (raw !== null) return `${Math.floor(raw)}\u00b0`;
    if (typeof signObjOrDeg.degFormatted === "string") {
      const m = signObjOrDeg.degFormatted.match(/^(\d+)\u00b0/);
      if (m) return `${m[1]}\u00b0`;
    }
  }
  const n = strictMod360(signObjOrDeg);
  return n !== null ? `${Math.floor(n % 30)}\u00b0` : "—";
}

function getHouseTheme(houseNum) {
  const h = toFiniteNumberOrNull(houseNum);
  if (h === null) return "personal focus";
  return CONSENSUS_HOUSES[Math.round(h)]?.theme || "personal focus";
}

function getPlanetRole(bodyName) {
  const cb = CONSENSUS_BODIES[bodyName] || null;
  const wm = PLANET_WINDOW_META[bodyName] || null;
  if (cb) {
    return {
      drive: cb.shortRole || String(bodyName || "PLANET").toUpperCase(),
      domain: cb.domainSpoken || cb.drive.toLowerCase(),
      pace: cb.paceSpoken || cb.cycle,
      windowLabel: wm?.windowLabel || "several days",
      shortWindow: wm?.shortWindow || "days",
      fast: Boolean(wm?.fast),
    };
  }
  return {
    drive: String(bodyName || "PLANET").toUpperCase(),
    domain: "active personal focus",
    pace: "live planetary cycle",
    windowLabel: "several days",
    shortWindow: "days",
    fast: false,
  };
}

function getSignStyle(signName) {
  const cs = CONSENSUS_SIGNS[signName] || null;
  if (cs) {
    return {
      style: cs.styleTag,
      phrase: cs.spokenPhrase,
      contrastSign: cs.contrastSign,
    };
  }
  return { style: "ZODIAC", phrase: "distinctive and clear", contrastSign: "Aries" };
}

function getAspectMeta(aspectName) {
  if (aspectName === "Retrograde") return RETROGRADE_ASPECT_META;
  const ca = CONSENSUS_ASPECTS[aspectName] || CONSENSUS_ASPECTS.Conjunction;
  return {
    name: aspectName && CONSENSUS_ASPECTS[aspectName] ? aspectName : "Conjunction",
    angleDeg: ca.angle,
    divisor: ca.divisor,
    symbol: ca.symbol,
    storyStage: ca.storyStage,
    accent: ca.accent,
    shortVibe: ca.shortVibe,
    plainMeaning: ca.meaningSpoken,
    actionCue: ca.actionCue,
  };
}

function sanitizeDisplayName(displayName) {
  const trimmed = String(displayName ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return trimmed.slice(0, 32);
}

function makeOwnerTokens(displayName) {
  const clean = sanitizeDisplayName(displayName);
  if (!clean) {
    return {
      hasName: false,
      name: "",
      greeting: "Welcome back to your sky",
      possessive: "your",
      possessiveTitle: "YOUR",
      chartLabel: "YOUR BIRTH SKY",
      ownerHeader: "YOUR CHART",
    };
  }
  const endsS = /s$/i.test(clean);
  const poss = endsS ? `${clean}\u2019` : `${clean}\u2019s`;
  return {
    hasName: true,
    name: clean,
    greeting: `Hey ${clean}, welcome back to your sky`,
    possessive: poss,
    possessiveTitle: poss.toUpperCase(),
    chartLabel: `${poss.toUpperCase()} BIRTH SKY`,
    ownerHeader: `${poss.toUpperCase()} CHART`,
  };
}

/**
 * Estimate studio narration length in seconds at ~155 WPM (matching Leda's calm pacing).
 */
export function estimateNarrationSec(script, wpm = LEDA_AUDIO_DEFAULTS.wpm) {
  const words = String(script || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const safeWpm = Number(wpm) > 60 ? Number(wpm) : LEDA_AUDIO_DEFAULTS.wpm;
  const rawSec = (words / safeWpm) * 60;
  return Math.max(8, Math.round(rawSec * 10) / 10);
}

function buildTimedBeats(beatSpecs, totalSec, narrationScript = "") {
  const count = beatSpecs.length;
  if (count === 0) return [];
  const rawWeights = beatSpecs.map((b) => Math.max(0.1, Number(b._weight) || 1));
  const totalWeight = rawWeights.reduce((a, b) => a + b, 0);
  const scriptLower = String(narrationScript || "").toLowerCase();
  const leadFrac = Math.min(0.03, 0.30 / Math.max(8, Number(totalSec) || 24));

  let acc = 0;
  let prevFrac = 0;
  let searchFrom = 0;
  return beatSpecs.map((raw, idx) => {
    const { _weight, ...clean } = raw;
    let atFrac = 0.0;
    if (idx > 0) {
      let matchedPos = -1;
      const anchor = String(clean.anchorPhrase || "").trim().toLowerCase();
      if (scriptLower && anchor) {
        matchedPos = scriptLower.indexOf(anchor, searchFrom);
        if (matchedPos < 0) matchedPos = scriptLower.indexOf(anchor);
      }
      if (matchedPos > 0 && scriptLower.length > 0) {
        searchFrom = matchedPos + anchor.length;
        atFrac = Math.max(prevFrac + 0.035, (matchedPos / scriptLower.length) - leadFrac);
      } else {
        atFrac = Math.max(prevFrac + 0.035, acc / totalWeight);
      }
      // Guarantee strict monotonic progression within [0.05, 0.94] leaving room for trailing beats
      const remaining = count - 1 - idx;
      const upperBound = Math.max(prevFrac + 0.035, 0.94 - remaining * 0.035);
      atFrac = Math.min(upperBound, Math.max(Math.max(0.05, prevFrac + 0.035), Number(atFrac.toFixed(3))));
      atFrac = Number(atFrac.toFixed(3));
      prevFrac = atFrac;
    }
    acc += rawWeights[idx];
    const estSec = Number((atFrac * totalSec).toFixed(2));
    return {
      ...clean,
      atFrac,
      estSec,
    };
  });
}

function makeAudioSource({ signature, dateBucket, mode, clipId }) {
  return {
    kind: "on_demand_tts",
    endpoint: LEDA_AUDIO_DEFAULTS.endpoint,
    voiceId: LEDA_AUDIO_DEFAULTS.voiceId,
    cacheKey: `${signature}:${dateBucket}:${mode}:${clipId}`,
    fallbackMode: LEDA_AUDIO_DEFAULTS.fallbackMode,
  };
}

function resolveBirthProfile(birthProfile, natalChart) {
  const src = birthProfile || natalChart?.profile || {};
  const timeUnknown = Boolean(src.timeUnknown || !src.timeStr);
  return {
    dateStr: normalizeIsoDateStr(src.dateStr || "2000-01-01"),
    timeStr: timeUnknown ? "12:00:00" : String(src.timeStr),
    tzOffsetStr: String(src.tzOffsetStr || "+00:00"),
    latDeg: toFiniteNumberOrNull(src.latDeg),
    lonDeg: toFiniteNumberOrNull(src.lonDeg),
    ianaTz: src.ianaTz || null,
    timeUnknown,
  };
}

function ensureNatalChart(birthProfile, natalChart, catalogs = null) {
  if (natalChart && natalChart.sunSign && natalChart.moonSign) {
    return natalChart;
  }
  const prof = resolveBirthProfile(birthProfile, null);
  return computeBirthChart(prof, catalogs);
}

// ---------------------------------------------------------------------------
// 1. Anonymous Zero-PII Chart Signature (Pure JS Dual-Lane FNV-1a Hash)
// ---------------------------------------------------------------------------

function fnv1a32(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Final avalanche mix (Murmur3 fmix32)
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Compute a deterministic, non-reversible anonymous chart signature for ephemeral
 * TTS audio caching. Quantizes astronomical coordinates into coarse buckets and
 * NEVER encodes raw names, cities, or reversible birthdates in its output.
 */
export function computeAnonymousChartSignature(birthProfile = {}) {
  const prof = resolveBirthProfile(birthProfile, null);
  // Quantize to 0.25 deg grid (~28km) and 5-minute time buckets; never coerce null coords to Null Island (0, 0)
  const hasCoords = prof.latDeg !== null && prof.lonDeg !== null;
  const latStr = hasCoords ? (Math.round(prof.latDeg * 4) / 4).toFixed(2) : "loc_unknown";
  const lonStr = hasCoords ? (Math.round(prof.lonDeg * 4) / 4).toFixed(2) : "loc_unknown";
  let timeBucket = "noon_unknown";
  if (!prof.timeUnknown && prof.timeStr) {
    const parts = String(prof.timeStr).split(":").map((x) => toFiniteNumberOrNull(x) ?? 0);
    const totalMin = Math.floor((parts[0] * 60 + parts[1]) / 5) * 5;
    timeBucket = `m${totalMin}`;
  }
  const canonical = [
    "heavens-leda-v2",
    prof.dateStr,
    timeBucket,
    prof.tzOffsetStr,
    latStr,
    lonStr,
    prof.timeUnknown ? "u1" : "u0",
  ].join("|");

  const laneA = fnv1a32(canonical, 0x811c9dc5);
  const laneB = fnv1a32(`${canonical}#saltB`, 0x9e3779b1);
  return `leda_${laneA}${laneB}`;
}

// ---------------------------------------------------------------------------
// 2. Internal Ephemeris Helpers for Daily Fallback & Monthly 30-Day Scanning
// ---------------------------------------------------------------------------

function computeMoonEclipticLonDeg(jdUtc) {
  const ts = computeTimeState({ jdUtc, lonDeg: 0 });
  const bodies = computeSolarSystem(ts, 0);
  const moon = bodies.find((b) => b.name === "Moon");
  return toFiniteNumberOrNull(moon?.eclLonDeg);
}

const ALL_TEN_PLANETS = Object.freeze([
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);

function buildLessonChartFacts({
  natalChart,
  timeUnknown,
  displayName = "",
  steps = [],
  truthSnapshot = null,
  skyState = null,
  dateStr = null,
  observationIso = null,
}) {
  const isNoon = Boolean(timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
  const placements = Array.isArray(natalChart?.placements) ? natalChart.placements : [];
  const elementTally = isNoon
    ? placements.reduce(
        (acc, p) => {
          if (p?.element && Object.hasOwn(acc, p.element)) acc[p.element] += 1;
          return acc;
        },
        { Fire: 0, Earth: 0, Air: 0, Water: 0 }
      )
    : { ...(natalChart?.elementTally || { Fire: 3, Earth: 3, Air: 3, Water: 3 }) };
  const MAJOR_ASPECT_LOWER = new Set(["conjunction", "sextile", "square", "trine", "opposition"]);
  const verifiedDates = [];
  for (const s of steps || []) {
    for (const b of s?.beats || []) {
      if (b?.realDate?.iso && b?.realDate?.liveBody) {
        const aspectName = typeof b.realDate.aspectName === "string" && b.realDate.aspectName.trim()
          ? b.realDate.aspectName.trim()
          : null;
        const aspectLower = aspectName ? aspectName.toLowerCase() : "";
        const isStationEvent = Boolean(
          b.realDate.isStationEvent === true ||
          !aspectName ||
          !MAJOR_ASPECT_LOWER.has(aspectLower)
        );
        const orbDeg = toFiniteNumberOrNull(b.realDate.orbDeg ?? b.sceneDirective?.aspectBeam?.orbDeg);
        const angleDeg = toFiniteNumberOrNull(b.realDate.aspectAngle ?? b.sceneDirective?.aspectBeam?.angleDeg);
        let transitSign = b.sceneDirective?.aspectBeam?.fromSign || b.collar?.signName || b.stage?.signName || null;
        let transitDeg = null;
        const beamFromLon = strictMod360(b.sceneDirective?.aspectBeam?.fromLonDeg ?? b.collar?.eclLonDeg);
        if (beamFromLon !== null) {
          const bz = eclipticLonToZodiac(beamFromLon);
          if (!transitSign && bz?.name) transitSign = bz.name;
          if (bz && Number.isFinite(bz.degInSign)) transitDeg = Math.floor(bz.degInSign);
        }
        if (!transitSign || transitDeg === null) {
          const isoMs = toFiniteNumberOrNull(Date.parse(String(b.realDate.iso)));
          if (isoMs !== null) {
            const jdU = isoMs / 86400000.0 + 2440587.5;
            const tLon = strictMod360(computeBodyEclipticLonDeg(b.realDate.liveBody, jdU + deltaTDaysAt(jdU)));
            if (tLon !== null) {
              const tz = eclipticLonToZodiac(tLon);
              if (!transitSign && tz?.name) transitSign = tz.name;
              if (transitDeg === null && tz && Number.isFinite(tz.degInSign)) transitDeg = Math.floor(tz.degInSign);
            }
          }
        }
        verifiedDates.push({
          isoDate: String(b.realDate.iso).slice(0, 10),
          transitPlanet: b.realDate.liveBody,
          transitSign,
          transitDeg,
          natalBodyName: isStationEvent ? null : (b.sceneDirective?.aspectBeam?.toNatalBody || null),
          aspectName,
          angleDeg,
          orbDeg: isStationEvent ? null : orbDeg,
          isExactPeak: Boolean(b.realDate.isExactPeak === true),
          isStationEvent,
        });
      }
    }
  }
  const natalBodies = {};
  const natalRetrogrades = [];
  const planetFields = {};
  for (const bodyName of ALL_TEN_PLANETS) {
    const p = placements.find((pl) => pl?.name === bodyName);
    const snap = truthSnapshot?.natalByName?.[bodyName];
    const signName = p?.sign || snap?.tropical?.signName || null;
    const degVal = toFiniteNumberOrNull(p?.degInSign ?? snap?.tropical?.degInSign);
    const houseVal = !isNoon ? toFiniteNumberOrNull(p?.house) : null;
    const isRx = Boolean(p?.isRetrograde);
    if (signName) {
      natalBodies[bodyName] = {
        sign: signName,
        deg: degVal !== null ? `${Math.floor(degVal)}\u00b0` : null,
        house: houseVal !== null ? Math.round(houseVal) : null,
        isRetrograde: isRx,
      };
      const lower = bodyName.toLowerCase();
      planetFields[`${lower}Sign`] = signName;
      planetFields[`${lower}Deg`] = degVal !== null ? `${Math.floor(degVal)}\u00b0` : null;
      if (isRx) natalRetrogrades.push(bodyName);
    }
  }
  const sunDegVal = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
  const moonDegVal = toFiniteNumberOrNull(natalChart?.moonSign?.degInSign);
  const risingDegVal = !isNoon ? toFiniteNumberOrNull(natalChart?.risingSign?.degInSign) : null;
  const mcObj = !isNoon ? (natalChart?.midheaven || natalChart?.mcSign || null) : null;
  const mcDegVal = !isNoon && mcObj ? toFiniteNumberOrNull(mcObj.degInSign) : null;
  const sunHouseVal = !isNoon ? toFiniteNumberOrNull(natalChart?.sunSign?.house ?? natalBodies.Sun?.house) : null;
  const moonHouseVal = !isNoon ? toFiniteNumberOrNull(natalChart?.moonSign?.house ?? natalBodies.Moon?.house) : null;

  const liveSky = {};
  const liveRetrogrades = [];
  const skyPlanets = skyState?.planets
    ? ensureTenPlanetList(skyState.planets, skyState.timeState, skyState.latDeg)
    : null;
  for (const bodyName of ALL_TEN_PLANETS) {
    const ls = truthSnapshot?.liveByName?.[bodyName];
    const sp = skyPlanets ? skyPlanets.find((b) => b?.name === bodyName) : null;
    const lon = strictMod360(ls?.tropical?.eclLonDeg ?? sp?.eclLonDeg);
    const z = lon !== null ? eclipticLonToZodiac(lon) : null;
    const signName = ls?.tropical?.signName || z?.name || null;
    const degVal = toFiniteNumberOrNull(ls?.tropical?.degInSign ?? z?.degInSign);
    const isRx = Boolean(ls?.isRetrograde ?? sp?.isRetrograde);
    if (signName) {
      liveSky[bodyName] = {
        sign: signName,
        deg: degVal !== null ? `${Math.floor(degVal)}\u00b0` : null,
        isRetrograde: isRx,
      };
      if (isRx) liveRetrogrades.push(bodyName);
    }
  }

  const explicitDateStr = typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())
    ? dateStr.trim()
    : null;
  const snapDateStr = typeof truthSnapshot?.observation?.dateStr === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(truthSnapshot.observation.dateStr.trim())
    ? truthSnapshot.observation.dateStr.trim()
    : null;
  const skyJdUtc = toFiniteNumberOrNull(truthSnapshot?.observation?.jdUtc ?? skyState?.timeState?.jdUtc);
  const skyIsoFromJd = skyJdUtc !== null
    ? `${new Date(Math.round((skyJdUtc - 2440587.5) * 86400000.0)).toISOString().slice(0, 19)}Z`
    : null;
  const resolvedObservationIso =
    (typeof observationIso === "string" && /^\d{4}-\d{2}-\d{2}T/.test(observationIso.trim()) ? observationIso.trim() : null) ||
    (typeof truthSnapshot?.observation?.isoUtc === "string" && /^\d{4}-\d{2}-\d{2}T/.test(truthSnapshot.observation.isoUtc.trim())
      ? truthSnapshot.observation.isoUtc.trim()
      : null) ||
    skyIsoFromJd ||
    (explicitDateStr ? `${explicitDateStr}T18:00:00Z` : null) ||
    (snapDateStr ? `${snapDateStr}T18:00:00Z` : null) ||
    `${new Date().toISOString().slice(0, 19)}Z`;
  const resolvedDateStr =
    explicitDateStr ||
    snapDateStr ||
    (/^\d{4}-\d{2}-\d{2}/.test(resolvedObservationIso) ? resolvedObservationIso.slice(0, 10) : new Date().toISOString().slice(0, 10));

  return {
    displayName: String(displayName || "").trim(),
    dateStr: resolvedDateStr,
    observationIso: resolvedObservationIso,
    ...planetFields,
    sunSign: natalChart?.sunSign?.name || "Aries",
    sunDeg: sunDegVal !== null ? `${Math.floor(sunDegVal)}\u00b0` : null,
    sunHouse: sunHouseVal !== null ? Math.round(sunHouseVal) : null,
    sunIauHost: natalChart?.sunSign?.iauHostName || null,
    moonSign: natalChart?.moonSign?.name || "Taurus",
    moonDeg: moonDegVal !== null ? `${Math.floor(moonDegVal)}\u00b0` : null,
    moonHouse: moonHouseVal !== null ? Math.round(moonHouseVal) : null,
    moonIauHost: natalChart?.moonSign?.iauHostName || null,
    risingSign: isNoon ? null : (natalChart?.risingSign?.name || null),
    risingDeg: risingDegVal !== null ? `${Math.floor(risingDegVal)}\u00b0` : null,
    mcSign: !isNoon && mcObj?.name ? mcObj.name : null,
    mcDeg: mcDegVal !== null ? `${Math.floor(mcDegVal)}\u00b0` : null,
    natalBodies,
    natalRetrogrades,
    liveSky,
    liveRetrogrades,
    timeUnknown: isNoon,
    elementTally,
    verifiedDates,
  };
}

function attachChartFactsToSteps(steps, chartFacts) {
  for (const st of Array.isArray(steps) ? steps : []) {
    if (st && typeof st === "object") {
      Object.defineProperty(st, "_chartFacts", {
        value: chartFacts,
        enumerable: false,
        configurable: true,
        writable: true,
      });
    }
  }
}

function resolveTopDailyHits({ dailyBrief, personalReading = null, natalChart, truthSnapshot, nowDateStr }) {
  const jdUtc = toFiniteNumberOrNull(truthSnapshot?.observation?.jdUtc) ?? dateToJdUtc(nowDateStr, "18:00:00", "+00:00");
  const jdTt = toFiniteNumberOrNull(truthSnapshot?.observation?.jdTt) ?? (jdUtc + deltaTDaysAt(jdUtc));
  const timeUnknown = Boolean(truthSnapshot?.timeUnknown || natalChart?.timeUnknown || natalChart?.profile?.timeUnknown);
  const hasExplicitBrief = Boolean(dailyBrief && Array.isArray(dailyBrief.highlights));
  const highlights = hasExplicitBrief ? dailyBrief.highlights : [];
  const activeTransits = Array.isArray(truthSnapshot?.activeTransits) ? truthSnapshot.activeTransits : [];

  const toHitFromReadingTransit = (tr) => {
    if (!tr || !VALID_PLANET_NAMES.has(tr.transitPlanet)) return null;
    const natalBody = tr.natalBodyName || tr.natalBody || "Sun";
    const liveEntry = truthSnapshot?.liveByName?.[tr.transitPlanet] || null;
    const natalEntry = truthSnapshot?.natalByName?.[natalBody] || null;
    const liveLonNow = liveEntry?.tropical?.eclLonDeg ?? null;
    const natalLon = toFiniteNumberOrNull(tr.natalLonDeg) ?? natalEntry?.tropical?.eclLonDeg ?? null;
    const peakLon = toFiniteNumberOrNull(tr.peakTransitLonDeg ?? tr.transitLonDeg) ?? liveLonNow;
    const aspectName = tr.aspectName || "Conjunction";
    const compassAsp = COMPASS_ASPECTS.find((a) => a.name.toLowerCase() === String(aspectName).toLowerCase());
    const deltaNow = liveLonNow !== null && natalLon !== null ? computeEclipticDeltaDeg(liveLonNow, natalLon) : null;
    const inOrbNow = Boolean(
      compassAsp &&
      deltaNow !== null &&
      Math.abs(deltaNow - compassAsp.angle) <= compassAsp.maxOrb + 0.05 &&
      natalEntry
    );
    const matchedTruth = activeTransits.find(
      (t) => t.liveBody === tr.transitPlanet && t.natalBody === natalBody && t.aspectName === aspectName
    );
    const useLiveEpoch = inOrbNow && liveLonNow !== null;
    const chosenTransitLon = useLiveEpoch ? liveLonNow : peakLon;
    const chosenOrb = useLiveEpoch
      ? (toFiniteNumberOrNull(tr.currentOrbDeg) ?? toFiniteNumberOrNull(tr.orbDeg) ?? matchedTruth?.orbDeg ?? null)
      : (toFiniteNumberOrNull(tr.peakOrbDeg) ?? toFiniteNumberOrNull(tr.orbDeg) ?? null);
    const peakIso = typeof tr.timestamp?.isoUtc === "string" && tr.timestamp.isoUtc.endsWith("Z")
      ? tr.timestamp.isoUtc
      : (typeof tr.isoUtc === "string" && tr.isoUtc.endsWith("Z") ? tr.isoUtc : null);
    return {
      kind: "aspect",
      transitPlanet: tr.transitPlanet,
      transitBodyName: tr.transitPlanet,
      transitLonDeg: chosenTransitLon,
      transitSign: (useLiveEpoch ? (tr.transitSign || liveEntry?.tropical?.signName) : (tr.peakSign || tr.transitSign)) || null,
      transitDegFormatted: (useLiveEpoch ? (tr.transitDegFormatted || liveEntry?.tropical?.degFormatted) : (tr.peakDegFormatted || tr.transitDegFormatted)) || null,
      natalBodyName: natalBody,
      natalLabel: tr.natalLabel || `Natal ${natalBody}`,
      natalLonDeg: natalLon,
      natalSign: tr.natalSign || natalEntry?.tropical?.signName || null,
      natalDegFormatted: tr.natalDegFormatted || natalEntry?.tropical?.degFormatted || null,
      natalHouse: timeUnknown ? null : toFiniteNumberOrNull(tr.natalHouse),
      aspectName,
      angleDeg: toFiniteNumberOrNull(tr.angleDeg) ?? compassAsp?.angle ?? 0,
      orbDeg: chosenOrb,
      directionality: tr.currentMotionState || tr.motionState || tr.directionality?.motionState || matchedTruth?.directionality?.motionState || "Applying",
      isRetrograde: Boolean(tr.isRetrograde),
      peakIso,
      fromTruthSnapshot: Boolean(matchedTruth && inOrbNow),
      fromReadingsEngine: true,
    };
  };

  const toHitFromSnapshotTransit = (tr) => {
    if (!tr) return null;
    const liveEntry = truthSnapshot?.liveByName?.[tr.liveBody] || null;
    const natalEntry = truthSnapshot?.natalByName?.[tr.natalBody] || null;
    return {
      kind: "aspect",
      transitPlanet: tr.liveBody,
      transitBodyName: tr.liveBody,
      transitLonDeg: liveEntry?.tropical?.eclLonDeg ?? null,
      transitSign: tr.liveSign,
      transitDegFormatted: tr.liveDegFormatted,
      natalBodyName: tr.natalBody,
      natalLabel: `Natal ${tr.natalBody}`,
      natalLonDeg: natalEntry?.tropical?.eclLonDeg ?? null,
      natalSign: tr.natalSign,
      natalDegFormatted: tr.natalDegFormatted,
      natalHouse: timeUnknown ? null : tr.natalHouse,
      aspectName: tr.aspectName,
      angleDeg: tr.angleDeg,
      orbDeg: tr.orbDeg,
      directionality: tr.directionality?.motionState || "Applying",
      isRetrograde: Boolean(tr.liveIsRetrograde),
      fromTruthSnapshot: true,
    };
  };

  // Unify Daily Leda with readings-engine.js (eliminating dual-truth contradiction with Daily Reading panel):
  //   1. When caller passes an explicit dailyBrief.highlights[] (e.g. legacy/synthetic brief), honor highlights[0].
  //   2. Otherwise prefer readings-engine.js headline personal transit (`personalReading.items` -> `transitPeaks`).
  //   3. Fall back to truthSnapshot.activeTransits, then honest quiet-sky fallback.
  const readingTransits = personalReading
    ? [
        ...(Array.isArray(personalReading.items) ? personalReading.items.filter((it) => it?.isTransit) : []),
        ...(Array.isArray(personalReading.sections?.transitPeaks) ? personalReading.sections.transitPeaks : []),
      ].filter((it) => it && VALID_PLANET_NAMES.has(it.transitPlanet))
    : [];

  let topHit = hasExplicitBrief
    ? (highlights[0] || toHitFromReadingTransit(readingTransits[0]) || toHitFromSnapshotTransit(activeTransits[0]) || null)
    : (toHitFromReadingTransit(readingTransits[0]) || toHitFromSnapshotTransit(activeTransits[0]) || null);

  const reconcileHitWithTruthSnapshot = (hit) => {
    if (!hit || typeof hit !== "object") return hit;
    const liveRec = truthSnapshot?.liveByName?.[hit.transitPlanet] || null;
    const natalRec = truthSnapshot?.natalByName?.[hit.natalBodyName] || null;
    if (!liveRec && !natalRec) return hit;
    return {
      ...hit,
      ...(liveRec?.tropical?.signName
        ? {
            transitSign: liveRec.tropical.signName,
            transitLonDeg: toFiniteNumberOrNull(liveRec.tropical.eclLonDeg) ?? hit.transitLonDeg,
            transitDegFormatted: liveRec.tropical.degFormatted || hit.transitDegFormatted,
          }
        : {}),
      ...(natalRec?.tropical?.signName
        ? {
            natalSign: natalRec.tropical.signName,
            natalLonDeg: toFiniteNumberOrNull(natalRec.tropical.eclLonDeg) ?? hit.natalLonDeg,
            natalDegFormatted: natalRec.tropical.degFormatted || hit.natalDegFormatted,
          }
        : {}),
    };
  };

  if (topHit && !topHit.fromTruthSnapshot && !topHit.fromReadingsEngine && topHit.kind !== "natal_retrograde") {
    const matched = activeTransits.find(
      (t) =>
        t.liveBody === topHit.transitPlanet &&
        t.natalBody === (topHit.natalBodyName || "Sun") &&
        t.aspectName === topHit.aspectName
    );
    if (matched) {
      topHit = {
        ...topHit,
        transitLonDeg: toFiniteNumberOrNull(topHit.transitLonDeg) ?? truthSnapshot?.liveByName?.[matched.liveBody]?.tropical?.eclLonDeg ?? null,
        natalLonDeg: toFiniteNumberOrNull(topHit.natalLonDeg) ?? truthSnapshot?.natalByName?.[matched.natalBody]?.tropical?.eclLonDeg ?? null,
        orbDeg: toFiniteNumberOrNull(topHit.orbDeg) ?? matched.orbDeg,
        directionality: matched.directionality?.motionState || "Applying",
        fromTruthSnapshot: true,
      };
    }
    topHit = reconcileHitWithTruthSnapshot(topHit);
  }

  // Honest quiet-sky fallback ONLY when neither dailyBrief, readings-engine, nor truthSnapshot has an active transit within COMPASS_ASPECTS orb
  if (!topHit) {
    const liveSun = truthSnapshot?.liveByName?.Sun || null;
    const sunLon = liveSun?.tropical?.eclLonDeg ?? computeBodyEclipticLonDeg("Sun", jdTt);
    const sunZod = eclipticLonToZodiac(sunLon);
    const rawSep = shortestArcDeg(sunLon, natalChart.sunSign.eclLonDeg);
    topHit = {
      kind: "quiet_sky",
      hasActiveAspect: false,
      transitPlanet: "Sun",
      transitBodyName: "Sun",
      transitLonDeg: sunLon,
      transitSign: sunZod.name,
      transitDegFormatted: sunZod.degFormatted,
      natalBodyName: "Sun",
      natalLabel: "Natal Sun",
      natalLonDeg: natalChart.sunSign.eclLonDeg,
      natalSign: natalChart.sunSign.name,
      natalDegFormatted: natalChart.sunSign.degFormatted,
      natalHouse: timeUnknown ? null : natalChart.sunSign.house,
      aspectName: null,
      angleDeg: null,
      orbDeg: null,
      separationDeg: rawSep !== null ? Number(rawSep.toFixed(1)) : null,
      directionality: "Open Sky",
      isRetrograde: false,
      isGentleWeather: true,
    };
  }

  // Secondary hit: prefer 2nd distinct highlight from dailyBrief, else 2nd distinct reading transit, else truthSnapshot
  let secondHighlight = highlights.find((h, idx) =>
    idx > 0 &&
    (h.transitPlanet !== topHit.transitPlanet || h.natalBodyName !== topHit.natalBodyName)
  ) || null;
  if (secondHighlight) {
    secondHighlight = reconcileHitWithTruthSnapshot(secondHighlight);
  }
  if (!secondHighlight && readingTransits.length > 0) {
    const secRd = readingTransits.find(
      (t) => t.transitPlanet !== topHit.transitPlanet || (t.natalBodyName || t.natalBody) !== topHit.natalBodyName
    );
    if (secRd) secondHighlight = toHitFromReadingTransit(secRd);
  }
  if (!secondHighlight) {
    const secTr = activeTransits.find(
      (t) => t.liveBody !== topHit.transitPlanet || t.natalBody !== topHit.natalBodyName
    );
    if (secTr) secondHighlight = toHitFromSnapshotTransit(secTr);
  }

  const liveMoonRec = truthSnapshot?.liveByName?.Moon || null;
  const moonLon = liveMoonRec?.tropical?.eclLonDeg ?? computeMoonEclipticLonDeg(jdUtc);
  const moonZod = eclipticLonToZodiac(moonLon);
  const risingIdx = !timeUnknown ? toFiniteNumberOrNull(natalChart.risingSign?.index) : null;
  const moonHouse = risingIdx !== null ? ((moonZod.index - risingIdx + 12) % 12) + 1 : null;

  return {
    jdUtc,
    jdTt,
    topHit,
    secondHighlight,
    liveMoon: {
      name: "Moon",
      eclLonDeg: moonLon,
      sign: moonZod.name,
      degFormatted: moonZod.degFormatted,
      house: moonHouse,
    },
  };
}

function findMonthlyPeakTransit(startJdUtc, rangeDays, natalChart, timeUnknown, opts = {}) {
  const birthProfile = opts.birthProfile || natalChart?.profile || null;
  const reading30d = computePersonalReadingForHorizon({
    birthProfile,
    natalChart,
    observationDate: jdUtcToIsoTimestamp(startJdUtc),
    latDeg: toFiniteNumberOrNull(opts.latDeg) ?? toFiniteNumberOrNull(birthProfile?.latDeg),
    lonDeg: toFiniteNumberOrNull(opts.lonDeg) ?? toFiniteNumberOrNull(birthProfile?.lonDeg),
    tzOffsetStr: opts.tzOffsetStr || birthProfile?.tzOffsetStr || "+00:00",
    ianaTz: opts.ianaTz || birthProfile?.ianaTz || null,
    horizon: "30d",
    catalogs: opts.catalogs || null,
  });

  const ANGLE_NAMES = new Set(["Ascendant", "Rising", "Descendant", "Midheaven", "MC", "IC"]);
  const pool = [
    ...(Array.isArray(reading30d?.items) ? reading30d.items.filter((it) => it?.isTransit) : []),
    ...(Array.isArray(reading30d?.sections?.transitPeaks) ? reading30d.sections.transitPeaks : []),
  ].filter((tr) => {
    if (!tr || !VALID_PLANET_NAMES.has(tr.transitPlanet)) return false;
    const nBody = tr.natalBodyName || tr.natalBody || "";
    if (timeUnknown && ANGLE_NAMES.has(nBody)) return false;
    return true;
  });

  const chosen =
    pool.find((tr) => tr.isExactPeakInWindow && (toFiniteNumberOrNull(tr.offsetDays) ?? 0) >= 0 && (toFiniteNumberOrNull(tr.offsetDays) ?? 0) <= rangeDays) ||
    pool.find((tr) => tr.isExactPeakInWindow) ||
    pool[0] ||
    null;

  if (!chosen) return null;

  const isExact = Boolean(chosen.isExactPeakInWindow);
  const peakJdUtc = toFiniteNumberOrNull(chosen.exactJdUtc ?? chosen.jdUtc) ?? startJdUtc;
  const iso = (typeof chosen.isoUtc === "string" && chosen.isoUtc.endsWith("Z"))
    ? chosen.isoUtc
    : jdUtcToIsoTimestamp(peakJdUtc);
  const peakLon = toFiniteNumberOrNull(isExact ? (chosen.peakTransitLonDeg ?? chosen.transitLonDeg) : chosen.transitLonDeg);
  const peakZod = peakLon !== null ? eclipticLonToZodiac(peakLon) : null;
  const peakOrb = toFiniteNumberOrNull(isExact ? (chosen.peakOrbDeg ?? chosen.orbDeg) : (chosen.currentOrbDeg ?? chosen.orbDeg));

  return {
    score: toFiniteNumberOrNull(chosen.importanceScore) ?? 100,
    jdUtc: peakJdUtc,
    isoDate: iso.slice(0, 10),
    iso,
    transitPlanet: chosen.transitPlanet,
    transitLonDeg: peakLon,
    transitSign: (isExact ? (chosen.peakSign || chosen.transitSign) : chosen.transitSign) || peakZod?.name || null,
    transitDegFormatted: (isExact ? (chosen.peakDegFormatted || chosen.transitDegFormatted) : chosen.transitDegFormatted) || peakZod?.degFormatted || null,
    natalBodyName: chosen.natalBodyName || chosen.natalBody || "Sun",
    natalLabel: chosen.natalLabel || `Natal ${chosen.natalBodyName || chosen.natalBody || "Sun"}`,
    natalLonDeg: toFiniteNumberOrNull(chosen.natalLonDeg),
    natalSign: chosen.natalSign || null,
    natalDegFormatted: chosen.natalDegFormatted || null,
    natalHouse: timeUnknown ? null : toFiniteNumberOrNull(chosen.natalHouse),
    aspectName: chosen.aspectName,
    angleDeg: toFiniteNumberOrNull(chosen.angleDeg) ?? 0,
    orbDeg: peakOrb,
    isExactPeak: isExact,
  };
}

function findMonthlyKeyLunation(startJdUtc, rangeDays, natalChart, timeUnknown = false, opts = {}) {
  const events = scanLunationEvents(startJdUtc, rangeDays, natalChart, opts.catalogs || null, {
    tzOffsetStr: opts.tzOffsetStr || "+00:00",
    ianaTz: opts.ianaTz || null,
  });
  const majorSyzygy = events.find((e) => e && (e.phaseName === "New Moon" || e.phaseName === "Full Moon")) || events[0] || null;
  if (majorSyzygy) {
    const iso = majorSyzygy.isoUtc || majorSyzygy.timestamp?.isoUtc || `${jdUtcToIsoDateStr(majorSyzygy.jdUtc)}T18:00:00Z`;
    const moonLon = toFiniteNumberOrNull(majorSyzygy.moonLonDeg ?? majorSyzygy.transitLonDeg);
    const moonZod = moonLon !== null ? eclipticLonToZodiac(moonLon) : null;
    return {
      kind: majorSyzygy.phaseName || "Full Moon",
      jdUtc: majorSyzygy.jdUtc,
      isoDate: iso.slice(0, 10),
      iso,
      moonLon,
      sign: majorSyzygy.sign || moonZod?.name || "Aries",
      degFormatted: majorSyzygy.degFormatted || moonZod?.degFormatted || "",
      house: timeUnknown ? null : (toFiniteNumberOrNull(majorSyzygy.house) ?? null),
    };
  }
  const fallbackJd = startJdUtc + Math.min(14, Math.max(1, rangeDays / 2));
  const fallbackMoonLon = computeMoonEclipticLonDeg(fallbackJd);
  const zod = fallbackMoonLon !== null ? eclipticLonToZodiac(fallbackMoonLon) : null;
  const risingIdx = !timeUnknown ? toFiniteNumberOrNull(natalChart.risingSign?.index) : null;
  const house = risingIdx !== null && zod ? ((zod.index - risingIdx + 12) % 12) + 1 : null;
  const isoDate = jdUtcToIsoDateStr(fallbackJd);
  return {
    kind: "Lunar Quarter",
    jdUtc: fallbackJd,
    isoDate,
    iso: `${isoDate}T18:00:00Z`,
    moonLon: fallbackMoonLon,
    sign: zod?.name || "Aries",
    degFormatted: zod?.degFormatted || "",
    house,
  };
}

function getDominantElement(natalChart, timeUnknown = false) {
  const isNoon = Boolean(timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
  const placements = Array.isArray(natalChart?.placements) ? natalChart.placements : [];
  const tally = isNoon && placements.length
    ? placements.reduce(
        (acc, p) => {
          if (p?.element && Object.hasOwn(acc, p.element)) acc[p.element] += 1;
          return acc;
        },
        { Fire: 0, Earth: 0, Air: 0, Water: 0 }
      )
    : (natalChart?.elementTally || { Fire: 3, Earth: 3, Air: 3, Water: 3 });
  let bestElem = "Fire";
  let bestCount = -1;
  for (const elem of ["Fire", "Earth", "Air", "Water"]) {
    const c = toFiniteNumberOrNull(tally[elem]) ?? 0;
    if (c > bestCount) {
      bestCount = c;
      bestElem = elem;
    }
  }
  const meta = CONSENSUS_ELEMENTS[bestElem] || CONSENSUS_ELEMENTS.Fire;
  return {
    element: bestElem,
    count: bestCount,
    tally,
    signs: [...meta.signs],
    indices: [...meta.indices],
    trait: meta.trait,
  };
}

// ---------------------------------------------------------------------------
// 3. Daily Leda Compiler (4-Step Personalized Walkthrough)
// ---------------------------------------------------------------------------

/**
 * Compile a 4-step Daily Leda Walkthrough tailored 100% to the user's actual
 * birth chart and today's live transits. Matches `GUIDED_LESSONS` schema exactly.
 */
export function buildDailyLedaLesson({
  birthProfile,
  natalChart: providedChart,
  dailyBrief,
  personalReading: providedReading = null,
  nowDateStr,
  nowTimeStr = null,
  skyState = null,
  observerLocation = null,
  displayName,
  catalogs = null,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart, catalogs);
  const {
    dateBucket,
    obsInput,
    obsLat,
    obsLon,
    obsTzOffsetStr,
  } = resolveObservationContext({
    nowDateStr,
    nowTimeStr,
    observerLocation,
    skyState,
    birthProfile: prof,
    defaultLocalTime: "12:00:00",
  });
  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: obsInput,
    latDeg: obsLat,
    lonDeg: obsLon,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  // Unify with readings-engine.js when no explicit caller dailyBrief is provided (eliminates dual-truth!)
  const hasExplicitBrief = Boolean(dailyBrief && Array.isArray(dailyBrief.highlights));
  const personalReading = providedReading || (!hasExplicitBrief
    ? computePersonalReadingForHorizon({
        birthProfile: prof,
        natalChart,
        observationDate: obsInput,
        latDeg: obsLat,
        lonDeg: obsLon,
        tzOffsetStr: obsTzOffsetStr,
        horizon: "24h",
        catalogs,
      })
    : null);

  const todayUpper = formatDateUpper(dateBucket);
  const todaySpoken = formatDateSpoken(dateBucket);
  const owner = makeOwnerTokens(displayName);
  const signature = computeAnonymousChartSignature(prof);

  const sunSign = natalChart.sunSign;
  const moonSign = natalChart.moonSign;
  const risingSign = natalChart.risingSign;
  const sunDeg = formatWholeDeg(sunSign);
  const moonDeg = formatWholeDeg(moonSign);
  const risingDeg = formatWholeDeg(risingSign);
  const sunStyle = getSignStyle(sunSign.name);
  const moonStyle = getSignStyle(moonSign.name);
  const obsIso = jdUtcToIsoTimestamp(truthSnapshot.observation.jdUtc);

  const { topHit, secondHighlight, liveMoon } = resolveTopDailyHits({
    dailyBrief,
    personalReading,
    natalChart,
    truthSnapshot,
    nowDateStr: dateBucket,
  });

  const makeBeatDirective = (beatId, beatObj, extra = {}) =>
    buildSceneDirectiveBeat(
      {
        beatId,
        checkpoint: extra.checkpoint ?? null,
        layerMode: extra.layerMode ?? "intro",
        camera: beatObj.camera,
        observationIso: extra.observationIso ?? (beatObj.realDate?.iso || null),
        rotateToLons: extra.rotateToLons ?? [],
        clutterDim: extra.clutterDim ?? { dimBackgroundStars: false, veilMode: "off", starDimFactor: 1.0 },
        spotlight: extra.spotlight ?? {},
        tropicalWedges: extra.tropicalWedges ?? [],
        iauConstellations: extra.iauConstellations ?? [],
        iauBodyRefs: extra.iauBodyRefs ?? [],
        aspectBeam: extra.aspectBeam ?? null,
        skipLiveAspectAudit: Boolean(extra.skipLiveAspectAudit),
        chalk: beatObj.chalk,
        formula: beatObj.formula,
        spokenText: extra.spokenText || "",
        truthClaims: extra.truthClaims ?? [],
        displayName: owner.name,
      },
      truthSnapshot,
      { catalogs, displayName: owner.name }
    );

  // ---- STEP 1: Your Birth Sky Foundation ----
  const risingSentence = prof.timeUnknown
    ? `Since your exact birth time is not entered yet, we are reading a clean Noon chart anchored to your ${sunSign.name} Sun and ${moonSign.name} Moon — you can add your birth minute anytime to unlock your Rising sign and 12 Houses.`
    : `Your ${risingDeg} ${risingSign.name} Rising anchors the Eastern horizon, setting how today’s sky lands across your twelve life rooms.`;

  const foundationSummaryShort = prof.timeUnknown
    ? `${sunDeg} ${sunSign.name} Sun · ${moonDeg} ${moonSign.name} Moon · Noon Chart`
    : `${sunDeg} ${sunSign.name} Sun · ${moonDeg} ${moonSign.name} Moon · ${risingDeg} ${risingSign.name} Rising`;

  const liveSunAlt = toFiniteNumberOrNull(truthSnapshot?.liveByName?.Sun?.horizontal?.altDeg);
  const isDaytimeObs = liveSunAlt !== null && liveSunAlt >= -3;
  const liveSkyPhrase = isDaytimeObs ? "today’s live sky" : "this moment’s live sky";

  const step1Script = [
    `${owner.greeting} for ${todaySpoken}.`,
    `Those gold diamonds lock your personal birth snapshot: ${/^[AEIOU]/i.test(sunSign.name) ? "an" : "a"} ${sunSign.name} Sun that keeps your core self ${sunStyle.phrase}, paired with ${/^[AEIOU]/i.test(moonSign.name) ? "an" : "a"} ${moonSign.name} Moon that feels ${moonStyle.phrase}.`,
    risingSentence,
    `The glowing blue rings mark ${liveSkyPhrase} moving across the zodiac right now — and wherever a blue ring lines up with one of your gold spots, your day comes into focus.`,
  ].join(" ");
  const step1Sec = estimateNarrationSec(step1Script);

  const sunWedgeIn = { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.45 };
  const moonWedgeIn = { eclLonDeg: moonSign.eclLonDeg, signName: moonSign.name, tone: "gold", alpha: 0.4 };
  const liveBodyNames = truthSnapshot.livePlacements.slice(0, 6).map((p) => p.name);

  const s1BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: owner.greeting,
      legendKey: null,
      chalk: `${owner.chartLabel}: ${foundationSummaryShort}`,
      formula: `${owner.possessiveTitle} SKY · ${todayUpper}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: {
        mode: "dual_layer",
        phase: "intro",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `${owner.possessiveTitle} SKY · ${todayUpper}`,
      },
      portal: { kind: "off" },
      pinnedCallouts: [
        {
          x: 300,
          y: 145,
          dx: 0,
          dy: 0,
          title: `${owner.chartLabel} · ${todayUpper}`,
          sub: foundationSummaryShort,
          accent: "gold",
          fixedPos: true,
        },
      ],
    },
    {
      _weight: 1.35,
      anchorPhrase: "Those gold diamonds lock",
      legendKey: "natal_diamond",
      chalk: prof.timeUnknown
        ? `Gold diamonds: ${sunDeg} ${sunSign.name} Sun & ${moonDeg} ${moonSign.name} Moon (Noon chart · add birth time for Rising)`
        : `Gold diamonds: ${sunDeg} ${sunSign.name} Sun · ${moonDeg} ${moonSign.name} Moon · ${risingDeg} ${risingSign.name} Rising`,
      formula: prof.timeUnknown
        ? `◆ ${sunSign.name.toUpperCase()} SUN · ${moonSign.name.toUpperCase()} MOON (NOON CHART)`
        : `◆ ${sunSign.name.toUpperCase()} SUN · ${moonSign.name.toUpperCase()} MOON · ${risingSign.name.toUpperCase()} RISING`,
      camera: { zoom: 1.18, focus: "natal_core", easeSec: 1.3 },
      collar: {
        mode: "dual_layer",
        phase: "birth",
        activeLayer: "birth",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        badge: `◆ ${sunSign.name.toUpperCase()} SUN · ${moonSign.name.toUpperCase()} MOON`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.15,
      anchorPhrase: "glowing blue rings",
      legendKey: "live_planet",
      chalk: `Glowing blue rings track today’s live planets over ${owner.possessive} frozen birth spots`,
      formula: `◎ LIVE PLANETS · ${todayUpper}`,
      camera: { zoom: 1.15, focus: "live_planets", easeSec: 1.3 },
      collar: {
        mode: "dual_layer",
        phase: "tonight",
        activeLayer: "live",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `◎ LIVE SKY · ${todayUpper}`,
      },
      portal: { kind: "off" },
    },
  ], step1Sec, step1Script);

  s1BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_1_b0", s1BeatsRaw[0], {
    checkpoint: "chapter",
    layerMode: "intro",
    rotateToLons: [sunSign.eclLonDeg],
    tropicalWedges: [sunWedgeIn],
    iauBodyRefs: [{ body: "Sun", isNatal: true }],
    truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sunSign.name }],
  });
  s1BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_1_b1", s1BeatsRaw[1], {
    checkpoint: null,
    layerMode: "birth",
    rotateToLons: [sunSign.eclLonDeg, moonSign.eclLonDeg],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
    spotlight: { focusedNatalLabel: "Natal Sun", focusedNatalBodies: ["Sun", "Moon"] },
    tropicalWedges: [sunWedgeIn, moonWedgeIn],
    iauBodyRefs: [{ body: "Sun", isNatal: true }, { body: "Moon", isNatal: true }],
    truthClaims: [
      { kind: "placement", body: "Sun", isNatal: true, claimedSign: sunSign.name },
      { kind: "placement", body: "Moon", isNatal: true, claimedSign: moonSign.name },
      ...(!prof.timeUnknown && risingSign?.name
        ? [{ kind: "placement", body: "Ascendant", isNatal: true, claimedSign: risingSign.name }]
        : []),
    ],
  });
  s1BeatsRaw[2].sceneDirective = makeBeatDirective("daily_leda_1_b2", s1BeatsRaw[2], {
    checkpoint: null,
    layerMode: "live",
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: { focusedTransitNames: liveBodyNames, showEclipticTrack: true },
    tropicalWedges: [{ eclLonDeg: liveMoon.eclLonDeg, signName: liveMoon.sign, tone: "cyan", alpha: 0.4 }],
  });

  const step1 = {
    clipId: "daily_leda_1",
    estSec: step1Sec,
    title: `${owner.possessiveTitle} BIRTH SKY FOUNDATION · ${todayUpper}`,
    caption: step1Script,
    narrationScript: step1Script,
    diagramKind: "natal_card",
    focusHint: "two_layers",
    legend: [
      { key: "natal_diamond", icon: "diamond_gold", label: "Gold Diamonds", meaning: foundationSummaryShort, color: "gold" },
      { key: "live_planet", icon: "cyan_beacon", label: "Blue Rings", meaning: `Live sky · ${todayUpper}`, color: "cyan" },
    ],
    beats: s1BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.DAILY_LEDA,
      clipId: "daily_leda_1",
    }),
  };

  // ---- STEP 2: Today's Tightest Live Transit (or Honest Quiet Transit Sky) ----
  const topPlanet = VALID_PLANET_NAMES.has(topHit.transitPlanet) ? topHit.transitPlanet : "Sun";
  const topRole = getPlanetRole(topPlanet);
  const isTopRx = topHit.kind === "natal_retrograde";
  const topLiveRec = truthSnapshot.liveByName?.[topPlanet] || null;
  const topTransitLon = toFiniteNumberOrNull(topHit.transitLonDeg) ?? topLiveRec?.tropical?.eclLonDeg ?? sunSign.eclLonDeg;
  const topTransitSign = topHit.transitSign || topLiveRec?.tropical?.signName || sunSign.name;
  const topNatalBody = topHit.natalBodyName || "Sun";
  const topNatalRec = truthSnapshot.natalByName?.[topNatalBody] || null;
  const topNatalSign = topHit.natalSign || topNatalRec?.tropical?.signName || sunSign.name;
  const topNatalLon = toFiniteNumberOrNull(topHit.natalLonDeg) ?? topNatalRec?.tropical?.eclLonDeg ?? sunSign.eclLonDeg;
  const topHouseVal = !prof.timeUnknown ? toFiniteNumberOrNull(topHit.natalHouse) : null;
  const topHouse = topHouseVal !== null ? Math.round(topHouseVal) : null;
  const topHouseClause = topHouse
    ? ` inside your House ${topHouse} zone of ${getHouseTheme(topHouse)}`
    : "";

  const topAspect = topHit.aspectName ? getAspectMeta(topHit.aspectName) : null;
  const topAngle = topAspect ? (toFiniteNumberOrNull(topHit.angleDeg) ?? topAspect.angleDeg) : null;
  const topOrb = toFiniteNumberOrNull(topHit.orbDeg);
  const topOrbText = topOrb !== null ? `${topOrb.toFixed(1)}\u00b0` : "—";

  // Verify whether topHit is an exact live aspect within COMPASS_ASPECTS orb (Law 1 & 4)
  const topDelta = computeEclipticDeltaDeg(topTransitLon, topNatalLon);
  const topCompassAsp = topAspect
    ? COMPASS_ASPECTS.find((a) => a.name.toLowerCase() === topAspect.name.toLowerCase())
    : null;
  const topWithinOrb =
    !isTopRx &&
    topHit.hasActiveAspect !== false &&
    !topHit.isGentleWeather &&
    topCompassAsp != null &&
    topDelta !== null &&
    Math.abs(topDelta - topCompassAsp.angle) <= topCompassAsp.maxOrb + 0.05;

  const hasActiveAspect = Boolean(topWithinOrb);
  const isTopGentle = !isTopRx && !hasActiveAspect;
  const quietSepDeg = topDelta !== null
    ? Number(topDelta.toFixed(1))
    : (toFiniteNumberOrNull(topHit.separationDeg) ?? 0);
  const quietActionCue = "move at your own steady rhythm and focus on what matters most";

  const topAspectBeam = hasActiveAspect
    ? {
        fromBody: topPlanet,
        fromLonDeg: topTransitLon,
        fromSign: topTransitSign,
        toNatalBody: topNatalBody,
        toLonDeg: topNatalLon,
        toSign: topNatalSign,
        aspectName: topAspect.name,
        angleDeg: topAngle,
        orbDeg: topOrb ?? Math.abs(topDelta - topCompassAsp.angle),
        directionality: topHit.directionality || "Applying",
      }
    : null;

  const step2Script = isTopRx
    ? [
        `Today’s headline transit for you is live ${topPlanet} moving retrograde through ${topTransitSign}${topHouseClause}.`,
        `${topPlanet} governs ${topRole.domain}, and while it pauses in its passing-lane loop, ${topAspect?.plainMeaning || "it invites thoughtful review and refinement"}.`,
        `Instead of forcing a quick answer today, ${topAspect?.actionCue || quietActionCue}.`,
      ].join(" ")
    : isTopGentle
      ? [
          `Today’s sky moves through a calm, open stretch with no tight major aspect in orb — live ${topPlanet} glides through ${topTransitSign} at ${quietSepDeg.toFixed(1)} degrees separation from your natal ${topNatalBody} in ${topNatalSign}${topHouseClause}.`,
          `Live ${topPlanet} brings ${topRole.domain} without a tight pressure angle, giving you clear space to set your own pace.`,
          `For you today, the clearest move is to ${quietActionCue}.`,
        ].join(" ")
      : [
          `Today’s tightest live alignment on your chart is ${topPlanet} in ${topTransitSign} forming a ${topAngle}-degree ${topAspect.name} to your natal ${topNatalBody} in ${topNatalSign}, just ${topOrbText} from exact${topHouseClause}.`,
          `Live ${topPlanet} brings ${topRole.domain}, and this ${topAspect.name} ${topAspect.plainMeaning}.`,
          `For you today, the clearest move is to ${topAspect.actionCue}.`,
        ].join(" ");
  const step2Sec = estimateNarrationSec(step2Script);

  const topFormula = isTopRx
    ? `${topPlanet.toUpperCase()} \u211E IN ${topTransitSign.toUpperCase()} · PIT-STOP`
    : isTopGentle
      ? `QUIET TRANSIT SKY · NEAREST SEPARATION ${quietSepDeg.toFixed(1)}\u00b0`
      : `${topPlanet.toUpperCase()} ${topAspect.symbol} NATAL ${topNatalBody.toUpperCase()} · ${topAngle}\u00b0 (${topOrbText} ORB)`;

  const step2Portal = isTopRx
    ? {
        kind: "retrograde",
        stepMode: "overtake",
        planetName: topPlanet,
        signName: topTransitSign,
        isInferiorPlanet: /^(mercury|venus)$/i.test(String(topPlanet || "")),
      }
    : isTopGentle
      ? { kind: "off" }
      : {
          kind: "aspect_hinge",
          storyStage: topAspect.storyStage,
          fromAngleDeg: topAngle === 0 ? 28 : Math.max(0, topAngle - 24),
          angleDeg: topAngle,
          glideSec: 2.0,
          goldLabel: `◆ NATAL ${topNatalBody.toUpperCase()} · ${topNatalSign.toUpperCase()}`,
          blueLabel: `◎ LIVE ${topPlanet.toUpperCase()} · ${topTransitSign.toUpperCase()}`,
          footTitle: `${topAngle}\u00b0 ${topAspect.name.toUpperCase()} · ${topAspect.shortVibe.toUpperCase()}`,
          footSub: `${topOrbText} orb · Live ${topPlanet} meets ${owner.possessive} natal ${topNatalBody}`,
        };

  const topWedges = [
    { eclLonDeg: topTransitLon, signName: topTransitSign, tone: "cyan", alpha: 0.45 },
    { eclLonDeg: topNatalLon, signName: topNatalSign, tone: "gold", alpha: 0.45 },
  ];

  const s2BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: isTopRx ? "Today’s headline transit" : isTopGentle ? "Today’s sky moves" : "Today’s tightest live alignment",
      legendKey: "top_aspect",
      chalk: isTopRx
        ? `Headline transit: ${topPlanet} Retrograde in ${topTransitSign}${topHouse ? ` (House ${topHouse})` : ""}`
        : isTopGentle
          ? `Quiet Transit Sky · Nearest separation ${quietSepDeg.toFixed(1)}\u00b0 (Live ${topPlanet} in ${topTransitSign}, Natal ${topNatalBody} in ${topNatalSign})`
          : `Tightest hit (${topOrbText} orb): Live ${topPlanet} (${topTransitSign}) ${topAngle}\u00b0 ${topAspect.name} Natal ${topNatalBody} (${topNatalSign})`,
      formula: topFormula,
      aspectAngle: hasActiveAspect ? topAngle : null,
      aspectName: hasActiveAspect ? topAspect.name : null,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
      collar: hasActiveAspect
        ? {
            mode: "aspect_vernier",
            angleDeg: topAngle,
            divisor: topAspect.divisor,
            aspectName: topAspect.name,
            orbDeg: topOrb !== null ? Number(topOrb.toFixed(2)) : null,
            activeBody: topPlanet,
            badge: `${topAngle}\u00b0 ${topAspect.name.toUpperCase()} · ${topOrbText} ORB`,
          }
        : {
            mode: "degree_tracker",
            activeBody: topPlanet,
            signName: topTransitSign,
            activeSign: topTransitSign,
            eclLonDeg: Number(topTransitLon.toFixed(2)),
            degEcl: Number(topTransitLon.toFixed(2)),
            badge: isTopRx
              ? `${topPlanet.toUpperCase()} \u211E IN ${topTransitSign.toUpperCase()}`
              : `QUIET TRANSIT SKY · ${quietSepDeg.toFixed(1)}\u00b0 SEP`,
          },
      portal: step2Portal,
    },
    {
      _weight: 1.35,
      anchorPhrase: isTopRx ? `${topPlanet} governs` : `Live ${topPlanet} brings`,
      legendKey: topPlanet,
      chalk: `Zooming onto Live ${topPlanet} in ${topTransitSign} — ${topRole.domain}`,
      formula: `◎ LIVE ${topPlanet.toUpperCase()} · ${topTransitSign.toUpperCase()} (${topRole.drive})`,
      aspectAngle: hasActiveAspect ? topAngle : null,
      aspectName: hasActiveAspect ? topAspect.name : null,
      camera: { zoom: 1.52, focus: `planet:${topPlanet}`, easeSec: 1.3 },
      collar: hasActiveAspect
        ? {
            mode: "aspect_vernier",
            angleDeg: topAngle,
            divisor: topAspect.divisor,
            aspectName: topAspect.name,
            orbDeg: topOrb !== null ? Number(topOrb.toFixed(2)) : null,
            activeBody: topPlanet,
            badge: `LIVE ${topPlanet.toUpperCase()} · ${topOrbText} ORB`,
          }
        : {
            mode: "degree_tracker",
            activeBody: topPlanet,
            signName: topTransitSign,
            activeSign: topTransitSign,
            eclLonDeg: Number(topTransitLon.toFixed(2)),
            degEcl: Number(topTransitLon.toFixed(2)),
            badge: `LIVE ${topPlanet.toUpperCase()} · ${quietSepDeg.toFixed(1)}\u00b0 SEP`,
          },
      portal: { kind: "off" },
      realDate: {
        iso: obsIso,
        dateLabel: todayUpper,
        liveBody: topPlanet,
        natalLon: topNatalLon,
        aspectAngle: hasActiveAspect ? topAngle : quietSepDeg,
        aspectName: hasActiveAspect ? topAspect.name : "Quiet Sky",
        orbDeg: hasActiveAspect ? topOrb : null,
        isExactPeak: false,
        isStationEvent: !hasActiveAspect,
        accent: hasActiveAspect ? topAspect.accent : "gold",
        chartOwnerLabel: owner.ownerHeader,
        headline: hasActiveAspect
          ? `${todayUpper} · ${topPlanet.toUpperCase()} ${topAspect.symbol} ${topNatalBody.toUpperCase()}`
          : `${todayUpper} · QUIET TRANSIT SKY (${quietSepDeg.toFixed(1)}\u00b0)`,
        subline: hasActiveAspect
          ? `${topOrbText} orb · ${topAspect.shortVibe}${topHouse ? ` · House ${topHouse}` : ""}`
          : `Nearest separation ${quietSepDeg.toFixed(1)}\u00b0 · Open sky${topHouse ? ` · House ${topHouse}` : ""}`,
        natalLabel: `◆ NATAL ${topNatalBody.toUpperCase()} · ${topNatalSign.toUpperCase()}`,
        natalShort: `${topNatalSign} ${topNatalBody}`,
        natalSub: `Birth Sky${topHouse ? ` · House ${topHouse}` : ""}`,
        liveLabel: `◎ LIVE ${topPlanet.toUpperCase()} · ${topTransitSign.toUpperCase()}`,
        liveSub: `${topRole.drive} · ${todayUpper}`,
      },
    },
    {
      _weight: 1.05,
      anchorPhrase: isTopRx ? "Instead of forcing a quick answer" : "the clearest move is",
      legendKey: "top_aspect",
      chalk: `Action cue: ${hasActiveAspect ? topAspect.actionCue : (isTopRx && topAspect ? topAspect.actionCue : quietActionCue)}`,
      formula: hasActiveAspect
        ? `ACTIVE BEAM · ${topPlanet.toUpperCase()} → NATAL ${topNatalBody.toUpperCase()}`
        : `QUIET TRANSIT SKY · NEAREST SEPARATION ${quietSepDeg.toFixed(1)}\u00b0`,
      aspectAngle: hasActiveAspect ? topAngle : null,
      aspectName: hasActiveAspect ? topAspect.name : null,
      camera: { zoom: 1.26, focus: hasActiveAspect ? "transit_beam" : `planet:${topPlanet}`, easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "beam",
        activeLayer: "transit",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: hasActiveAspect ? `ACTIVE BEAM · ${topOrbText} ORB` : `QUIET SKY · ${quietSepDeg.toFixed(1)}\u00b0 SEP`,
      },
      portal: { kind: "off" },
    },
  ], step2Sec, step2Script);

  const s2SkipLiveAudit = !topHit.fromTruthSnapshot;
  const s2ObsIso = topHit.fromTruthSnapshot ? obsIso : (topHit.peakIso || obsIso);
  const s2RxStage = isTopRx
    ? { mode: "retrograde", planetName: topPlanet, signName: topTransitSign, clampPhase: "retrograde", veilMode: "zodiac_belt", dimBackground: true }
    : null;
  if (s2RxStage) {
    s2BeatsRaw[0].stage = { ...s2RxStage };
    s2BeatsRaw[1].stage = { ...s2RxStage };
    s2BeatsRaw[2].stage = { ...s2RxStage };
  }
  s2BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_2_b0", s2BeatsRaw[0], {
    checkpoint: "step",
    layerMode: isTopRx ? "retrograde" : (hasActiveAspect ? "portal" : "live"),
    observationIso: s2ObsIso,
    rotateToLons: [topTransitLon, topNatalLon],
    clutterDim: isTopRx
      ? { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 }
      : { dimBackgroundStars: false, veilMode: "off", starDimFactor: 1.0 },
    spotlight: { focusedTransitName: topPlanet, focusedNatalLabel: `Natal ${topNatalBody}` },
    tropicalWedges: topWedges,
    iauBodyRefs: [{ body: topPlanet, isNatal: false }],
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });
  s2BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_2_b1", s2BeatsRaw[1], {
    checkpoint: "midpoint",
    layerMode: isTopRx ? "retrograde" : (hasActiveAspect ? "dual_transit" : "live"),
    observationIso: s2ObsIso,
    rotateToLons: [topTransitLon, topNatalLon],
    clutterDim: { dimBackgroundStars: true, veilMode: isTopRx ? "zodiac_belt" : "spotlight", starDimFactor: 0.35 },
    spotlight: {
      focusedTransitName: topPlanet,
      focusedNatalLabel: `Natal ${topNatalBody}`,
      focusedNatalBodies: [topNatalBody],
      showEclipticTrack: true,
    },
    tropicalWedges: topWedges,
    iauBodyRefs: [{ body: topPlanet, isNatal: false }],
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });
  s2BeatsRaw[2].sceneDirective = makeBeatDirective("daily_leda_2_b2", s2BeatsRaw[2], {
    checkpoint: null,
    layerMode: isTopRx ? "retrograde" : (hasActiveAspect ? "dual_transit" : "live"),
    observationIso: s2ObsIso,
    rotateToLons: [topTransitLon, topNatalLon],
    clutterDim: { dimBackgroundStars: true, veilMode: isTopRx ? "zodiac_belt" : "spotlight", starDimFactor: 0.4 },
    spotlight: {
      focusedTransitName: topPlanet,
      focusedNatalLabel: `Natal ${topNatalBody}`,
      focusedNatalBodies: [topNatalBody],
    },
    tropicalWedges: topWedges,
    iauBodyRefs: [{ body: topPlanet, isNatal: false }],
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });

  const step2 = {
    clipId: "daily_leda_2",
    estSec: step2Sec,
    hasActiveAspect,
    aspectAngle: hasActiveAspect ? topAngle : null,
    aspectName: hasActiveAspect ? topAspect.name : null,
    title: isTopRx
      ? `TODAY’S HEADLINE · ${topPlanet.toUpperCase()} RETROGRADE IN ${topTransitSign.toUpperCase()}`
      : isTopGentle
        ? `QUIET TRANSIT SKY · NEAREST SEPARATION ${quietSepDeg.toFixed(1)}\u00b0`
        : `TODAY’S TIGHTEST TRANSIT · ${topPlanet.toUpperCase()} ${topAspect.symbol} ${topNatalBody.toUpperCase()}`,
    caption: step2Script,
    narrationScript: step2Script,
    diagramKind: isTopRx ? "retrograde_orbit" : (hasActiveAspect ? "active_transit" : "planet_key"),
    focusHint: hasActiveAspect ? "closest_beam" : "live_planets",
    legend: [
      {
        key: "top_aspect",
        icon: isTopRx ? "rx_loop" : (hasActiveAspect ? `aspect_${topAspect.name}` : "compass_brass"),
        label: isTopRx ? `${topPlanet} \u211E` : (hasActiveAspect ? `${topAngle}\u00b0 ${topAspect.name}` : "Quiet Transit Sky"),
        meaning: isTopRx
          ? "Review & polish"
          : (hasActiveAspect ? `${topOrbText} orb · ${topAspect.shortVibe}` : `Nearest separation ${quietSepDeg.toFixed(1)}\u00b0`),
        color: hasActiveAspect && topAspect.accent === "cinnabar" ? "ember" : "gold",
      },
      {
        key: topPlanet,
        icon: topPlanet,
        label: `Live ${topPlanet}`,
        meaning: `${topTransitSign} · ${topRole.drive}`,
        color: "cyan",
      },
    ],
    beats: s2BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.DAILY_LEDA,
      clipId: "daily_leda_2",
    }),
  };

  // ---- STEP 3: Secondary Active Aspect / Lunar Mood ----
  const useSecondaryAspect = Boolean(secondHighlight && VALID_PLANET_NAMES.has(secondHighlight.transitPlanet));
  const secBody = useSecondaryAspect ? secondHighlight.transitPlanet : "Moon";
  const secRole = getPlanetRole(secBody);
  const secLiveRec = truthSnapshot.liveByName?.[secBody] || null;
  // Always anchor live planet sign/lon to verified truthSnapshot at obsIso so copy never contradicts ephemeris!
  const secSign = secLiveRec?.tropical?.signName
    || (useSecondaryAspect ? (secondHighlight.transitSign || liveMoon.sign) : liveMoon.sign);
  const secLon = toFiniteNumberOrNull(secLiveRec?.tropical?.eclLonDeg)
    ?? (useSecondaryAspect ? toFiniteNumberOrNull(secondHighlight.transitLonDeg) : null)
    ?? liveMoon.eclLonDeg;
  const secStyle = getSignStyle(secSign);
  const secAspect = useSecondaryAspect ? getAspectMeta(secondHighlight.aspectName) : null;
  const secNatalTarget = useSecondaryAspect ? (secondHighlight.natalBodyName || "Moon") : "Moon";
  // Always attribute the Moon's own live Whole-Sign house (`liveMoon.house`), NEVER `secondHighlight.natalHouse`!
  const moonHouseVal = !prof.timeUnknown ? toFiniteNumberOrNull(liveMoon.house) : null;
  const moonHouse = moonHouseVal !== null ? Math.round(moonHouseVal) : null;

  const step3Script = useSecondaryAspect
    ? [
        `Right underneath your main transit, live ${secBody} in ${secSign} forms ${/^[AEIOU]/i.test(secAspect.name) ? "an" : "a"} ${secAspect.name} to your natal ${secNatalTarget}, coloring today’s pace with ${/^[AEIOU]/i.test(secStyle.phrase) ? "an" : "a"} ${secStyle.phrase} tone.`,
        `Because ${secBody} moves at ${secRole.pace}, this window stays strongest for roughly ${secRole.windowLabel}.`,
        `Meanwhile, the fast Moon gliding through ${liveMoon.sign} shifts your hour-to-hour mood over the next 6 to 24 hours${moonHouse ? `, spotlighting your House ${moonHouse} area of ${getHouseTheme(moonHouse)}` : ""}.`,
      ].join(" ")
    : [
        `To set your hour-to-hour rhythm today, watch the fast Moon gliding through ${liveMoon.sign}.`,
        `${/^[AEIOU]/i.test(liveMoon.sign) ? "An" : "A"} ${liveMoon.sign} Moon colors the emotional backdrop as ${secStyle.phrase}${moonHouse ? `, moving right through your House ${moonHouse} zone of ${getHouseTheme(moonHouse)}` : ""}.`,
        `Because the Moon races around the wheel at over thirteen degrees a day, this lunar mood peaks across a crisp 6 to 24 hour window while slower outer planets hold the deeper chapter underneath.`,
      ].join(" ");
  const step3Sec = estimateNarrationSec(step3Script);

  const step3Focus = secBody === "Moon" ? "moon" : `planet:${secBody}`;
  const step3PaceBody = secBody === "Moon" ? "Moon" : (secRole.fast ? "both" : "Jupiter_Saturn");

  const s3BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: useSecondaryAspect ? "Right underneath your main transit" : "To set your hour-to-hour rhythm",
      legendKey: secBody,
      chalk: useSecondaryAspect
        ? `Secondary pulse: Live ${secBody} (${secSign}) ${secAspect.symbol} Natal ${secNatalTarget} · Window: ${secRole.windowLabel}`
        : `Lunar mood: Live Moon gliding through ${liveMoon.sign} · 6–24 hr emotional window`,
      formula: `${secBody.toUpperCase()} · ${secSign.toUpperCase()} · WINDOW ${secRole.shortWindow.toUpperCase()}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.1 },
      collar: {
        mode: "pace_compare",
        activeBody: step3PaceBody,
        badge: `${secBody.toUpperCase()} PACE · ${secRole.shortWindow.toUpperCase()}`,
      },
      portal: { kind: "planetary_pace", focus: secRole.fast ? "moon" : "both" },
    },
    {
      _weight: 1.25,
      anchorPhrase: useSecondaryAspect ? `Because ${secBody} moves` : `${liveMoon.sign} Moon colors`,
      legendKey: secBody,
      chalk: `Degree lock: ${secBody} in ${secSign} (${secStyle.style})`,
      formula: `${secBody.toUpperCase()} [${secRole.drive}] × ${secSign.toUpperCase()} [${secStyle.style}]`,
      camera: { zoom: 1.55, focus: step3Focus, easeSec: 1.25 },
      collar: {
        mode: "degree_tracker",
        activeBody: secBody,
        signName: secSign,
        activeSign: secSign,
        eclLonDeg: Number(secLon.toFixed(2)),
        degEcl: Number(secLon.toFixed(2)),
        driveLabel: secRole.drive,
        styleLabel: secStyle.style,
        badge: `${secBody.toUpperCase()} · ${formatWholeDeg(secLon)} ${secSign.toUpperCase()}`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      anchorPhrase: useSecondaryAspect ? "Meanwhile, the fast Moon" : "Because the Moon races",
      legendKey: "Moon",
      chalk: `Fast Moon in ${liveMoon.sign} shifts mood over 6–24 hours; slower transits hold the deeper tide`,
      formula: `MOON IN ${liveMoon.sign.toUpperCase()} · 6–24 HR RHYTHM`,
      camera: { zoom: 1.32, focus: "moon", easeSec: 1.2 },
      collar: {
        mode: "pace_compare",
        activeBody: useSecondaryAspect ? "Moon" : "both",
        activeFocus: useSecondaryAspect ? "moon" : "both",
        badge: `MOON IN ${liveMoon.sign.toUpperCase()} · 6–24 HR`,
      },
      portal: { kind: "off" },
    },
  ], step3Sec, step3Script);

  const secWedgeIn = { eclLonDeg: secLon, signName: secSign, tone: "cyan", alpha: 0.45 };
  const liveMoonWedgeIn = { eclLonDeg: liveMoon.eclLonDeg, signName: liveMoon.sign, tone: "cyan", alpha: 0.45 };

  s3BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_3_b0", s3BeatsRaw[0], {
    checkpoint: "step",
    layerMode: "portal",
    rotateToLons: [secLon],
    spotlight: { focusedTransitName: secBody },
    tropicalWedges: [secWedgeIn],
    iauBodyRefs: [{ body: secBody, isNatal: false }],
  });
  s3BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_3_b1", s3BeatsRaw[1], {
    checkpoint: null,
    layerMode: "live",
    rotateToLons: [secLon],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: { focusedTransitName: secBody, showEclipticTrack: true },
    tropicalWedges: [secWedgeIn],
    iauBodyRefs: [{ body: secBody, isNatal: false }],
  });
  s3BeatsRaw[2].sceneDirective = makeBeatDirective("daily_leda_3_b2", s3BeatsRaw[2], {
    checkpoint: null,
    layerMode: "live",
    rotateToLons: [liveMoon.eclLonDeg],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: {
      focusedTransitName: "Moon",
      focusedTransitNames: useSecondaryAspect ? ["Moon"] : ["Moon", "Jupiter", "Saturn"],
    },
    tropicalWedges: [liveMoonWedgeIn],
    iauBodyRefs: [{ body: "Moon", isNatal: false }],
    truthClaims: [{ kind: "placement", body: "Moon", isNatal: false, claimedSign: liveMoon.sign }],
  });

  const step3 = {
    clipId: "daily_leda_3",
    estSec: step3Sec,
    title: useSecondaryAspect
      ? `SECONDARY PULSE · ${secBody.toUpperCase()} IN ${secSign.toUpperCase()} (${secRole.shortWindow.toUpperCase()})`
      : `TODAY’S LUNAR MOOD · MOON IN ${liveMoon.sign.toUpperCase()} (6–24 HR)`,
    caption: step3Script,
    narrationScript: step3Script,
    diagramKind: "rhythm_compare",
    focusHint: "pace_compare",
    legend: [
      { key: secBody, icon: secBody, label: `Live ${secBody}`, meaning: `${secSign} · ${secRole.shortWindow}`, color: "cyan" },
      { key: "Moon", icon: "Moon", label: `Moon in ${liveMoon.sign}`, meaning: "6–24 hr mood tide", color: "gold" },
    ],
    beats: s3BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.DAILY_LEDA,
      clipId: "daily_leda_3",
    }),
  };

  // ---- STEP 4: Your Actionable Daily Takeaway ----
  const domElem = getDominantElement(natalChart, prof.timeUnknown);
  const topVibeSafe = hasActiveAspect && topAspect?.shortVibe
    ? topAspect.shortVibe
    : (isTopRx ? "Retrograde Review" : "Open Sky");
  const topActionSafe = hasActiveAspect && topAspect?.actionCue
    ? topAspect.actionCue
    : (isTopRx && topAspect?.actionCue ? topAspect.actionCue : quietActionCue);
  const topAspectNameSafe = hasActiveAspect && topAspect?.name
    ? topAspect.name
    : (isTopRx ? "Retrograde" : "Quiet Sky");
  const step4Script = [
    `Bringing your whole sky together for ${todaySpoken}: your chart leads with ${domElem.element} energy — ${domElem.trait}.`,
    isTopRx
      ? `With ${topPlanet} retrograde in ${topTransitSign} and the Moon moving through ${liveMoon.sign}, treat today as a calm checkpoint to polish what matters most.`
      : isTopGentle
        ? `With live ${topPlanet} moving steadily through ${topTransitSign} and the Moon in ${liveMoon.sign}, ${quietActionCue}.`
        : `With live ${topPlanet} forming ${/^[AEIOU]/i.test(topAspectNameSafe) ? "an" : "a"} ${topAspectNameSafe} to your natal ${topNatalBody} and the Moon in ${liveMoon.sign}, ${topActionSafe}.`,
    `Tap outside the circle anytime to explore the live sky freely, or check back tomorrow as the sky keeps turning for you.`,
  ].join(" ");
  const step4Sec = estimateNarrationSec(step4Script);

  const s4BeatsRaw = buildTimedBeats([
    {
      _weight: 1.15,
      anchorPhrase: "Bringing your whole sky together",
      legendKey: "beam",
      chalk: `${owner.possessiveTitle} ${domElem.element}-led chart meets ${topPlanet} (${topVibeSafe}) + ${liveMoon.sign} Moon`,
      formula: `${todayUpper} · ${topPlanet.toUpperCase()} × ${sunSign.name.toUpperCase()} SUN`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `${todayUpper} · DAILY SYNTHESIS`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      anchorPhrase: isTopRx ? `With ${topPlanet} retrograde` : `With live ${topPlanet}`,
      legendKey: "natal_diamond",
      chalk: `Action cue: ${topActionSafe}`,
      formula: `YOUR SKY IS READY · ${todayUpper}`,
      camera: { zoom: 1.12, focus: "natal_core", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `${owner.possessiveTitle} SKY · READY TO EXPLORE`,
      },
      portal: { kind: "off" },
      pinnedCallouts: [
        {
          x: 300,
          y: 145,
          dx: 0,
          dy: 0,
          title: `${owner.possessiveTitle} DAILY FOCUS · ${todayUpper}`,
          sub: `${topPlanet} (${topVibeSafe}) · ${liveMoon.sign} Moon`,
          accent: "cyan",
          fixedPos: true,
        },
      ],
    },
  ], step4Sec, step4Script);

  const domElemWedges = domElem.indices.map((idx) => ({
    eclLonDeg: idx * 30 + 15,
    signName: ZODIAC_SIGNS[idx]?.name,
    tone: domElem.element === "Fire" || domElem.element === "Earth" ? "gold" : "cyan",
    alpha: 0.35,
  }));

  s4BeatsRaw[0].stage = {
    mode: "elements",
    element: domElem.element,
    veilMode: "zodiac_belt",
    dimBackground: true,
  };
  s4BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_4_b0", s4BeatsRaw[0], {
    checkpoint: "step",
    layerMode: "elements",
    clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 },
    tropicalWedges: domElemWedges,
  });
  if (s2RxStage) {
    s4BeatsRaw[1].stage = { ...s2RxStage };
  }
  s4BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_4_b1", s4BeatsRaw[1], {
    checkpoint: null,
    layerMode: isTopRx ? "retrograde" : (topAspectBeam ? "dual_transit" : "birth"),
    observationIso: obsIso,
    rotateToLons: topAspectBeam ? [topTransitLon, topNatalLon] : [sunSign.eclLonDeg, moonSign.eclLonDeg],
    clutterDim: isTopRx
      ? { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 }
      : { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
    spotlight: topAspectBeam
      ? { focusedTransitName: topPlanet, focusedNatalLabel: `Natal ${topNatalBody}`, focusedNatalBodies: [topNatalBody] }
      : { focusedNatalBodies: ["Sun", "Moon"] },
    tropicalWedges: topAspectBeam ? topWedges : [sunWedgeIn, moonWedgeIn],
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });

  const step4 = {
    clipId: "daily_leda_4",
    estSec: step4Sec,
    title: `${owner.possessiveTitle} DAILY TAKEAWAY · ${todayUpper}`,
    caption: step4Script,
    narrationScript: step4Script,
    diagramKind: "natal_card",
    focusHint: "daily_takeaway",
    legend: [
      { key: "natal_diamond", icon: "diamond_gold", label: `${domElem.element} Lead`, meaning: `${domElem.count} placements · ${sunSign.name} Sun`, color: "gold" },
      { key: "beam", icon: "transit_beam", label: "Today’s Focus", meaning: `${topPlanet} · ${topVibeSafe}`, color: "cyan" },
    ],
    beats: s4BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.DAILY_LEDA,
      clipId: "daily_leda_4",
    }),
  };

  const dailySteps = [step1, step2, step3, step4];
  const dailyLesson = {
    id: `daily_leda_${dateBucket}`,
    mode: LEDA_SESSION_MODES.DAILY_LEDA,
    label: "DAILY LEDA",
    shortTitle: "DAILY · YOUR SKY",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: dateBucket,
    timeUnknown: prof.timeUnknown,
    chartFacts: buildLessonChartFacts({
      natalChart,
      timeUnknown: prof.timeUnknown,
      displayName: owner.name,
      steps: dailySteps,
      truthSnapshot,
      skyState,
      dateStr: dateBucket,
      observationIso: truthSnapshot?.observation?.isoUtc || null,
    }),
    headlineTransit: {
      transitPlanet: topPlanet,
      natalBodyName: topNatalBody,
      aspectName: topAspectNameSafe,
      angleDeg: topAngle,
      orbDeg: topOrb,
      source: topHit.fromReadingsEngine
        ? "readings_engine"
        : (hasExplicitBrief ? "daily_brief" : (topHit.fromTruthSnapshot ? "truth_snapshot" : "quiet_sky")),
    },
    steps: dailySteps,
  };

  attachChartFactsToSteps(dailySteps, dailyLesson.chartFacts);
  verifyLessonDirectives(dailyLesson, truthSnapshot, { displayName: owner.name, catalogs });
  return dailyLesson;
}

// ---------------------------------------------------------------------------
// 4. Monthly Leda Compiler (4-Step Time-Traveling 30-Day Outlook)
// ---------------------------------------------------------------------------

/**
 * Compile a 4-step Monthly Leda Outlook from the user's real 30-day outlook
 * (`outlook.alerts`, stations, retrogrades, lunations, and peak personal transits).
 * Uses verified `beat.realDate` objects so the V1 Guided Instrument Engine
 * literally time-travels the 3D star map to each key date of their month!
 */
export function buildMonthlyLedaLesson({
  birthProfile,
  natalChart: providedChart,
  outlook,
  nowDateStr,
  nowTimeStr = null,
  skyState = null,
  observerLocation = null,
  displayName,
  catalogs = null,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart, catalogs);
  const {
    dateBucket,
    obsInput,
    obsLat,
    obsLon,
    obsIanaTz,
    obsTzOffsetStr,
  } = resolveObservationContext({
    nowDateStr,
    nowTimeStr,
    observerLocation,
    skyState,
    birthProfile: prof,
    defaultLocalTime: "18:00:00",
  });
  const startJdUtc = dateToJdUtc(dateBucket, "18:00:00", "+00:00");
  const rangeDays = Number(outlook?.rangeDays) > 7 ? Math.min(45, Number(outlook.rangeDays)) : 30;
  const endDateStr = jdUtcToIsoDateStr(startJdUtc + rangeDays);
  const owner = makeOwnerTokens(displayName);
  const signature = computeAnonymousChartSignature(prof);

  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: obsInput,
    latDeg: obsLat,
    lonDeg: obsLon,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const makeMonthlyDirective = (beatId, beatObj, extra = {}) =>
    buildSceneDirectiveBeat(
      {
        beatId,
        checkpoint: extra.checkpoint ?? null,
        layerMode: extra.layerMode ?? "intro",
        camera: beatObj.camera,
        observationIso: extra.observationIso ?? (beatObj.realDate?.iso || null),
        isFutureRealDate: extra.isFutureRealDate !== false,
        rotateToLons: extra.rotateToLons ?? [],
        clutterDim: extra.clutterDim ?? { dimBackgroundStars: false, veilMode: "off", starDimFactor: 1.0 },
        spotlight: extra.spotlight ?? {},
        tropicalWedges: extra.tropicalWedges ?? [],
        iauConstellations: extra.iauConstellations ?? [],
        iauBodyRefs: extra.iauBodyRefs ?? [],
        aspectBeam: extra.aspectBeam ?? null,
        skipLiveAspectAudit: true,
        chalk: beatObj.chalk,
        formula: beatObj.formula,
        spokenText: extra.spokenText || "",
        truthClaims: extra.truthClaims ?? [],
        displayName: owner.name,
      },
      truthSnapshot,
      { catalogs, displayName: owner.name }
    );

  const sunSign = natalChart.sunSign;
  const moonSign = natalChart.moonSign;
  const risingSign = natalChart.risingSign;
  const startUpper = formatDateUpper(dateBucket);
  const endUpper = formatDateUpper(endDateStr);
  const startSpoken = formatDateSpoken(dateBucket);

  const alerts = Array.isArray(outlook)
    ? outlook
    : Array.isArray(outlook?.alerts)
      ? outlook.alerts
      : scanOutlookAlerts(startJdUtc, rangeDays, null, natalChart);

  const hasExplicitPeakTransits = Array.isArray(outlook?.peakTransits);
  const peakTransit = hasExplicitPeakTransits
    ? (outlook.peakTransits[0] || null)
    : (findMonthlyPeakTransit(startJdUtc, rangeDays, natalChart, prof.timeUnknown, {
        birthProfile: prof,
        latDeg: obsLat,
        lonDeg: obsLon,
        tzOffsetStr: obsTzOffsetStr,
        ianaTz: obsIanaTz,
        catalogs,
      }) || null);
  const hasPeakTransit = Boolean(peakTransit);
  const lunation = outlook?.lunations?.[0] || findMonthlyKeyLunation(startJdUtc, rangeDays, natalChart, prof.timeUnknown, {
    catalogs,
    tzOffsetStr: obsTzOffsetStr,
    ianaTz: obsIanaTz,
  });

  // Choose most significant retrograde/station alert in the 30-day window (prefer station_retrograde/station_direct over active)
  const stationAlert = alerts.find((a) => a.type === "station_retrograde" || a.type === "station_direct") || null;
  const activeRxAlert = alerts.find((a) => a.type === "retrograde_active") || null;
  const chosenAlert = stationAlert || activeRxAlert || null;

  // ---- STEP 1: 30-Day Sky Horizon ----
  const startSunLon = computeBodyEclipticLonDeg("Sun", startJdUtc + deltaTDaysAt(startJdUtc));
  const startSunZod = eclipticLonToZodiac(startSunLon);
  const horizonChartNote = prof.timeUnknown
    ? `anchored to your ${sunSign.name} Sun and ${moonSign.name} Moon (Noon chart)`
    : `anchored to your ${sunSign.name} Sun, ${moonSign.name} Moon, and ${risingSign.name} Rising`;

  const m1Script = [
    `${owner.greeting} — here is your 30-day Monthly Leda Outlook starting ${startSpoken}, ${horizonChartNote}.`,
    hasPeakTransit
      ? `Over the next month, the Sun glides through ${startSunZod.name} while we jump your live star map forward to three key dates: your peak personal transit on ${formatDateSpoken(peakTransit.isoDate)}, ${chosenAlert ? `${chosenAlert.planet} shifting gears on ${formatDateSpoken(jdUtcToIsoDateStr(chosenAlert.jdUtc))}` : "the slower outer-planet tide shaping your chapter"}, and the ${lunation.kind} in ${lunation.sign} on ${formatDateSpoken(lunation.isoDate)}.`
      : `Over the next month, the Sun glides through ${startSunZod.name} across a calm, wide-open personal transit window with no exact major hits on this 30-day scan — letting us spotlight ${chosenAlert ? `${chosenAlert.planet} shifting gears on ${formatDateSpoken(jdUtcToIsoDateStr(chosenAlert.jdUtc))}` : "the slower outer-planet tide shaping your chapter"} and the ${lunation.kind} in ${lunation.sign} on ${formatDateSpoken(lunation.isoDate)}.`,
  ].join(" ");
  const m1Sec = estimateNarrationSec(m1Script);

  const startSunArcRaw = shortestArcDeg(startSunLon, sunSign.eclLonDeg);
  const startSunArcDeg = startSunArcRaw !== null ? Number(startSunArcRaw.toFixed(1)) : null;
  const m1BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: owner.greeting,
      legendKey: "natal_diamond",
      chalk: `${owner.possessiveTitle} 30-day roadmap: ${startUpper} through ${endUpper}`,
      formula: `MONTHLY OUTLOOK · ${startUpper} → ${endUpper}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ MONTH START · ${startUpper}`,
        badge: `30-DAY OUTLOOK · ${startUpper}`,
      },
      portal: { kind: "off" },
      realDate: {
        iso: `${dateBucket}T18:00:00Z`,
        dateLabel: startUpper,
        liveBody: "Sun",
        natalLon: sunSign.eclLonDeg,
        aspectAngle: startSunArcDeg,
        aspectName: "Solar Arc",
        isStationEvent: true,
        accent: "gold",
        chartOwnerLabel: owner.ownerHeader,
        headline: `MONTH START · ${startUpper}`,
        subline: `Sun in ${startSunZod.name} · 30-day window opens for ${owner.possessive} chart`,
        natalLabel: `◆ ${owner.possessiveTitle} SUN · ${sunSign.name.toUpperCase()}`,
        natalShort: `${sunSign.name} Sun`,
        natalSub: `Birth Sky${!prof.timeUnknown ? ` · House ${sunSign.house}` : " · Noon Chart"}`,
        liveLabel: `◎ LIVE SUN · ${startSunZod.name.toUpperCase()}`,
        liveSub: `Window start · ${startUpper}`,
      },
    },
    {
      _weight: 1.25,
      anchorPhrase: "Over the next month",
      legendKey: "live_planet",
      chalk: hasPeakTransit
        ? `Key dates ahead: ${formatDateUpper(peakTransit.isoDate)} (${peakTransit.transitPlanet}) · ${formatDateUpper(lunation.isoDate)} (${lunation.kind})`
        : `Key dates ahead: Calm transit window · ${formatDateUpper(lunation.isoDate)} (${lunation.kind})`,
      formula: hasPeakTransit
        ? `KEY DATES · ${formatDateUpper(peakTransit.isoDate)} & ${formatDateUpper(lunation.isoDate)}`
        : `KEY DATES · QUIET TRANSIT MONTH & ${formatDateUpper(lunation.isoDate)}`,
      camera: { zoom: 1.15, focus: "live_planets", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "tonight",
        activeLayer: "live",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ 30-DAY WINDOW · ${startUpper}`,
        badge: `TIME-TRAVEL READY · 30 DAYS`,
      },
      portal: { kind: "off" },
    },
  ], m1Sec, m1Script);

  m1BeatsRaw[0].sceneDirective = makeMonthlyDirective("monthly_leda_1_b0", m1BeatsRaw[0], {
    checkpoint: "chapter",
    layerMode: "intro",
    observationIso: `${dateBucket}T18:00:00Z`,
    rotateToLons: [startSunLon, sunSign.eclLonDeg],
    tropicalWedges: [
      { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.45 },
      { eclLonDeg: startSunLon, signName: startSunZod.name, tone: "cyan", alpha: 0.4 },
    ],
    iauBodyRefs: [{ body: "Sun", isNatal: true }],
    truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sunSign.name }],
  });
  m1BeatsRaw[1].sceneDirective = makeMonthlyDirective("monthly_leda_1_b1", m1BeatsRaw[1], {
    checkpoint: null,
    layerMode: "live",
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: { focusedTransitNames: [hasPeakTransit ? peakTransit.transitPlanet : "Sun", "Moon", "Sun"], showEclipticTrack: true },
    tropicalWedges: hasPeakTransit
      ? [{ eclLonDeg: peakTransit.transitLonDeg, signName: peakTransit.transitSign, tone: "cyan", alpha: 0.4 }]
      : [{ eclLonDeg: startSunLon, signName: startSunZod.name, tone: "cyan", alpha: 0.4 }],
  });

  const step1 = {
    clipId: "monthly_leda_1",
    estSec: m1Sec,
    title: `30-DAY SKY HORIZON · ${startUpper} – ${endUpper}`,
    caption: m1Script,
    narrationScript: m1Script,
    diagramKind: "natal_card",
    focusHint: "monthly_overview",
    legend: [
      { key: "natal_diamond", icon: "diamond_gold", label: "Your Chart", meaning: `${sunSign.name} Sun · ${moonSign.name} Moon`, color: "gold" },
      { key: "live_planet", icon: "cyan_beacon", label: "30-Day Window", meaning: `${startUpper} → ${endUpper}`, color: "cyan" },
    ],
    beats: m1BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_1",
    }),
  };

  // ---- STEP 2: Peak Personal Transit Window (Real-Date Jump!) OR Honest Quiet-Month Summary ----
  const midMonthJdUtc = startJdUtc + 12;
  const midMonthIsoDate = jdUtcToIsoDateStr(midMonthJdUtc);
  const midSunLon = computeBodyEclipticLonDeg("Sun", midMonthJdUtc + deltaTDaysAt(midMonthJdUtc));
  const midSunZod = eclipticLonToZodiac(midSunLon);
  const peakAspect = hasPeakTransit ? getAspectMeta(peakTransit.aspectName) : null;
  const peakRole = getPlanetRole(hasPeakTransit ? peakTransit.transitPlanet : "Sun");
  const peakDateUpper = formatDateUpper(hasPeakTransit ? peakTransit.isoDate : midMonthIsoDate);
  const peakDateSpoken = formatDateSpoken(hasPeakTransit ? peakTransit.isoDate : midMonthIsoDate);
  const peakOrbVal = hasPeakTransit ? toFiniteNumberOrNull(peakTransit.orbDeg) : null;
  const peakOrbStr = peakOrbVal !== null ? `${peakOrbVal.toFixed(1)}\u00b0` : "—";
  const peakHouseClause = hasPeakTransit && !prof.timeUnknown && peakTransit.natalHouse
    ? ` in your House ${peakTransit.natalHouse} zone of ${getHouseTheme(peakTransit.natalHouse)}`
    : "";

  const m2Script = hasPeakTransit
    ? [
        `Jump your star map forward to ${peakDateSpoken} — your standout personal transit of the month.`,
        `Live ${peakTransit.transitPlanet} in ${peakTransit.transitSign} locks into a ${peakAspect.angleDeg}-degree ${peakAspect.name} with your natal ${peakTransit.natalBodyName} in ${peakTransit.natalSign}${peakHouseClause}, tightening to ${peakOrbStr}.`,
        `Because ${peakTransit.transitPlanet} carries ${peakRole.domain}, this ${peakAspect.name} ${peakAspect.plainMeaning}. Mark that week to ${peakAspect.actionCue}.`,
      ].join(" ")
    : [
        `Jump your star map forward to ${peakDateSpoken} — this 30-day scan brings a genuinely quiet personal transit sky with no exact major aspects locking onto your natal chart.`,
        `Live Sun glides smoothly through ${midSunZod.name} without heavy aspect pressure, giving you open space to steer your own priorities.`,
        `Use this clear stretch to consolidate ongoing projects at your own steady rhythm before the next major alignment arrives.`,
      ].join(" ");
  const m2Sec = estimateNarrationSec(m2Script);

  const peakCompassAsp = hasPeakTransit
    ? COMPASS_ASPECTS.find((a) => a.name.toLowerCase() === peakAspect.name.toLowerCase())
    : null;
  const peakDelta = hasPeakTransit
    ? computeEclipticDeltaDeg(peakTransit.transitLonDeg, peakTransit.natalLonDeg)
    : null;
  const peakWithinOrb = Boolean(
    hasPeakTransit &&
    peakCompassAsp &&
    peakDelta !== null &&
    Math.abs(peakDelta - peakCompassAsp.angle) <= peakCompassAsp.maxOrb + 0.05
  );
  const peakAspectBeam = peakWithinOrb
    ? {
        fromBody: peakTransit.transitPlanet,
        fromLonDeg: peakTransit.transitLonDeg,
        fromSign: peakTransit.transitSign,
        toNatalBody: peakTransit.natalBodyName,
        toLonDeg: peakTransit.natalLonDeg,
        toSign: peakTransit.natalSign,
        aspectName: peakAspect.name,
        angleDeg: peakAspect.angleDeg,
        orbDeg: peakOrbVal ?? Math.abs(peakDelta - peakCompassAsp.angle),
        directionality: "Exact",
      }
    : null;
  const peakObsIso = hasPeakTransit
    ? (peakTransit.iso || `${peakTransit.isoDate}T18:00:00Z`)
    : `${midMonthIsoDate}T18:00:00Z`;
  const peakWedges = hasPeakTransit
    ? [
        { eclLonDeg: peakTransit.transitLonDeg, signName: peakTransit.transitSign, tone: "cyan", alpha: 0.45 },
        { eclLonDeg: peakTransit.natalLonDeg, signName: peakTransit.natalSign, tone: "gold", alpha: 0.45 },
      ]
    : [
        { eclLonDeg: midSunLon, signName: midSunZod.name, tone: "cyan", alpha: 0.42 },
        { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.42 },
      ];
  const m2Planet = hasPeakTransit ? peakTransit.transitPlanet : "Sun";
  const m2Sign = hasPeakTransit ? peakTransit.transitSign : midSunZod.name;
  const m2Lon = hasPeakTransit ? peakTransit.transitLonDeg : midSunLon;
  const m2NatalBody = hasPeakTransit ? peakTransit.natalBodyName : "Sun";
  const m2NatalSign = hasPeakTransit ? peakTransit.natalSign : sunSign.name;
  const m2NatalLon = hasPeakTransit ? peakTransit.natalLonDeg : sunSign.eclLonDeg;

  const m2BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: "Jump your star map forward",
      legendKey: "peak_aspect",
      chalk: hasPeakTransit
        ? `${peakDateUpper}: Live ${peakTransit.transitPlanet} (${peakTransit.transitSign}) ${peakAspect.angleDeg}\u00b0 ${peakAspect.name} Natal ${peakTransit.natalBodyName}`
        : `${peakDateUpper}: Quiet Transit Month · No exact major aspect in orb on this 30-day scan`,
      formula: hasPeakTransit
        ? `${peakDateUpper} · ${peakTransit.transitPlanet.toUpperCase()} ${peakAspect.symbol} ${peakTransit.natalBodyName.toUpperCase()}`
        : `${peakDateUpper} · QUIET TRANSIT MONTH · OPEN SKY`,
      aspectAngle: hasPeakTransit ? peakAspect.angleDeg : null,
      aspectName: hasPeakTransit ? peakAspect.name : null,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
      collar: hasPeakTransit
        ? {
            mode: "aspect_vernier",
            angleDeg: peakAspect.angleDeg,
            divisor: peakAspect.divisor,
            aspectName: peakAspect.name,
            orbDeg: peakOrbVal !== null ? Number(peakOrbVal.toFixed(2)) : null,
            badge: `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`,
          }
        : {
            mode: "degree_tracker",
            activeBody: "Sun",
            signName: midSunZod.name,
            activeSign: midSunZod.name,
            eclLonDeg: Number(midSunLon.toFixed(2)),
            degEcl: Number(midSunLon.toFixed(2)),
            badge: `${peakDateUpper} · QUIET TRANSIT MONTH`,
          },
      portal: hasPeakTransit
        ? {
            kind: "aspect_hinge",
            storyStage: peakAspect.storyStage,
            fromAngleDeg: peakAspect.angleDeg === 0 ? 30 : Math.max(0, peakAspect.angleDeg - 26),
            angleDeg: peakAspect.angleDeg,
            glideSec: 2.0,
            goldLabel: `◆ NATAL ${peakTransit.natalBodyName.toUpperCase()} · ${peakTransit.natalSign.toUpperCase()}`,
            blueLabel: `◎ ${peakTransit.transitPlanet.toUpperCase()} · ${peakDateUpper}`,
            footTitle: `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`,
            footSub: `${peakOrbStr} orb · ${peakAspect.shortVibe}`,
          }
        : { kind: "off" },
    },
    {
      _weight: 1.35,
      anchorPhrase: hasPeakTransit
        ? `Live ${peakTransit.transitPlanet} in ${peakTransit.transitSign}`
        : `Live Sun glides smoothly through ${midSunZod.name}`,
      legendKey: m2Planet,
      chalk: hasPeakTransit
        ? `REAL SKY · ${peakDateUpper}: Live ${peakTransit.transitPlanet} hits ${owner.possessive} ${peakTransit.natalSign} ${peakTransit.natalBodyName}`
        : `REAL SKY · ${peakDateUpper}: Live Sun in ${midSunZod.name} — calm open sky without tight major pressure`,
      formula: hasPeakTransit
        ? `REAL SKY · ${peakDateUpper} (${peakOrbStr} ORB)`
        : `REAL SKY · ${peakDateUpper} · QUIET SKY`,
      aspectAngle: hasPeakTransit ? peakAspect.angleDeg : null,
      aspectName: hasPeakTransit ? peakAspect.name : null,
      camera: { zoom: 1.45, focus: `planet:${m2Planet}`, easeSec: 1.3 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ REAL SKY · ${peakDateUpper}`,
        badge: hasPeakTransit
          ? `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`
          : `${peakDateUpper} · QUIET TRANSIT SKY`,
      },
      portal: { kind: "off" },
      realDate: {
        iso: peakObsIso,
        dateLabel: peakDateUpper,
        liveBody: m2Planet,
        natalLon: m2NatalLon,
        aspectAngle: hasPeakTransit
          ? peakAspect.angleDeg
          : (() => {
              const rawArc = shortestArcDeg(midSunLon, sunSign.eclLonDeg);
              return rawArc !== null ? Number(rawArc.toFixed(1)) : null;
            })(),
        aspectName: hasPeakTransit ? peakAspect.name : "Quiet Sky",
        orbDeg: hasPeakTransit ? peakOrbVal : null,
        isExactPeak: Boolean(hasPeakTransit && peakTransit?.isExactPeak),
        isStationEvent: !hasPeakTransit,
        accent: hasPeakTransit ? peakAspect.accent : "gold",
        chartOwnerLabel: owner.ownerHeader,
        headline: hasPeakTransit
          ? `${peakDateUpper} · PEAK ${peakAspect.name.toUpperCase()}`
          : `${peakDateUpper} · QUIET TRANSIT MONTH`,
        subline: hasPeakTransit
          ? `Live ${peakTransit.transitPlanet} → ${owner.possessive} ${peakTransit.natalSign} ${peakTransit.natalBodyName}${!prof.timeUnknown && peakTransit.natalHouse ? ` (House ${peakTransit.natalHouse})` : ""}`
          : `No exact major transits in orb · Open pace for ${owner.possessive} chart`,
        natalLabel: `◆ NATAL ${m2NatalBody.toUpperCase()} · ${m2NatalSign.toUpperCase()}`,
        natalShort: `${m2NatalSign} ${m2NatalBody}`,
        natalSub: `Birth Sky${hasPeakTransit && !prof.timeUnknown && peakTransit.natalHouse ? ` · House ${peakTransit.natalHouse}` : ""}`,
        liveLabel: `◎ LIVE ${m2Planet.toUpperCase()} · ${m2Sign.toUpperCase()}`,
        liveSub: hasPeakTransit ? `${peakOrbStr} orb · ${peakDateUpper}` : `Open Sky · ${peakDateUpper}`,
      },
    },
  ], m2Sec, m2Script);

  m2BeatsRaw[0].sceneDirective = makeMonthlyDirective("monthly_leda_2_b0", m2BeatsRaw[0], {
    checkpoint: "step",
    layerMode: hasPeakTransit ? "portal" : "live",
    observationIso: peakObsIso,
    rotateToLons: [m2Lon, m2NatalLon],
    spotlight: { focusedTransitName: m2Planet, focusedNatalLabel: `Natal ${m2NatalBody}` },
    tropicalWedges: peakWedges,
    aspectBeam: peakAspectBeam,
  });
  m2BeatsRaw[1].sceneDirective = makeMonthlyDirective("monthly_leda_2_b1", m2BeatsRaw[1], {
    checkpoint: "midpoint",
    layerMode: hasPeakTransit ? "dual_transit" : "live",
    observationIso: peakObsIso,
    rotateToLons: [m2Lon, m2NatalLon],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: {
      focusedTransitName: m2Planet,
      focusedNatalLabel: `Natal ${m2NatalBody}`,
      focusedNatalBodies: [m2NatalBody],
      showEclipticTrack: true,
    },
    tropicalWedges: peakWedges,
    aspectBeam: peakAspectBeam,
  });

  const step2 = {
    clipId: "monthly_leda_2",
    estSec: m2Sec,
    hasPeakTransit,
    aspectAngle: hasPeakTransit ? peakAspect.angleDeg : null,
    aspectName: hasPeakTransit ? peakAspect.name : null,
    title: hasPeakTransit
      ? `PEAK TRANSIT · ${peakDateUpper} (${peakTransit.transitPlanet.toUpperCase()} ${peakAspect.symbol} ${peakTransit.natalBodyName.toUpperCase()})`
      : `QUIET TRANSIT MONTH · ${peakDateUpper} (OPEN SKY)`,
    caption: m2Script,
    narrationScript: m2Script,
    diagramKind: hasPeakTransit ? "active_transit" : "planet_key",
    focusHint: hasPeakTransit ? "closest_beam" : "live_planets",
    legend: [
      {
        key: "peak_aspect",
        icon: hasPeakTransit ? `aspect_${peakAspect.name}` : "compass_brass",
        label: hasPeakTransit ? `${peakAspect.angleDeg}\u00b0 ${peakAspect.name}` : "Quiet Transit Sky",
        meaning: hasPeakTransit ? `${peakDateUpper} · ${peakOrbStr} orb` : "No exact major aspect in 30d",
        color: hasPeakTransit && peakAspect.accent === "cinnabar" ? "ember" : "gold",
      },
      { key: m2Planet, icon: m2Planet, label: `Live ${m2Planet}`, meaning: `${m2Sign} · ${peakRole.shortWindow}`, color: "cyan" },
    ],
    beats: m2BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_2",
    }),
  };

  // ---- STEP 3: Retrograde, Station, or Slow Outer-Planet Tide (Real-Date Jump!) ----
  const alertJdUtc = toFiniteNumberOrNull(chosenAlert?.jdUtc) ?? (startJdUtc + 15);
  const alertIsoDate = jdUtcToIsoDateStr(alertJdUtc);
  const alertDateUpper = formatDateUpper(alertIsoDate);
  const alertDateSpoken = formatDateSpoken(alertIsoDate);
  const alertBody = (chosenAlert && VALID_PLANET_NAMES.has(chosenAlert.planet)) ? chosenAlert.planet : "Jupiter";
  const alertLon = computeBodyEclipticLonDeg(alertBody, alertJdUtc + deltaTDaysAt(alertJdUtc));
  const alertZod = eclipticLonToZodiac(alertLon);
  const alertSign = chosenAlert?.sign || alertZod.name;
  const alertRole = getPlanetRole(alertBody);
  const alertIsStationRx = chosenAlert?.type === "station_retrograde";
  const alertIsStationDir = chosenAlert?.type === "station_direct";
  const alertIsActiveRx = chosenAlert?.type === "retrograde_active";
  const hasRxEvent = Boolean(alertIsStationRx || alertIsStationDir || alertIsActiveRx);

  const isAlertInferior = alertBody === "Mercury" || alertBody === "Venus";
  const m3Script = alertIsStationRx
    ? [
        `On ${alertDateSpoken}, watch ${alertBody} station retrograde in ${alertSign}.`,
        isAlertInferior
          ? `Remember, planets never truly fly backward — ${alertBody} is simply lapping Earth on the faster inner lane, creating a calm pit stop for ${alertRole.domain}.`
          : `Remember, planets never truly fly backward — Earth is simply passing in the inner lane, creating a calm pit stop for ${alertRole.domain}.`,
        `Use the weeks after ${alertDateSpoken} to revisit drafts, tighten schedules, and polish what you already started.`,
      ].join(" ")
    : alertIsStationDir
      ? [
          `Mark ${alertDateSpoken} on your calendar: ${alertBody} stations direct in ${alertSign}, ending its backward loop and gliding forward again.`,
          `Everything you reviewed around ${alertRole.domain} now gets a green light to move back into steady motion.`,
        ].join(" ")
      : alertIsActiveRx
        ? [
            `Throughout this month, ${alertBody} is gliding retrograde through ${alertSign}, holding a thoughtful pit stop over ${alertRole.domain}.`,
            `Rather than rushing brand-new bets, let ${alertDateSpoken} remind you that quiet revision pays bigger dividends right now.`,
          ].join(" ")
        : [
            `With no major planetary stations flipping direction this month, slow outer giant ${alertBody} sets the steady background tide from ${alertSign} on ${alertDateSpoken}.`,
            `While fast inner planets shift week to week, ${alertBody} moves at ${alertRole.pace}, quietly building long-range momentum around ${alertRole.domain}.`,
          ].join(" ");
  const m3Sec = estimateNarrationSec(m3Script);
  const alertIso = `${alertIsoDate}T18:00:00Z`;
  const alertArcRaw = shortestArcDeg(alertLon, sunSign.eclLonDeg);
  const alertArcDeg = alertArcRaw !== null ? Number(alertArcRaw.toFixed(1)) : null;
  const m3RxStage = hasRxEvent
    ? {
        mode: "retrograde",
        planetName: alertBody,
        signName: alertSign,
        clampPhase: alertIsStationDir ? "station_dir" : "retrograde",
        veilMode: "zodiac_belt",
        dimBackground: true,
      }
    : null;

  const m3BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: alertIsStationRx
        ? `watch ${alertBody} station retrograde`
        : alertIsStationDir
          ? `${alertBody} stations direct`
          : alertIsActiveRx
            ? "Throughout this month"
            : `slow outer giant ${alertBody}`,
      legendKey: alertBody,
      chalk: hasRxEvent
        ? `${alertDateUpper}: ${chosenAlert.title} in ${alertSign} — passing-lane pit stop`
        : `${alertDateUpper}: Slow giant ${alertBody} glides forward through ${alertSign}`,
      formula: `${alertDateUpper} · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.1 },
      collar: hasRxEvent
        ? {
            mode: "degree_tracker",
            activeBody: alertBody,
            signName: alertSign,
            activeSign: alertSign,
            eclLonDeg: Number(alertLon.toFixed(2)),
            degEcl: Number(alertLon.toFixed(2)),
            isRetrograde: !alertIsStationDir,
            motionDir: alertIsStationDir ? "prograde" : "retrograde",
            badge: `${alertDateUpper} · ${alertBody.toUpperCase()} ${alertIsStationDir ? "DIRECT" : "Rx"}`,
          }
        : {
            mode: "pace_compare",
            activeBody: "Jupiter_Saturn",
            activeFocus: "outer",
            badge: `SLOW TIDE · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
          },
      portal: hasRxEvent
        ? {
            kind: "retrograde",
            stepMode: alertIsStationRx ? "station_rx" : (alertIsStationDir ? "station_dir" : "overtake"),
            planetName: alertBody,
            signName: alertSign,
            isInferiorPlanet: /^(mercury|venus)$/i.test(String(alertBody || "")),
          }
        : { kind: "planetary_pace", focus: "outer" },
      ...(m3RxStage ? { stage: { ...m3RxStage } } : {}),
    },
    {
      _weight: 1.25,
      anchorPhrase: alertIsStationRx
        ? "Use the weeks after"
        : alertIsStationDir
          ? "Everything you reviewed"
          : alertIsActiveRx
            ? "Rather than rushing"
            : "While fast inner planets",
      legendKey: "pace",
      chalk: `REAL SKY · ${alertDateUpper}: ${alertBody} at ${formatWholeDeg(alertLon)} ${alertSign} (${alertRole.drive})`,
      formula: `REAL SKY · ${alertDateUpper} · ${alertBody.toUpperCase()} ${formatWholeDeg(alertLon)} ${alertSign.toUpperCase()}`,
      camera: { zoom: hasRxEvent ? 1.0 : 1.42, focus: hasRxEvent ? "center" : `planet:${alertBody}`, easeSec: 1.25 },
      collar: {
        mode: "degree_tracker",
        activeBody: alertBody,
        signName: alertSign,
        activeSign: alertSign,
        eclLonDeg: Number(alertLon.toFixed(2)),
        degEcl: Number(alertLon.toFixed(2)),
        isRetrograde: hasRxEvent && !alertIsStationDir,
        motionDir: (hasRxEvent && !alertIsStationDir) ? "retrograde" : "prograde",
        badge: `${alertDateUpper} · ${alertBody.toUpperCase()} ${alertSign.toUpperCase()}`,
      },
      portal: { kind: "off" },
      ...(m3RxStage ? { stage: { ...m3RxStage } } : {}),
      realDate: {
        iso: alertIso,
        dateLabel: alertDateUpper,
        liveBody: alertBody,
        natalLon: sunSign.eclLonDeg,
        aspectAngle: hasRxEvent ? 0 : alertArcDeg,
        aspectName: hasRxEvent ? (alertIsStationDir ? "Direct" : "Retrograde") : "Direct",
        isStationEvent: true,
        accent: hasRxEvent ? "cinnabar" : "gold",
        chartOwnerLabel: owner.ownerHeader,
        headline: `${alertDateUpper} · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
        subline: hasRxEvent ? `${chosenAlert.title} · Refine & polish` : `Long-range ${alertRole.drive.toLowerCase()} tide`,
        natalLabel: `◆ ${owner.possessiveTitle} SUN · ${sunSign.name.toUpperCase()}`,
        natalShort: `${sunSign.name} Sun`,
        natalSub: `Birth Sky`,
        liveLabel: `◎ LIVE ${alertBody.toUpperCase()} · ${alertSign.toUpperCase()}`,
        liveSub: `${alertDateUpper} · ${alertRole.shortWindow}`,
      },
    },
  ], m3Sec, m3Script);

  const alertWedge = { eclLonDeg: alertLon, signName: alertSign, tone: "cyan", alpha: 0.45 };
  m3BeatsRaw[0].sceneDirective = makeMonthlyDirective("monthly_leda_3_b0", m3BeatsRaw[0], {
    checkpoint: "step",
    layerMode: hasRxEvent ? "retrograde" : "portal",
    observationIso: alertIso,
    rotateToLons: [alertLon],
    clutterDim: hasRxEvent
      ? { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 }
      : { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
    spotlight: { focusedTransitName: alertBody, focusedTransitNames: hasRxEvent ? [alertBody] : [alertBody, "Jupiter", "Saturn"] },
    tropicalWedges: [alertWedge],
  });
  m3BeatsRaw[1].sceneDirective = makeMonthlyDirective("monthly_leda_3_b1", m3BeatsRaw[1], {
    checkpoint: null,
    layerMode: hasRxEvent ? "retrograde" : "live",
    observationIso: alertIso,
    rotateToLons: [alertLon],
    clutterDim: { dimBackgroundStars: true, veilMode: hasRxEvent ? "zodiac_belt" : "spotlight", starDimFactor: 0.35 },
    spotlight: { focusedTransitName: alertBody, showEclipticTrack: true },
    tropicalWedges: [alertWedge],
  });

  const step3 = {
    clipId: "monthly_leda_3",
    estSec: m3Sec,
    rxPhase: alertIsStationRx ? "station_rx" : alertIsStationDir ? "station_dir" : alertIsActiveRx ? "retrograde" : "prograde",
    title: hasRxEvent
      ? `${alertBody.toUpperCase()} ${alertIsStationDir ? "STATIONS DIRECT" : "RETROGRADE SHIFT"} · ${alertDateUpper}`
      : `OUTER-PLANET TIDE · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
    caption: m3Script,
    narrationScript: m3Script,
    diagramKind: hasRxEvent ? "retrograde_orbit" : "rhythm_compare",
    focusHint: hasRxEvent ? "retrograde_station" : "pace_compare",
    legend: [
      {
        key: alertBody,
        icon: hasRxEvent ? "rx_loop" : alertBody,
        label: hasRxEvent ? `${alertBody} \u211E` : `Slow ${alertBody}`,
        meaning: `${alertDateUpper} · ${alertSign}`,
        color: hasRxEvent ? "ember" : "gold",
      },
      {
        key: "pace",
        icon: "prograde_arc",
        label: alertIsStationDir ? "Forward Motion" : "Monthly Tide",
        meaning: alertRole.drive,
        color: "cyan",
      },
    ],
    beats: m3BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_3",
    }),
  };

  // ---- STEP 4: Lunar Reset & Closing Monthly Compass (Real-Date Jump!) ----
  const lunDateUpper = formatDateUpper(lunation.isoDate);
  const lunDateSpoken = formatDateSpoken(lunation.isoDate);
  const lunStyle = getSignStyle(lunation.sign);
  const lunHouseClause = !prof.timeUnknown && lunation.house
    ? ` inside your House ${lunation.house} zone of ${getHouseTheme(lunation.house)}`
    : "";
  const isFullMoon = lunation.kind === "Full Moon";
  const lunPhaseLabel = lunation.kind || "Monthly";

  const m4Script = [
    `Finally, jump to ${lunDateSpoken} for the month’s headline ${lunation.kind} in ${lunation.sign}${lunHouseClause}.`,
    isFullMoon
      ? `A Full Moon brings clarity and culmination, lighting up ${lunation.sign}’s ${lunStyle.phrase} style so you can celebrate progress and release what feels heavy.`
      : `A New Moon resets the monthly slate in ${lunation.sign}’s ${lunStyle.phrase} style — a clean moment to plant one fresh intention.`,
    hasPeakTransit
      ? `Keep these dates in your pocket: ${peakDateUpper} for your peak transit, and ${lunDateUpper} for your lunar reset. Your sky is ready whenever you want to time-travel ahead.`
      : `Keep ${lunDateUpper} in your pocket for your ${lunPhaseLabel} lunar reset. Your sky is ready whenever you want to time-travel ahead.`,
  ].join(" ");
  const m4Sec = estimateNarrationSec(m4Script);

  const lunObsIso = lunation.iso || `${lunation.isoDate}T18:00:00Z`;
  const m4BeatsRaw = buildTimedBeats([
    {
      _weight: 1.2,
      anchorPhrase: "Finally, jump to",
      legendKey: "Moon",
      chalk: `REAL SKY · ${lunDateUpper}: ${lunation.kind} at ${formatWholeDeg(lunation.moonLon)} ${lunation.sign}${!prof.timeUnknown && lunation.house ? ` (House ${lunation.house})` : ""}`,
      formula: `${lunDateUpper} · ${lunation.kind.toUpperCase()} IN ${lunation.sign.toUpperCase()}`,
      camera: { zoom: 1.38, focus: "moon", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ ${lunation.kind.toUpperCase()} · ${lunDateUpper}`,
        badge: `${lunDateUpper} · ${lunation.kind.toUpperCase()}`,
      },
      portal: { kind: "off" },
      realDate: {
        iso: lunObsIso,
        dateLabel: lunDateUpper,
        liveBody: "Moon",
        natalLon: moonSign.eclLonDeg,
        aspectAngle: isFullMoon ? 180 : 0,
        aspectName: lunation.kind,
        isStationEvent: true,
        accent: "cyan",
        chartOwnerLabel: owner.ownerHeader,
        headline: `${lunDateUpper} · ${lunation.kind.toUpperCase()} IN ${lunation.sign.toUpperCase()}`,
        subline: !prof.timeUnknown && lunation.house
          ? `House ${lunation.house} (${getHouseTheme(lunation.house)}) · ${isFullMoon ? "Clarity & release" : "Fresh monthly reset"}`
          : `${lunStyle.style} · ${isFullMoon ? "Clarity & release" : "Fresh monthly reset"}`,
        natalLabel: `◆ ${owner.possessiveTitle} MOON · ${moonSign.name.toUpperCase()}`,
        natalShort: `${moonSign.name} Moon`,
        natalSub: `Birth Sky`,
        liveLabel: `◎ ${lunation.kind.toUpperCase()} · ${lunation.sign.toUpperCase()}`,
        liveSub: `${lunDateUpper}`,
      },
    },
    {
      _weight: 1.0,
      anchorPhrase: hasPeakTransit ? "Keep these dates in your pocket" : `Keep ${lunDateUpper} in your pocket`,
      legendKey: "natal_diamond",
      chalk: hasPeakTransit
        ? `Monthly takeaway: ${peakDateUpper} (${peakTransit.transitPlanet}) + ${lunDateUpper} (${lunation.kind})`
        : `Monthly takeaway: Quiet transit month + ${lunDateUpper} (${lunation.kind})`,
      formula: `30-DAY COMPASS COMPLETE · ${startUpper}–${endUpper}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.chartLabel}`,
        liveLabel: `◎ ${lunDateUpper} · MONTHLY CLOSE`,
        badge: `MONTHLY OUTLOOK COMPLETE`,
      },
      portal: { kind: "off" },
    },
  ], m4Sec, m4Script);

  m4BeatsRaw[0].sceneDirective = makeMonthlyDirective("monthly_leda_4_b0", m4BeatsRaw[0], {
    checkpoint: "step",
    layerMode: "live",
    observationIso: lunObsIso,
    rotateToLons: [lunation.moonLon],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
    spotlight: { focusedTransitName: "Moon", showEclipticTrack: true },
    tropicalWedges: [{ eclLonDeg: lunation.moonLon, signName: lunation.sign, tone: "cyan", alpha: 0.45 }],
  });
  m4BeatsRaw[1].sceneDirective = makeMonthlyDirective("monthly_leda_4_b1", m4BeatsRaw[1], {
    checkpoint: null,
    layerMode: "birth",
    rotateToLons: [sunSign.eclLonDeg, moonSign.eclLonDeg],
    spotlight: { focusedNatalBodies: ["Sun", "Moon"] },
    tropicalWedges: [
      { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.45 },
      { eclLonDeg: moonSign.eclLonDeg, signName: moonSign.name, tone: "gold", alpha: 0.4 },
    ],
  });

  const step4 = {
    clipId: "monthly_leda_4",
    estSec: m4Sec,
    title: `${lunation.kind.toUpperCase()} IN ${lunation.sign.toUpperCase()} · ${lunDateUpper}`,
    caption: m4Script,
    narrationScript: m4Script,
    diagramKind: "rhythm_compare",
    focusHint: "monthly_lunation",
    legend: [
      { key: "Moon", icon: "Moon", label: lunation.kind, meaning: `${lunDateUpper} · ${lunation.sign}`, color: "cyan" },
      { key: "natal_diamond", icon: "diamond_gold", label: "Monthly Compass", meaning: !prof.timeUnknown && lunation.house ? `House ${lunation.house} · ${getHouseTheme(lunation.house)}` : `${sunSign.name} Sun anchor`, color: "gold" },
    ],
    beats: m4BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_4",
    }),
  };

  const monthlySteps = [step1, step2, step3, step4];
  const monthlyLesson = {
    id: `monthly_leda_${dateBucket}`,
    mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
    label: "MONTHLY LEDA",
    shortTitle: "MONTHLY · 30 DAYS",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: dateBucket,
    rangeDays,
    hasPeakTransit,
    timeUnknown: prof.timeUnknown,
    chartFacts: buildLessonChartFacts({
      natalChart,
      timeUnknown: prof.timeUnknown,
      displayName: owner.name,
      steps: monthlySteps,
      truthSnapshot,
      skyState,
      dateStr: dateBucket,
      observationIso: truthSnapshot?.observation?.isoUtc || null,
    }),
    steps: monthlySteps,
  };

  attachChartFactsToSteps(monthlySteps, monthlyLesson.chartFacts);
  verifyLessonDirectives(monthlyLesson, truthSnapshot, { displayName: owner.name, catalogs });
  return monthlyLesson;
}

// ---------------------------------------------------------------------------
// 5. Natal Intro Compiler (3-Step Personal Birth Sky Blueprint)
// ---------------------------------------------------------------------------

/**
 * Compile a 3-step Personalized Natal Blueprint walkthrough highlighting the
 * user's own Sun, Moon, Rising/Houses (or Noon-chart note), and Dominant Element.
 */
export function buildNatalIntroLesson({
  birthProfile,
  natalChart: providedChart,
  nowDateStr,
  nowTimeStr = null,
  skyState = null,
  observerLocation = null,
  displayName,
  catalogs = null,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart, catalogs);
  const {
    dateBucket,
    obsInput,
    obsLat,
    obsLon,
    obsTzOffsetStr,
  } = resolveObservationContext({
    nowDateStr,
    nowTimeStr,
    observerLocation,
    skyState,
    birthProfile: prof,
    defaultLocalTime: "12:00:00",
  });
  const owner = makeOwnerTokens(displayName);
  const signature = computeAnonymousChartSignature(prof);

  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: obsInput,
    latDeg: obsLat,
    lonDeg: obsLon,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const makeNatalDirective = (beatId, beatObj, extra = {}) =>
    buildSceneDirectiveBeat(
      {
        beatId,
        checkpoint: extra.checkpoint ?? null,
        layerMode: extra.layerMode ?? "birth",
        camera: beatObj.camera,
        rotateToLons: extra.rotateToLons ?? [],
        clutterDim: extra.clutterDim ?? { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 },
        spotlight: extra.spotlight ?? {},
        tropicalWedges: extra.tropicalWedges ?? [],
        iauConstellations: extra.iauConstellations ?? [],
        iauBodyRefs: extra.iauBodyRefs ?? [],
        chalk: beatObj.chalk,
        formula: beatObj.formula,
        spokenText: extra.spokenText || "",
        truthClaims: extra.truthClaims ?? [],
        displayName: owner.name,
      },
      truthSnapshot,
      { catalogs, displayName: owner.name }
    );

  const sunSign = natalChart.sunSign;
  const moonSign = natalChart.moonSign;
  const risingSign = natalChart.risingSign;
  const sunStyle = getSignStyle(sunSign.name);
  const moonStyle = getSignStyle(moonSign.name);
  const risingStyle = risingSign?.name ? getSignStyle(risingSign.name) : null;
  const domElem = getDominantElement(natalChart, prof.timeUnknown);

  const n1Script = [
    `${owner.greeting} — let’s read your personal birth sky blueprint.`,
    `Your Sun sits at ${formatWholeDeg(sunSign)} ${sunSign.name}, giving your core self ${/^[AEIOU]/i.test(sunStyle.phrase) ? "an" : "a"} ${sunStyle.phrase} signature.`,
    `Your Moon rests in ${moonSign.name}, guiding your inner rhythm to feel ${moonStyle.phrase}.`,
  ].join(" ");
  const n1Sec = estimateNarrationSec(n1Script);

  const n2Script = prof.timeUnknown
    ? [
        `Because your exact birth time is not filled in yet, Pathfindr anchors your chart cleanly to a Noon chart.`,
        `Your ${sunSign.name} Sun and ${moonSign.name} Moon are already locked in — and whenever you find your birth minute, enter it to rotate the Eastern horizon and reveal your Rising sign and twelve Houses.`,
      ].join(" ")
    : [
        `At your exact birth minute, ${formatWholeDeg(risingSign)} ${risingSign.name} stood on the Eastern horizon as your Rising sign — lending ${/^[AEIOU]/i.test(risingStyle.phrase) ? "an" : "a"} ${risingStyle.phrase} presence.`,
        `That locks all twelve Houses around your wheel, placing your ${sunSign.name} Sun in House ${sunSign.house} (${getHouseTheme(sunSign.house)}) and your ${moonSign.name} Moon in House ${moonSign.house} (${getHouseTheme(moonSign.house)}).`,
      ].join(" ");
  const n2Sec = estimateNarrationSec(n2Script);

  const n3Script = [
    `Zooming out across your full birth wheel, ${domElem.element} is your strongest element with ${domElem.count} placements — fueling ${domElem.trait}.`,
    `Whenever live planets glide overhead in today’s live sky, they light up this exact personal blueprint.`,
  ].join(" ");
  const n3Sec = estimateNarrationSec(n3Script);

  const nSunWedge = { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.45 };
  const nMoonWedge = { eclLonDeg: moonSign.eclLonDeg, signName: moonSign.name, tone: "gold", alpha: 0.42 };

  const n1BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: owner.greeting,
      legendKey: "Sun",
      chalk: `${owner.possessiveTitle} Sun in ${sunSign.name} (${formatWholeDeg(sunSign)}) — ${sunStyle.phrase}`,
      formula: `SUN [CORE SELF] × ${sunSign.name.toUpperCase()} [${sunStyle.style}]`,
      camera: { zoom: 1.48, focus: `sign_slice:${sunSign.name}`, easeSec: 1.25 },
      collar: {
        mode: "degree_tracker",
        activeBody: "Sun",
        signName: sunSign.name,
        activeSign: sunSign.name,
        eclLonDeg: Number(sunSign.eclLonDeg.toFixed(2)),
        degEcl: Number(sunSign.eclLonDeg.toFixed(2)),
        badge: `NATAL SUN · ${formatWholeDeg(sunSign)} ${sunSign.name.toUpperCase()}`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      anchorPhrase: `Your Moon rests in ${moonSign.name}`,
      legendKey: "Moon",
      chalk: `${owner.possessiveTitle} Moon in ${moonSign.name} (${formatWholeDeg(moonSign)}) — ${moonStyle.phrase}`,
      formula: `MOON [MOOD] × ${moonSign.name.toUpperCase()} [${moonStyle.style}]`,
      camera: { zoom: 1.48, focus: `sign_slice:${moonSign.name}`, easeSec: 1.25 },
      collar: {
        mode: "degree_tracker",
        activeBody: "Moon",
        signName: moonSign.name,
        activeSign: moonSign.name,
        eclLonDeg: Number(moonSign.eclLonDeg.toFixed(2)),
        degEcl: Number(moonSign.eclLonDeg.toFixed(2)),
        badge: `NATAL MOON · ${formatWholeDeg(moonSign)} ${moonSign.name.toUpperCase()}`,
      },
      portal: { kind: "off" },
    },
  ], n1Sec, n1Script);

  n1BeatsRaw[0].sceneDirective = makeNatalDirective("natal_intro_1_b0", n1BeatsRaw[0], {
    checkpoint: "chapter",
    layerMode: "birth",
    rotateToLons: [sunSign.eclLonDeg],
    spotlight: { focusedNatalBodies: ["Sun"], focusedNatalLabel: "Natal Sun", showEclipticTrack: true },
    tropicalWedges: [nSunWedge],
    iauBodyRefs: [{ body: "Sun", isNatal: true }],
    truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sunSign.name }],
  });
  n1BeatsRaw[1].sceneDirective = makeNatalDirective("natal_intro_1_b1", n1BeatsRaw[1], {
    checkpoint: null,
    layerMode: "birth",
    rotateToLons: [moonSign.eclLonDeg],
    spotlight: { focusedNatalBodies: ["Moon"], focusedNatalLabel: "Natal Moon", showEclipticTrack: true },
    tropicalWedges: [nMoonWedge],
    iauBodyRefs: [{ body: "Moon", isNatal: true }],
    truthClaims: [{ kind: "placement", body: "Moon", isNatal: true, claimedSign: moonSign.name }],
  });

  const step1 = {
    clipId: "natal_intro_1",
    estSec: n1Sec,
    title: `${owner.possessiveTitle} SUN & MOON · ${sunSign.name.toUpperCase()} / ${moonSign.name.toUpperCase()}`,
    caption: n1Script,
    narrationScript: n1Script,
    diagramKind: "sign_slice",
    focusHint: "natal_lights",
    legend: [
      { key: "Sun", icon: "Sun", label: `${sunSign.name} Sun`, meaning: sunStyle.style, color: "gold" },
      { key: "Moon", icon: "Moon", label: `${moonSign.name} Moon`, meaning: moonStyle.style, color: "cyan" },
    ],
    beats: n1BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_1",
    }),
  };

  const n2BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: prof.timeUnknown ? "Because your exact birth time" : "At your exact birth minute",
      legendKey: "asc",
      chalk: prof.timeUnknown
        ? `Noon chart active for ${owner.chartLabel} — add your exact birth minute to unlock Rising & 12 Houses`
        : `Eastern Horizon locked ${formatWholeDeg(risingSign)} ${risingSign.name} Rising (House 1)`,
      formula: prof.timeUnknown
        ? `NOON CHART · BIRTH SKY`
        : `EAST HORIZON · ${formatWholeDeg(risingSign)} ${risingSign.name.toUpperCase()} RISING`,
      camera: { zoom: prof.timeUnknown ? 1.12 : 1.35, focus: prof.timeUnknown ? "natal_core" : "horizon:east", easeSec: 1.25 },
      collar: prof.timeUnknown
        ? { mode: "dual_layer", phase: "birth", activeLayer: "birth", badge: `NOON CHART · BIRTH SKY` }
        : { mode: "houses_dial", activeHouse: 1, rotating: false, latDeg: toFiniteNumberOrNull(prof.latDeg), badge: `${risingSign.name.toUpperCase()} RISING · HOUSE 1` },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      anchorPhrase: prof.timeUnknown ? `Your ${sunSign.name} Sun and ${moonSign.name} Moon` : "That locks all twelve Houses",
      legendKey: prof.timeUnknown ? "natal_diamond" : "sun_house",
      chalk: prof.timeUnknown
        ? `${sunSign.name} Sun & ${moonSign.name} Moon stay accurate all day`
        : `Sun in House ${sunSign.house} (${getHouseTheme(sunSign.house)}) · Moon in House ${moonSign.house} (${getHouseTheme(moonSign.house)})`,
      formula: prof.timeUnknown
        ? `${sunSign.name.toUpperCase()} SUN · ${moonSign.name.toUpperCase()} MOON`
        : `SUN (H${sunSign.house}) · MOON (H${moonSign.house})`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: prof.timeUnknown
        ? { mode: "dual_layer", phase: "birth", activeLayer: "birth", badge: `${sunSign.name.toUpperCase()} · ${moonSign.name.toUpperCase()}` }
        : { mode: "houses_dial", activeHouse: sunSign.house, latDeg: toFiniteNumberOrNull(prof.latDeg), badge: `HOUSE ${sunSign.house} · ${getHouseTheme(sunSign.house).toUpperCase()}` },
      portal: { kind: "off" },
    },
  ], n2Sec, n2Script);

  n2BeatsRaw[0].sceneDirective = makeNatalDirective("natal_intro_2_b0", n2BeatsRaw[0], {
    checkpoint: "step",
    layerMode: prof.timeUnknown ? "birth" : "houses",
    rotateToLons: prof.timeUnknown ? [sunSign.eclLonDeg] : [risingSign.eclLonDeg],
    spotlight: prof.timeUnknown
      ? { focusedNatalBodies: ["Sun", "Moon"], showEclipticTrack: true }
      : { activeHouse: 1, focusedNatalBodies: ["Rising"], showEclipticTrack: true },
    tropicalWedges: prof.timeUnknown
      ? [nSunWedge, nMoonWedge]
      : [{ eclLonDeg: risingSign.eclLonDeg, signName: risingSign.name, tone: "gold", alpha: 0.45 }],
    truthClaims: prof.timeUnknown
      ? [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sunSign.name }]
      : [{ kind: "placement", body: "Ascendant", isNatal: true, claimedSign: risingSign.name }],
  });
  n2BeatsRaw[1].sceneDirective = makeNatalDirective("natal_intro_2_b1", n2BeatsRaw[1], {
    checkpoint: null,
    layerMode: prof.timeUnknown ? "birth" : "houses",
    rotateToLons: [sunSign.eclLonDeg, moonSign.eclLonDeg],
    spotlight: prof.timeUnknown
      ? { focusedNatalBodies: ["Sun", "Moon"] }
      : { activeHouse: sunSign.house, focusedNatalBodies: ["Sun", "Moon"], houseHighlightBodies: ["Sun"] },
    tropicalWedges: [nSunWedge, nMoonWedge],
  });

  const step2 = {
    clipId: "natal_intro_2",
    estSec: n2Sec,
    title: prof.timeUnknown
      ? `NOON CHART ANCHOR · ADD BIRTH TIME FOR HOUSES`
      : `${risingSign.name.toUpperCase()} RISING & YOUR 12 HOUSES`,
    caption: n2Script,
    narrationScript: n2Script,
    diagramKind: prof.timeUnknown ? "natal_card" : "houses_wheel",
    focusHint: prof.timeUnknown ? "natal_core" : "houses_wheel",
    legend: prof.timeUnknown
      ? [
          { key: "natal_diamond", icon: "diamond_gold", label: "Noon Chart", meaning: "Sun & Moon locked accurately", color: "gold" },
          { key: "asc", icon: "Ascendant", label: "Birth Time", meaning: "Optional for Rising & 12 Houses", color: "cyan" },
        ]
      : [
          { key: "asc", icon: "Ascendant", label: `House 1 · ${risingSign.name}`, meaning: "Eastern horizon Rising sign", color: "cyan" },
          { key: "sun_house", icon: "Sun", label: `House ${sunSign.house}`, meaning: `${sunSign.name} Sun · ${getHouseTheme(sunSign.house)}`, color: "gold" },
        ],
    beats: n2BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_2",
    }),
  };

  const nDomElemWedges = domElem.indices.map((idx) => ({
    eclLonDeg: idx * 30 + 15,
    signName: ZODIAC_SIGNS[idx]?.name,
    tone: domElem.element === "Fire" || domElem.element === "Earth" ? "gold" : "cyan",
    alpha: 0.35,
  }));
  const n3BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      anchorPhrase: "Zooming out across your full birth wheel",
      legendKey: domElem.signs[0],
      chalk: `${owner.possessiveTitle} strongest element: ${domElem.element} (${domElem.count} placements) — ${domElem.trait}`,
      formula: `${domElem.element.toUpperCase()} LEAD · ${domElem.signs.join(" · ").toUpperCase()}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
      collar: {
        mode: "element_triad",
        element: domElem.element,
        signIndices: domElem.indices,
        signName: domElem.signs[0],
        activeSign: domElem.signs[0],
        badge: `${domElem.element.toUpperCase()} LEAD · ${domElem.count} PLACEMENTS`,
      },
      portal: { kind: "off" },
      stage: { mode: "elements", element: domElem.element, veilMode: "zodiac_belt", dimBackground: true },
    },
    {
      _weight: 1.0,
      anchorPhrase: "Whenever live planets glide overhead",
      legendKey: domElem.signs[1],
      chalk: `Personal blueprint ready — today’s live sky connects straight to your chart`,
      formula: `${owner.chartLabel} · READY`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
      collar: {
        mode: "element_triad",
        element: domElem.element,
        signIndices: domElem.indices,
        signName: domElem.signs[1],
        activeSign: domElem.signs[1],
        badge: `${owner.possessiveTitle} BLUEPRINT · COMPLETE`,
      },
      portal: { kind: "off" },
      stage: { mode: "elements", element: domElem.element, veilMode: "zodiac_belt", dimBackground: true },
    },
  ], n3Sec, n3Script);

  n3BeatsRaw[0].sceneDirective = makeNatalDirective("natal_intro_3_b0", n3BeatsRaw[0], {
    checkpoint: "step",
    layerMode: "elements",
    tropicalWedges: nDomElemWedges,
  });
  n3BeatsRaw[1].sceneDirective = makeNatalDirective("natal_intro_3_b1", n3BeatsRaw[1], {
    checkpoint: null,
    layerMode: "elements",
    tropicalWedges: nDomElemWedges,
  });

  const step3 = {
    clipId: "natal_intro_3",
    estSec: n3Sec,
    element: domElem.element,
    title: `${owner.possessiveTitle} ELEMENTAL SIGNATURE · ${domElem.element.toUpperCase()} LEAD`,
    caption: n3Script,
    narrationScript: n3Script,
    diagramKind: "elements_triad",
    focusHint: "elements_triad",
    legend: domElem.signs.map((s) => ({
      key: s,
      icon: s,
      label: s,
      meaning: `${domElem.element} triad`,
      color: domElem.element === "Fire" || domElem.element === "Earth" ? "gold" : "cyan",
    })),
    beats: n3BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_3",
    }),
  };

  const natalSteps = [step1, step2, step3];
  const natalLesson = {
    id: `natal_intro_${signature}`,
    mode: LEDA_SESSION_MODES.NATAL_INTRO,
    label: "NATAL LEDA",
    shortTitle: "YOUR BLUEPRINT",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: dateBucket,
    timeUnknown: prof.timeUnknown,
    chartFacts: buildLessonChartFacts({
      natalChart,
      timeUnknown: prof.timeUnknown,
      displayName: owner.name,
      steps: natalSteps,
      truthSnapshot,
      skyState,
      dateStr: dateBucket,
      observationIso: truthSnapshot?.observation?.isoUtc || null,
    }),
    steps: natalSteps,
  };

  attachChartFactsToSteps(natalSteps, natalLesson.chartFacts);
  verifyLessonDirectives(natalLesson, truthSnapshot, { displayName: owner.name, catalogs });
  return natalLesson;
}

// ---------------------------------------------------------------------------
// 6. Declarative Engine Schema Validator
// ---------------------------------------------------------------------------

const VALID_NATAL_FOCUS_BODIES = new Set([
  ...VALID_PLANET_NAMES,
  "Rising",
  "Ascendant",
  "Descendant",
  "MC",
  "Midheaven",
  "IC",
  "North Node",
  "South Node",
]);

export function isValidCameraFocus(focus) {
  if (typeof focus !== "string" || !focus.trim()) return false;
  if (VALID_STATIC_FOCUS_TOKENS.has(focus)) return true;
  if (focus.startsWith("planet:")) return VALID_PLANET_NAMES.has(focus.slice(7));
  if (focus.startsWith("natal:")) return VALID_NATAL_FOCUS_BODIES.has(focus.slice(6));
  if (focus.startsWith("constellation:")) return focus.slice(14).trim().length > 0;
  if (focus.startsWith("sign:")) return VALID_SIGN_NAMES.has(focus.slice(5));
  if (focus.startsWith("sign_slice:")) return VALID_SIGN_NAMES.has(focus.slice(11));
  return false;
}

export function isValidIsoTimestamp(iso) {
  if (typeof iso !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(iso)) return false;
  return Number.isFinite(Date.parse(iso));
}

/**
 * Validate any lesson object against the exact V1 Guided Instrument Engine schema.
 * Returns `{ valid: boolean, errors: string[] }`.
 */
export function validateGuidedLesson(lesson) {
  const errors = [];
  if (!lesson || typeof lesson !== "object") {
    return { valid: false, errors: ["Lesson must be an object"] };
  }
  if (!lesson.id || typeof lesson.id !== "string") errors.push("Missing lesson.id");
  if (!Array.isArray(lesson.steps) || lesson.steps.length === 0) {
    errors.push("Lesson must have non-empty steps[]");
    return { valid: false, errors };
  }

  for (let s = 0; s < lesson.steps.length; s++) {
    const step = lesson.steps[s];
    const prefix = `step[${s}] (${step?.clipId || "unnamed"})`;
    if (!step.clipId) errors.push(`${prefix}: missing clipId`);
    if (!Number.isFinite(step.estSec) || step.estSec <= 0) errors.push(`${prefix}: invalid estSec`);
    if (!step.title) errors.push(`${prefix}: missing title`);
    if (!step.caption) errors.push(`${prefix}: missing caption`);
    if (step.diagramKind && !SUPPORTED_DIAGRAM_KINDS.includes(step.diagramKind)) {
      errors.push(`${prefix}: unsupported diagramKind "${step.diagramKind}"`);
    }
    if (!Array.isArray(step.beats) || step.beats.length === 0) {
      errors.push(`${prefix}: missing beats[]`);
      continue;
    }

    let prevFrac = -1;
    for (let b = 0; b < step.beats.length; b++) {
      const beat = step.beats[b];
      const bPrefix = `${prefix}.beat[${b}]`;
      if (!Number.isFinite(beat.atFrac) || beat.atFrac < 0 || beat.atFrac > 1) {
        errors.push(`${bPrefix}: atFrac out of [0, 1] (${beat.atFrac})`);
      } else if (beat.atFrac <= prevFrac) {
        errors.push(`${bPrefix}: atFrac not strictly increasing (${beat.atFrac} <= ${prevFrac})`);
      }
      prevFrac = beat.atFrac;

      if (!Number.isFinite(beat.estSec) || beat.estSec < 0 || beat.estSec > step.estSec + 0.05) {
        errors.push(`${bPrefix}: estSec out of step range (${beat.estSec})`);
      }

      if (!beat.camera || !isValidCameraFocus(beat.camera.focus)) {
        errors.push(`${bPrefix}: invalid camera.focus "${beat.camera?.focus}"`);
      }
      if (!Number.isFinite(beat.camera?.zoom) || beat.camera.zoom < 1.0 || beat.camera.zoom > 2.6) {
        errors.push(`${bPrefix}: camera.zoom out of [1.0, 2.6] (${beat.camera?.zoom})`);
      }

      if (!beat.collar || !SUPPORTED_COLLAR_MODES.includes(beat.collar.mode)) {
        errors.push(`${bPrefix}: invalid collar.mode "${beat.collar?.mode}"`);
      }

      if (!beat.portal || !SUPPORTED_PORTAL_KINDS.includes(beat.portal.kind)) {
        errors.push(`${bPrefix}: invalid portal.kind "${beat.portal?.kind}"`);
      }

      if (step.audioSource?.kind === "on_demand_tts" && (!beat.anchorPhrase || !String(beat.anchorPhrase).trim())) {
        errors.push(`${bPrefix}: missing anchorPhrase required for word-level beat alignment and cache hits`);
      }

      if (beat.realDate != null) {
        if (typeof beat.realDate !== "object" || !isValidIsoTimestamp(beat.realDate.iso)) {
          errors.push(`${bPrefix}: invalid realDate.iso "${beat.realDate?.iso}"`);
        }
        if (beat.realDate.liveBody && !VALID_PLANET_NAMES.has(beat.realDate.liveBody)) {
          errors.push(`${bPrefix}: invalid realDate.liveBody "${beat.realDate.liveBody}"`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// 7. Personalized Leda Adapter & Runtime Client Contract
// ---------------------------------------------------------------------------

function buildShowcaseCourseBasicsLesson(nowDateStr) {
  const rowan = SHOWCASE_PERSONAS.rowan;
  const sample = buildDailyLedaLesson({
    birthProfile: rowan,
    nowDateStr: normalizeIsoDateStr(nowDateStr),
    displayName: rowan.firstName || "Rowan",
  });
  return {
    ...sample,
    id: "basics",
    mode: LEDA_SESSION_MODES.COURSE_V1,
    label: "CHAPTER I",
    shortTitle: "I · BASICS",
  };
}

/**
 * Create the runtime adapter bridging `entitlements.js`, live chart/transit
 * getters, track discovery, lesson compilation, and on-demand TTS fetching.
 */
export function createPersonalizedLedaAdapter({
  entitlements = null,
  getBirthProfile = () => null,
  getNatalChart = () => null,
  getDailyBrief = () => null,
  getMonthlyOutlook = () => null,
  getObserverLocation = () => null,
  getDisplayName = () => "",
  getSkyState = () => null,
  getCatalogs = () => null,
  previewUnlocked = false,
  fetchImpl = typeof globalThis !== "undefined" ? globalThis.fetch : null,
} = {}) {
  function canAccessMode(mode) {
    const entState = entitlements?.getState?.() || { tier: "free", gateEnforced: false };
    const gateEnforced = Boolean(entState.gateEnforced);
    const hasDailyOracle = Boolean(
      entState.tier === "daily_oracle" ||
      (gateEnforced ? entitlements?.hasFeature?.("daily_ai_oracle") : false)
    );
    const hasFullFolio = Boolean(
      hasDailyOracle ||
      entState.tier === "full_folio" ||
      (gateEnforced ? entitlements?.hasFeature?.("complete_birth_chart") : false)
    );

    if (mode === LEDA_SESSION_MODES.COURSE_V1) {
      return {
        allowed: true,
        locked: false,
        reason: "course_included",
        requiredTier: "free",
        featureKey: "lesson_1",
        preview: false,
      };
    }

    if (mode === LEDA_SESSION_MODES.NATAL_INTRO) {
      if (hasFullFolio) {
        return {
          allowed: true,
          locked: false,
          reason: "entitled",
          requiredTier: "full_folio",
          featureKey: "complete_birth_chart",
          preview: false,
        };
      }
      if (previewUnlocked || !gateEnforced) {
        return {
          allowed: true,
          locked: false,
          reason: previewUnlocked ? "owner_preview" : "gate_disabled_preview",
          requiredTier: "full_folio",
          featureKey: "complete_birth_chart",
          preview: true,
        };
      }
      return {
        allowed: false,
        locked: true,
        reason: "upgrade_required",
        requiredTier: "full_folio",
        featureKey: "complete_birth_chart",
        preview: false,
      };
    }

    if (mode === LEDA_SESSION_MODES.DAILY_LEDA || mode === LEDA_SESSION_MODES.MONTHLY_LEDA) {
      if (hasDailyOracle) {
        return {
          allowed: true,
          locked: false,
          reason: "entitled",
          requiredTier: "daily_oracle",
          featureKey: "daily_ai_oracle",
          preview: false,
        };
      }
      if (previewUnlocked || !gateEnforced) {
        return {
          allowed: true,
          locked: false,
          reason: previewUnlocked ? "owner_preview" : "gate_disabled_preview",
          requiredTier: "daily_oracle",
          featureKey: "daily_ai_oracle",
          preview: true,
        };
      }
      return {
        allowed: false,
        locked: true,
        reason: "upgrade_required",
        requiredTier: "daily_oracle",
        featureKey: "daily_ai_oracle",
        preview: false,
      };
    }

    return {
      allowed: false,
      locked: true,
      reason: "unknown_mode",
      requiredTier: "daily_oracle",
      featureKey: "daily_ai_oracle",
      preview: false,
    };
  }

  function resolveContext(opts = {}) {
    const catalogs = opts.catalogs !== undefined
      ? opts.catalogs
      : (typeof getCatalogs === "function" ? getCatalogs() : null);
    const skyState = opts.skyState !== undefined
      ? opts.skyState
      : (typeof getSkyState === "function" ? getSkyState() : null);
    const birthProfile = opts.birthProfile || getBirthProfile() || null;
    const natalChart = ensureNatalChart(birthProfile, opts.natalChart || getNatalChart() || null, catalogs);
    const prof = resolveBirthProfile(birthProfile, natalChart);
    const observerLocation = opts.observerLocation !== undefined
      ? opts.observerLocation
      : (typeof getObserverLocation === "function" ? getObserverLocation() : null);
    const nowDateStr = normalizeIsoDateStr(opts.nowDateStr, { observerLocation, skyState });
    const nowTimeStr = opts.nowTimeStr !== undefined
      ? opts.nowTimeStr
      : (typeof skyState?.timeStr === "string" ? skyState.timeStr : null);
    const displayName = opts.displayName !== undefined ? opts.displayName : getDisplayName();
    const chartSignature = computeAnonymousChartSignature(prof);
    const chartSummary = prof.timeUnknown
      ? `${natalChart.sunSign.name} Sun · ${natalChart.moonSign.name} Moon (Noon Chart)`
      : `${natalChart.sunSign.name} Sun · ${natalChart.moonSign.name} Moon · ${natalChart.risingSign.name} Rising`;

    return {
      birthProfile: prof,
      natalChart,
      nowDateStr,
      nowTimeStr,
      skyState,
      catalogs,
      observerLocation,
      displayName,
      chartSignature,
      chartSummary,
    };
  }

  function getAvailableTracks(opts = {}) {
    const ctx = resolveContext(opts);
    const courseAccess = canAccessMode(LEDA_SESSION_MODES.COURSE_V1);
    const dailyAccess = canAccessMode(LEDA_SESSION_MODES.DAILY_LEDA);
    const monthlyAccess = canAccessMode(LEDA_SESSION_MODES.MONTHLY_LEDA);
    const natalAccess = canAccessMode(LEDA_SESSION_MODES.NATAL_INTRO);

    const courseSample = buildShowcaseCourseBasicsLesson(ctx.nowDateStr);
    const courseSec = Math.round(
      courseSample.steps.reduce((s, st) => s + (st.estSec || 25), 0)
    );

    const dailyPreview = buildDailyLedaLesson({
      birthProfile: ctx.birthProfile,
      natalChart: ctx.natalChart,
      dailyBrief: opts.dailyBrief || getDailyBrief() || null,
      nowDateStr: ctx.nowDateStr,
      nowTimeStr: ctx.nowTimeStr,
      skyState: ctx.skyState,
      observerLocation: ctx.observerLocation,
      displayName: ctx.displayName,
      catalogs: ctx.catalogs,
    });
    const dailySec = Math.round(dailyPreview.steps.reduce((s, st) => s + st.estSec, 0));

    const monthlyPreview = buildMonthlyLedaLesson({
      birthProfile: ctx.birthProfile,
      natalChart: ctx.natalChart,
      outlook: opts.outlook || getMonthlyOutlook() || null,
      nowDateStr: ctx.nowDateStr,
      nowTimeStr: ctx.nowTimeStr,
      skyState: ctx.skyState,
      observerLocation: ctx.observerLocation,
      displayName: ctx.displayName,
      catalogs: ctx.catalogs,
    });
    const monthlySec = Math.round(monthlyPreview.steps.reduce((s, st) => s + st.estSec, 0));

    const natalPreview = buildNatalIntroLesson({
      birthProfile: ctx.birthProfile,
      natalChart: ctx.natalChart,
      nowDateStr: ctx.nowDateStr,
      nowTimeStr: ctx.nowTimeStr,
      skyState: ctx.skyState,
      observerLocation: ctx.observerLocation,
      displayName: ctx.displayName,
      catalogs: ctx.catalogs,
    });
    const natalSec = Math.round(natalPreview.steps.reduce((s, st) => s + st.estSec, 0));

    return [
      {
        mode: LEDA_SESSION_MODES.COURSE_V1,
        id: "course_v1",
        title: "Sky & Astrology 101 Course",
        subtitle: "Showcase 101 walkthrough with studio-voiced Leda",
        badge: "101 COURSE",
        lessonCount: 1,
        stepCount: courseSample.steps.length,
        estTotalSec: courseSec,
        estMinutesLabel: `~${Math.max(1, Math.round(courseSec / 60))} min`,
        allowed: courseAccess.allowed,
        locked: courseAccess.locked,
        preview: courseAccess.preview,
        requiredTier: courseAccess.requiredTier,
        featureKey: courseAccess.featureKey,
        audioKind: "on_demand_tts",
        chartSummary: ctx.chartSummary,
        chartSignature: ctx.chartSignature,
      },
      {
        mode: LEDA_SESSION_MODES.DAILY_LEDA,
        id: dailyPreview.id,
        title: "Daily Leda · Today’s Sky",
        subtitle: "4-step live walkthrough tailored to your exact transits today",
        badge: isNativeIOS() ? "GUIDED BRIEFINGS" : "DAILY ORACLE",
        lessonCount: 1,
        stepCount: dailyPreview.steps.length,
        estTotalSec: dailySec,
        estMinutesLabel: `~${Math.max(1, Math.round(dailySec / 60))} min`,
        allowed: dailyAccess.allowed,
        locked: dailyAccess.locked,
        preview: dailyAccess.preview,
        requiredTier: dailyAccess.requiredTier,
        featureKey: dailyAccess.featureKey,
        audioKind: "on_demand_tts",
        chartSummary: ctx.chartSummary,
        chartSignature: ctx.chartSignature,
      },
      {
        mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
        id: monthlyPreview.id,
        title: "Monthly Leda · 30-Day Outlook",
        subtitle: "4-step time-travel tour across your peak dates, stations & Moon",
        badge: isNativeIOS() ? "GUIDED BRIEFINGS" : "DAILY ORACLE",
        lessonCount: 1,
        stepCount: monthlyPreview.steps.length,
        estTotalSec: monthlySec,
        estMinutesLabel: `~${Math.max(1, Math.round(monthlySec / 60))} min`,
        allowed: monthlyAccess.allowed,
        locked: monthlyAccess.locked,
        preview: monthlyAccess.preview,
        requiredTier: monthlyAccess.requiredTier,
        featureKey: monthlyAccess.featureKey,
        audioKind: "on_demand_tts",
        chartSummary: ctx.chartSummary,
        chartSignature: ctx.chartSignature,
      },
      {
        mode: LEDA_SESSION_MODES.NATAL_INTRO,
        id: natalPreview.id,
        title: "Your Birth Sky Blueprint",
        subtitle: "3-step personal walkthrough of your Sun, Moon, Houses & Element",
        badge: isNativeIOS() ? "PATHFINDR PASS" : "EARLY ACCESS",
        lessonCount: 1,
        stepCount: natalPreview.steps.length,
        estTotalSec: natalSec,
        estMinutesLabel: `~${Math.max(1, Math.round(natalSec / 60))} min`,
        allowed: natalAccess.allowed,
        locked: natalAccess.locked,
        preview: natalAccess.preview,
        requiredTier: natalAccess.requiredTier,
        featureKey: natalAccess.featureKey,
        audioKind: "on_demand_tts",
        chartSummary: ctx.chartSummary,
        chartSignature: ctx.chartSignature,
      },
    ];
  }

  function compileTrack(mode, opts = {}) {
    const access = canAccessMode(mode);
    if (opts.enforceEntitlement && !access.allowed) {
      const err = new Error(`Track "${mode}" requires ${access.requiredTier} entitlement`);
      err.code = "ENTITLEMENT_REQUIRED";
      err.requiredTier = access.requiredTier;
      err.featureKey = access.featureKey;
      throw err;
    }

    if (mode === LEDA_SESSION_MODES.COURSE_V1) {
      const ctxForCourse = resolveContext(opts);
      const courseLesson = buildShowcaseCourseBasicsLesson(ctxForCourse.nowDateStr);
      return {
        ...courseLesson,
        id: "basics",
        mode: LEDA_SESSION_MODES.COURSE_V1,
        access,
      };
    }

    const ctx = resolveContext(opts);
    let lesson = null;
    if (mode === LEDA_SESSION_MODES.DAILY_LEDA) {
      lesson = buildDailyLedaLesson({
        birthProfile: ctx.birthProfile,
        natalChart: ctx.natalChart,
        dailyBrief: opts.dailyBrief || getDailyBrief() || null,
        nowDateStr: ctx.nowDateStr,
        nowTimeStr: ctx.nowTimeStr,
        skyState: ctx.skyState,
        observerLocation: ctx.observerLocation,
        displayName: ctx.displayName,
        catalogs: ctx.catalogs,
      });
    } else if (mode === LEDA_SESSION_MODES.MONTHLY_LEDA) {
      lesson = buildMonthlyLedaLesson({
        birthProfile: ctx.birthProfile,
        natalChart: ctx.natalChart,
        outlook: opts.outlook || getMonthlyOutlook() || null,
        nowDateStr: ctx.nowDateStr,
        nowTimeStr: ctx.nowTimeStr,
        skyState: ctx.skyState,
        observerLocation: ctx.observerLocation,
        displayName: ctx.displayName,
        catalogs: ctx.catalogs,
      });
    } else if (mode === LEDA_SESSION_MODES.NATAL_INTRO) {
      lesson = buildNatalIntroLesson({
        birthProfile: ctx.birthProfile,
        natalChart: ctx.natalChart,
        nowDateStr: ctx.nowDateStr,
        nowTimeStr: ctx.nowTimeStr,
        skyState: ctx.skyState,
        observerLocation: ctx.observerLocation,
        displayName: ctx.displayName,
        catalogs: ctx.catalogs,
      });
    } else {
      throw new Error(`Unsupported Leda session mode: "${mode}"`);
    }

    const check = validateGuidedLesson(lesson);
    if (!check.valid) {
      throw new Error(`Compiled lesson failed Guided Instrument schema validation: ${check.errors.join("; ")}`);
    }

    return {
      ...lesson,
      access,
    };
  }

  /**
   * Request on-demand Leda TTS narration for a compiled personalized step.
   * Sends ONLY derived script + anonymous `cacheKey` (zero raw PII / birthdates).
   * Gracefully falls back to `{ ok: false, mode: "captioned_instrument" }` when
   * the backend endpoint is unavailable so the live animated instrument ALWAYS works.
   */
  async function requestNarrationAudio(step, { signal, fetchImpl: overrideFetch, chartFacts: providedChartFacts = null } = {}) {
    const audioCfg = step?.audioSource || null;
    const cacheKey = audioCfg?.cacheKey || "";
    const endpoint = resolveHeavensApiUrl(audioCfg?.endpoint || LEDA_AUDIO_DEFAULTS.endpoint);
    const fallback = (reason, status = null) => ({
      ok: false,
      mode: "captioned_instrument",
      fallbackMode: "captioned_instrument",
      cacheKey,
      reason,
      status,
    });

    if (!step || !step.narrationScript) {
      return fallback("missing_script");
    }
    if (audioCfg?.kind && audioCfg.kind !== "on_demand_tts") {
      return fallback("non_tts_source");
    }

    const doFetch = overrideFetch || fetchImpl;
    if (typeof doFetch !== "function") {
      return fallback("fetch_unavailable");
    }

    // Zero-PII request body: narration text + beat anchors + structured Zero-PII chartFacts + voiceId + anonymous cacheKey!
    const beatAnchors = Array.isArray(step.beats)
      ? step.beats.map((b, idx) => ({
          index: idx,
          anchorPhrase: b.anchorPhrase || "",
          fallbackAtFrac: b.atFrac,
        }))
      : [];
    let chartFacts = providedChartFacts || step.chartFacts || step._chartFacts || null;
    if (!chartFacts) {
      try {
        const ctx = resolveContext();
        chartFacts = buildLessonChartFacts({
          natalChart: ctx.natalChart,
          timeUnknown: ctx.birthProfile.timeUnknown,
          displayName: ctx.displayName,
          steps: [step],
          skyState: ctx.skyState,
          dateStr: ctx.nowDateStr || null,
        });
      } catch {
        chartFacts = null;
      }
    }
    const payload = {
      voiceId: audioCfg?.voiceId || LEDA_AUDIO_DEFAULTS.voiceId,
      cacheKey,
      clipId: step.clipId,
      script: step.narrationScript,
      wpm: LEDA_AUDIO_DEFAULTS.wpm,
      alignBeats: beatAnchors.length > 0,
      beatAnchors,
      ...(chartFacts ? { chartFacts } : {}),
    };

    try {
      const res = await doFetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal,
      });

      if (!res || !res.ok) {
        return fallback("endpoint_unavailable", res?.status ?? null);
      }

      const data = await res.json().catch(() => null);
      if (!data || !data.audioUrl) {
        return fallback("invalid_audio_response", res.status);
      }

      const parsedDurationSec = toFiniteNumberOrNull(data.durationSec);
      const finalScript = typeof data.finalScript === "string" && data.finalScript.trim()
        ? data.finalScript
        : null;
      if (finalScript && step && typeof step === "object") {
        const prevScript = step.narrationScript;
        if (!step.caption || step.caption === prevScript) {
          step.caption = finalScript;
        }
        step.narrationScript = finalScript;
      }
      return {
        ok: true,
        mode: "voiced_instrument",
        audioUrl: data.audioUrl,
        durationSec: (parsedDurationSec !== null && parsedDurationSec > 0)
          ? parsedDurationSec
          : step.estSec,
        wordTimings: Array.isArray(data.wordTimings) ? data.wordTimings : null,
        alignedBeats: Array.isArray(data.alignedBeats) ? data.alignedBeats : null,
        finalScript,
        polished: Boolean(data.polished),
        cacheHit: Boolean(data.cacheHit),
        cacheKey: data.cacheKey || cacheKey,
      };
    } catch (err) {
      const reason = err?.name === "AbortError" ? "aborted" : "network_fallback";
      return fallback(reason);
    }
  }

  return {
    canAccessMode,
    getAvailableTracks,
    compileTrack,
    requestNarrationAudio,
  };
}
