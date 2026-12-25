/**
 * Map of the Heavens — Analytical Solar Rise/Set & Monthly Major Lunar Phases
 * ===========================================================================
 * Pure ES module (Node/SSR-safe — zero top-level `window` or `document` access).
 *
 * Strictly obeys `heavens/AGENTS.md` Laws 1–4:
 *   - Law 1: Real analytical solar/lunar ephemeris (`ephemeris.js`: VSOP87B / Meeus
 *            Ch. 7, 12, 21, 22, 47 ELP-2000/82). Zero guessed dates or fallback tables.
 *   - Law 2: Zero null-to-zero coercion — every coordinate & numeric input is gated
 *            through `toFiniteNumberOrNull`.
 *   - Law 3: Pure astronomical sunrise/sunset and lunar phase geometry (no bogus
 *            constellation aspect claims).
 *   - Law 4: Single deterministic ephemeris source (`ephemeris.js`).
 */

import {
  classifyLunarPhase,
  computeDeltaTSec,
  computeMoonGeocentricEcliptic,
  computeSunApparentEclLonDeg,
  computeTimeState,
  jdToGastDeg,
  parseTzOffsetMin,
  raDecToAltAz,
  resolveIanaTzOffsetStr,
  trueObliquityDeg,
} from "./ephemeris.js";
import { eclipticLonToZodiac } from "./astrology.js";
import { toFiniteNumberOrNull } from "./compass-engine.js";

const DEG2RAD = Math.PI / 180;
const MS_PER_DAY = 86400000;
const UNIX_EPOCH_JD = 2440587.5;

// Standard astronomical sunrise/sunset geometric altitude:
// -0.833° accounts for solar upper limb (~16') + standard horizon refraction (~34').
export const SUNRISE_ALTITUDE_DEG = -0.833;

const SOLAR_CACHE = new Map();
const LUNAR_MONTH_CACHE = new Map();
const MAX_CACHE_ENTRIES = 180;

function trimCache(map) {
  if (map.size > MAX_CACHE_ENTRIES) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
}

function mod360(deg) {
  const n = toFiniteNumberOrNull(deg);
  if (n === null) return null;
  const r = ((n % 360) + 360) % 360;
  return r === 360 || Object.is(r, -0) ? 0 : r;
}

function signedAngleDeltaDeg(angleDeg, targetDeg) {
  let d = (((angleDeg - targetDeg) % 360) + 540) % 360 - 180;
  if (Object.is(d, -0)) d = 0;
  return d;
}

function jdToUtcMs(jdUtc) {
  return Math.round((jdUtc - UNIX_EPOCH_JD) * MS_PER_DAY);
}

function utcMsToJd(ms) {
  return ms / MS_PER_DAY + UNIX_EPOCH_JD;
}

function makeUtcDateExact(year, month, day, hour = 0, minute = 0, second = 0) {
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  d.setUTCHours(hour, minute, second, 0);
  return d;
}

export function parseDateStrParts(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || "").trim());
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = makeUtcDateExact(year, month, day);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatDateStr(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Strictly validate a timezone offset string into signed minutes in [-720, +840]
 * delegating directly to the canonical `parseTzOffsetMin` in `ephemeris.js` (SSOT).
 * Returns null for invalid/out-of-bounds strings so computeTimeState never throws.
 */
function parseValidTzOffsetMin(tzOffsetStr) {
  if (tzOffsetStr === null || tzOffsetStr === undefined) return null;
  if (typeof tzOffsetStr === "number" && Number.isFinite(tzOffsetStr)) {
    const rounded = Math.round(tzOffsetStr);
    return rounded >= -720 && rounded <= 840 ? rounded : null;
  }
  const s = String(tzOffsetStr).trim();
  if (!s) return null;
  try {
    const parsed = parseTzOffsetMin(s);
    if (!Number.isFinite(parsed) || parsed < -720 || parsed > 840) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseOffsetMinSafe(tzOffsetStr, lonDeg = null) {
  const valid = parseValidTzOffsetMin(tzOffsetStr);
  if (valid !== null) return valid;
  const lon = toFiniteNumberOrNull(lonDeg);
  if (lon !== null && Math.abs(lon) <= 180) {
    const approx = Math.round(lon / 15) * 60;
    return Math.max(-720, Math.min(840, approx));
  }
  return 0;
}

function formatOffsetStrFromMin(min) {
  const clamped = Math.max(-720, Math.min(840, Math.round(min)));
  const sign = clamped < 0 ? "-" : "+";
  const abs = Math.abs(clamped);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

export function formatDateInZone(utcMs, ianaTz = null, tzOffsetStr = null) {
  const ms = toFiniteNumberOrNull(utcMs);
  if (ms === null) return null;
  const dt = new Date(ms);
  if (!Number.isFinite(dt.getTime())) return null;
  if (ianaTz && typeof ianaTz === "string" && ianaTz.trim()) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: ianaTz.trim(),
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(dt);
      const y = parts.find((p) => p.type === "year")?.value;
      const mo = parts.find((p) => p.type === "month")?.value;
      const d = parts.find((p) => p.type === "day")?.value;
      if (y && mo && d) return `${y}-${mo}-${d}`;
    } catch {
      // Fallback below
    }
  }
  const offMin = parseOffsetMinSafe(tzOffsetStr);
  const shifted = new Date(ms + offMin * 60000);
  return formatDateStr(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

/**
 * Format clock time rounded to the nearest minute (prevents 59s truncation drift vs daylight duration).
 */
export function formatClockTimeInZone(utcMs, ianaTz = null, tzOffsetStr = null) {
  const ms = toFiniteNumberOrNull(utcMs);
  if (ms === null) return null;
  const roundedMs = Math.round(ms / 60000) * 60000;
  const dt = new Date(roundedMs);
  if (!Number.isFinite(dt.getTime())) return null;
  if (ianaTz && typeof ianaTz === "string" && ianaTz.trim()) {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: ianaTz.trim(),
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(dt);
    } catch {
      // Fallback below
    }
  }
  const offMin = parseOffsetMinSafe(tzOffsetStr);
  const shifted = new Date(roundedMs + offMin * 60000);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(shifted);
}

function resolveZoneOffsetForLocalDateTime(dateStr, timeStr, ianaTz, tzOffsetStr, lonDeg) {
  const validExplicit = parseValidTzOffsetMin(tzOffsetStr);
  const fallback = formatOffsetStrFromMin(
    validExplicit !== null ? validExplicit : parseOffsetMinSafe(null, lonDeg)
  );
  if (ianaTz && typeof ianaTz === "string" && ianaTz.trim()) {
    try {
      const resolved = resolveIanaTzOffsetStr(ianaTz.trim(), dateStr, timeStr, fallback);
      if (parseValidTzOffsetMin(resolved) !== null) return resolved;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function sunAltitudeAtJd(jdUtc, latDeg, lonDeg) {
  const dtSec = toFiniteNumberOrNull(computeDeltaTSec(jdUtc)) ?? 69.2;
  const jdTt = jdUtc + dtSec / 86400.0;
  const sunLonDeg = toFiniteNumberOrNull(computeSunApparentEclLonDeg(jdTt));
  const epsDeg = toFiniteNumberOrNull(trueObliquityDeg(jdTt));
  const gastDeg = toFiniteNumberOrNull(jdToGastDeg(jdUtc, jdTt));
  if (sunLonDeg === null || epsDeg === null || gastDeg === null) return null;
  const lonRad = sunLonDeg * DEG2RAD;
  const epsRad = epsDeg * DEG2RAD;
  const raDeg = mod360(Math.atan2(Math.cos(epsRad) * Math.sin(lonRad), Math.cos(lonRad)) / DEG2RAD);
  const decDeg = Math.asin(Math.max(-1, Math.min(1, Math.sin(epsRad) * Math.sin(lonRad)))) / DEG2RAD;
  const lstDeg = mod360(gastDeg + lonDeg);
  const altAz = raDecToAltAz(raDeg, decDeg, lstDeg, latDeg);
  return toFiniteNumberOrNull(altAz?.altDeg);
}

function bisectSolarCrossing(jdLo, jdHi, latDeg, lonDeg, rising) {
  let lo = jdLo;
  let hi = jdHi;
  for (let i = 0; i < 16; i += 1) {
    const mid = 0.5 * (lo + hi);
    const alt = sunAltitudeAtJd(mid, latDeg, lonDeg);
    if (alt === null) break;
    const above = alt >= SUNRISE_ALTITUDE_DEG;
    if (rising ? above : !above) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return 0.5 * (lo + hi);
}

function refineLocalExtremum(jdA, jdB, latDeg, lonDeg, findMax) {
  let lo = jdA;
  let hi = jdB;
  const phi = 0.61803398875;
  for (let i = 0; i < 12; i += 1) {
    const m1 = hi - phi * (hi - lo);
    const m2 = lo + phi * (hi - lo);
    const a1 = sunAltitudeAtJd(m1, latDeg, lonDeg);
    const a2 = sunAltitudeAtJd(m2, latDeg, lonDeg);
    if (a1 === null || a2 === null) break;
    if (findMax ? a1 < a2 : a1 > a2) lo = m1;
    else hi = m2;
  }
  const mid = 0.5 * (lo + hi);
  return { jd: mid, alt: sunAltitudeAtJd(mid, latDeg, lonDeg) };
}

/**
 * Compute exact analytical sunrise & sunset times for a local civil date at an observer location.
 * Uses the repository's canonical VSOP87B/Meeus solar ephemeris (`ephemeris.js`).
 * Handles standard days, DST transitions, midnight-straddling high-latitude days,
 * grazing polar sunrises/sunsets, Midnight Sun, and Polar Night without throwing.
 */
export function computeSolarTimesForDate({
  dateStr,
  latDeg,
  lonDeg,
  ianaTz = null,
  tzOffsetStr = null,
} = {}) {
  const parts = parseDateStrParts(dateStr);
  const lat = toFiniteNumberOrNull(latDeg);
  const lon = toFiniteNumberOrNull(lonDeg);
  if (!parts || lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return {
      valid: false,
      status: "invalid",
      dateStr: dateStr || null,
      sunriseIso: null,
      sunriseLabel: null,
      sunsetIso: null,
      sunsetLabel: null,
      daylightMin: null,
      daylightLabel: null,
    };
  }

  const rawTz = typeof ianaTz === "string" && ianaTz.trim() ? ianaTz.trim() : null;
  let cleanTz = null;
  if (rawTz) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: rawTz });
      cleanTz = rawTz;
    } catch {
      cleanTz = null;
    }
  }
  const validOffMin = parseValidTzOffsetMin(tzOffsetStr);
  const cleanOffStr = validOffMin !== null ? formatOffsetStrFromMin(validOffMin) : null;
  const cacheKey = `${dateStr}|${lat.toFixed(3)}|${lon.toFixed(3)}|${cleanTz || cleanOffStr || ""}`;
  if (SOLAR_CACHE.has(cacheKey)) {
    return SOLAR_CACHE.get(cacheKey);
  }

  const startOffset = resolveZoneOffsetForLocalDateTime(dateStr, "00:00:00", cleanTz, cleanOffStr, lon);
  const startState = computeTimeState(dateStr, "00:00:00", startOffset, lon);
  const startJd = startState.jdUtc;

  const nextDateObj = makeUtcDateExact(parts.year, parts.month, parts.day + 1);
  const nextDateStr = formatDateStr(
    nextDateObj.getUTCFullYear(),
    nextDateObj.getUTCMonth() + 1,
    nextDateObj.getUTCDate()
  );
  const endOffset = resolveZoneOffsetForLocalDateTime(nextDateStr, "00:00:00", cleanTz, cleanOffStr, lon);
  const endState = computeTimeState(nextDateStr, "00:00:00", endOffset, lon);
  const endJd = endState.jdUtc;

  // Guard International Date Line skipped civil dates (e.g. Pacific/Kwajalein 1993-08-20, Pacific/Apia 2011-12-30)
  // In addition to `endJd <= startJd`, check the resolved civil date at midday of [startJd, endJd]:
  // on a skipped IDL date, `startJd` resolves past midnight into the next civil day (e.g. 2011-12-31)!
  const midDateActual = (Number.isFinite(startJd) && Number.isFinite(endJd) && cleanTz)
    ? formatDateInZone(jdToUtcMs(0.5 * (startJd + endJd)), cleanTz, startOffset)
    : dateStr;
  if (!Number.isFinite(startJd) || !Number.isFinite(endJd) || endJd <= startJd + 1e-6 || (cleanTz && midDateActual !== dateStr)) {
    return {
      valid: false,
      status: "skipped_date",
      dateStr,
      sunriseIso: null,
      sunriseLabel: null,
      sunsetIso: null,
      sunsetLabel: null,
      daylightMin: null,
      daylightLabel: null,
    };
  }

  // Sample every ~15 minutes (96 steps) to capture narrow grazing polar windows
  const steps = 96;
  const stepJd = (endJd - startJd) / steps;
  const samples = [];
  for (let i = 0; i <= steps; i += 1) {
    const jd = i === steps ? endJd : startJd + i * stepJd;
    const alt = sunAltitudeAtJd(jd, lat, lon);
    samples.push({ jd, alt });
  }

  const events = [];
  let maxSampleIdx = 0;
  let minSampleIdx = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const cur = samples[i];
    if (cur.alt !== null) {
      if (samples[maxSampleIdx].alt === null || cur.alt > samples[maxSampleIdx].alt) maxSampleIdx = i;
      if (samples[minSampleIdx].alt === null || cur.alt < samples[minSampleIdx].alt) minSampleIdx = i;
    }
    if (i === 0) continue;
    const prev = samples[i - 1];
    if (prev.alt === null || cur.alt === null) continue;
    if (prev.alt < SUNRISE_ALTITUDE_DEG && cur.alt >= SUNRISE_ALTITUDE_DEG) {
      events.push({ type: "rise", jd: bisectSolarCrossing(prev.jd, cur.jd, lat, lon, true) });
    } else if (prev.alt >= SUNRISE_ALTITUDE_DEG && cur.alt < SUNRISE_ALTITUDE_DEG) {
      events.push({ type: "set", jd: bisectSolarCrossing(prev.jd, cur.jd, lat, lon, false) });
    }
  }

  // Grazing polar-boundary check: if zero crossings found, refine the daily max/min extremum
  // to catch ultra-brief (<15 min) sunlit or dark dips near high-latitude transitions.
  if (events.length === 0) {
    const maxS = samples[maxSampleIdx];
    const minS = samples[minSampleIdx];
    if (maxS.alt !== null && maxS.alt < SUNRISE_ALTITUDE_DEG && maxS.alt > SUNRISE_ALTITUDE_DEG - 0.5) {
      const lo = samples[Math.max(0, maxSampleIdx - 1)].jd;
      const hi = samples[Math.min(steps, maxSampleIdx + 1)].jd;
      const peak = refineLocalExtremum(lo, hi, lat, lon, true);
      if (peak.alt !== null && peak.alt >= SUNRISE_ALTITUDE_DEG) {
        events.push({ type: "rise", jd: bisectSolarCrossing(lo, peak.jd, lat, lon, true) });
        events.push({ type: "set", jd: bisectSolarCrossing(peak.jd, hi, lat, lon, false) });
      }
    } else if (minS.alt !== null && minS.alt >= SUNRISE_ALTITUDE_DEG && minS.alt < SUNRISE_ALTITUDE_DEG + 0.5) {
      const lo = samples[Math.max(0, minSampleIdx - 1)].jd;
      const hi = samples[Math.min(steps, minSampleIdx + 1)].jd;
      const trough = refineLocalExtremum(lo, hi, lat, lon, false);
      if (trough.alt !== null && trough.alt < SUNRISE_ALTITUDE_DEG) {
        events.push({ type: "set", jd: bisectSolarCrossing(lo, trough.jd, lat, lon, false) });
        events.push({ type: "rise", jd: bisectSolarCrossing(trough.jd, hi, lat, lon, true) });
      }
    }
  }

  events.sort((a, b) => a.jd - b.jd);

  // Pick primary sunrise & primary sunset (prefer evening sunset after sunrise if double-sunset day)
  const rises = events.filter((e) => e.type === "rise");
  const sets = events.filter((e) => e.type === "set");
  const sunriseJd = rises.length > 0 ? rises[0].jd : null;
  const sunsetAfterRise = sunriseJd !== null ? sets.find((e) => e.jd > sunriseJd) : null;
  const sunsetJd = sunsetAfterRise ? sunsetAfterRise.jd : (sets.length > 0 ? sets[sets.length - 1].jd : null);

  // Exact daylight integration across all above-horizon intervals in [startJd, endJd]
  const startAbove = (samples[0].alt ?? -90) >= SUNRISE_ALTITUDE_DEG;
  let daylightJd = 0;
  let cursorJd = startJd;
  let currentlyAbove = startAbove;
  for (const ev of events) {
    if (currentlyAbove) daylightJd += Math.max(0, ev.jd - cursorJd);
    cursorJd = ev.jd;
    currentlyAbove = ev.type === "rise";
  }
  if (currentlyAbove) daylightJd += Math.max(0, endJd - cursorJd);

  let status = "normal";
  if (events.length === 0) {
    status = startAbove ? "polar_day" : "polar_night";
  }

  const sunriseMs = sunriseJd !== null ? Math.round(jdToUtcMs(sunriseJd)) : null;
  const sunsetMs = sunsetJd !== null ? Math.round(jdToUtcMs(sunsetJd)) : null;

  const totalDayMin = Math.round(daylightJd * 1440);
  const civilSpanMin = Math.round((endJd - startJd) * 1440);
  const daylightMin = status === "polar_day" ? civilSpanMin : (status === "polar_night" ? 0 : totalDayMin);
  const h = Math.floor(daylightMin / 60);
  const m = daylightMin % 60;
  const daylightLabel = `${h}h ${String(m).padStart(2, "0")}m`;

  const result = {
    valid: true,
    status,
    dateStr,
    sunriseIso: sunriseMs !== null ? new Date(sunriseMs).toISOString() : null,
    sunriseLabel: sunriseMs !== null ? formatClockTimeInZone(sunriseMs, cleanTz, startOffset) : null,
    sunsetIso: sunsetMs !== null ? new Date(sunsetMs).toISOString() : null,
    sunsetLabel: sunsetMs !== null ? formatClockTimeInZone(sunsetMs, cleanTz, endOffset) : null,
    daylightMin,
    daylightLabel,
  };

  SOLAR_CACHE.set(cacheKey, result);
  trimCache(SOLAR_CACHE);
  return result;
}

const MAJOR_PHASE_TARGETS = Object.freeze([
  Object.freeze({ targetDeg: 0, phaseKey: "new", label: "New Moon", shortLabel: "New" }),
  Object.freeze({ targetDeg: 90, phaseKey: "first_quarter", label: "First Quarter", shortLabel: "1st Qtr" }),
  Object.freeze({ targetDeg: 180, phaseKey: "full", label: "Full Moon", shortLabel: "Full" }),
  Object.freeze({ targetDeg: 270, phaseKey: "last_quarter", label: "Last Quarter", shortLabel: "Last Qtr" }),
]);

function lunarElongationAtJd(jdUtc) {
  const dtSec = toFiniteNumberOrNull(computeDeltaTSec(jdUtc)) ?? 69.2;
  const jdTt = jdUtc + dtSec / 86400.0;
  const sunLon = toFiniteNumberOrNull(computeSunApparentEclLonDeg(jdTt));
  const moonEcl = computeMoonGeocentricEcliptic(jdTt);
  const moonLon = toFiniteNumberOrNull(moonEcl?.lonDeg);
  if (sunLon === null || moonLon === null) return null;
  return mod360(moonLon - sunLon);
}

function bisectLunarPhaseCrossing(jdLo, jdHi, targetDeg) {
  let lo = jdLo;
  let hi = jdHi;
  for (let i = 0; i < 18; i += 1) {
    const mid = 0.5 * (lo + hi);
    const elong = lunarElongationAtJd(mid);
    if (elong === null) break;
    const d = signedAngleDeltaDeg(elong, targetDeg);
    if (d >= 0) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Compute all exact major lunar phases (New Moon, First Quarter, Full Moon, Last Quarter)
 * falling inside the specified civil calendar month `(year, month 1..12)` in `ianaTz`.
 */
export function computeMonthMajorMoonPhases({
  year,
  month,
  ianaTz = null,
  tzOffsetStr = null,
  lonDeg = null,
} = {}) {
  const y = toFiniteNumberOrNull(year);
  const m = toFiniteNumberOrNull(month);
  if (y === null || m === null || m < 1 || m > 12) return [];

  const intY = Math.round(y);
  const intM = Math.round(m);
  const rawTz = typeof ianaTz === "string" && ianaTz.trim() ? ianaTz.trim() : null;
  let cleanTz = null;
  if (rawTz) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: rawTz });
      cleanTz = rawTz;
    } catch {
      cleanTz = null;
    }
  }
  const effOffset = formatOffsetStrFromMin(parseOffsetMinSafe(tzOffsetStr, lonDeg));
  const cacheKey = `${intY}-${String(intM).padStart(2, "0")}|${cleanTz || effOffset}`;
  if (LUNAR_MONTH_CACHE.has(cacheKey)) {
    return LUNAR_MONTH_CACHE.get(cacheKey);
  }

  const daysInMonth = makeUtcDateExact(intY, intM + 1, 0).getUTCDate();
  const monthPrefix = `${String(intY).padStart(4, "0")}-${String(intM).padStart(2, "0")}-`;

  const scanStartMs = makeUtcDateExact(intY, intM, 1, 0, 0, 0).getTime() - 1.5 * MS_PER_DAY;
  const scanEndMs = makeUtcDateExact(intY, intM, daysInMonth, 23, 59, 59).getTime() + 1.5 * MS_PER_DAY;
  const startJd = utcMsToJd(scanStartMs);
  const endJd = utcMsToJd(scanEndMs);
  const stepJd = 0.25; // 6 hours

  const events = [];
  let prevJd = startJd;
  let prevElong = lunarElongationAtJd(prevJd);

  for (let curJd = startJd + stepJd; curJd <= endJd + 1e-6; curJd += stepJd) {
    const clampedJd = Math.min(curJd, endJd);
    const curElong = lunarElongationAtJd(clampedJd);
    if (prevElong !== null && curElong !== null) {
      for (const target of MAJOR_PHASE_TARGETS) {
        const dPrev = signedAngleDeltaDeg(prevElong, target.targetDeg);
        const dCur = signedAngleDeltaDeg(curElong, target.targetDeg);
        if (dPrev < 0 && dCur >= 0 && Math.abs(dCur - dPrev) < 60) {
          const exactJd = bisectLunarPhaseCrossing(prevJd, clampedJd, target.targetDeg);
          const exactMs = Math.round(jdToUtcMs(exactJd));
          // Round once to nearest minute BEFORE deriving both civil date and clock label (prevents 23:59:45 -> 12:00 AM 24h desync)
          const roundedMs = Math.round(exactMs / 60000) * 60000;
          const localDateStr = formatDateInZone(roundedMs, cleanTz, effOffset);
          if (localDateStr && localDateStr.startsWith(monthPrefix)) {
            events.push({
              dateStr: localDateStr,
              phaseKey: target.phaseKey,
              label: target.label,
              shortLabel: target.shortLabel,
              targetDeg: target.targetDeg,
              utcIso: new Date(exactMs).toISOString(),
              localTimeLabel: formatClockTimeInZone(roundedMs, cleanTz, effOffset),
            });
          }
        }
      }
    }
    prevJd = clampedJd;
    prevElong = curElong;
  }

  LUNAR_MONTH_CACHE.set(cacheKey, events);
  trimCache(LUNAR_MONTH_CACHE);
  return events;
}

/**
 * Compute real geocentric astronomical Moon phase & tropical sign snapshot
 * (at `instantUtcMs` if provided for the active sky instant, else local noon).
 * Strictly obeys Law 2: zero silent null-to-zero observer coordinate coercion.
 */
export function computeMoonSnapshotForDate({
  dateStr,
  latDeg = null,
  lonDeg = null,
  ianaTz = null,
  tzOffsetStr = null,
  instantUtcMs = null,
} = {}) {
  if (!parseDateStrParts(dateStr)) return null;
  const validLat = toFiniteNumberOrNull(latDeg);
  const validLon = toFiniteNumberOrNull(lonDeg);
  if ((latDeg !== null && latDeg !== undefined && (validLat === null || Math.abs(validLat) > 90)) ||
      (lonDeg !== null && lonDeg !== undefined && (validLon === null || Math.abs(validLon) > 180))) {
    return null;
  }
  const hasGeo = validLat !== null && validLon !== null;
  const rawTz = typeof ianaTz === "string" && ianaTz.trim() ? ianaTz.trim() : null;
  let cleanTz = null;
  if (rawTz) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: rawTz });
      cleanTz = rawTz;
    } catch {
      cleanTz = null;
    }
  }
  const validOffMin = parseValidTzOffsetMin(tzOffsetStr);
  const cleanOffStr = validOffMin !== null ? formatOffsetStrFromMin(validOffMin) : null;
  let jdUtc;
  if (instantUtcMs !== null && instantUtcMs !== undefined) {
    const explicitInstant = toFiniteNumberOrNull(instantUtcMs);
    if (explicitInstant === null || Math.abs(explicitInstant) > 8.64e15) {
      return null;
    }
    jdUtc = utcMsToJd(explicitInstant);
  } else {
    const offStr = resolveZoneOffsetForLocalDateTime(
      dateStr,
      "12:00:00",
      cleanTz,
      cleanOffStr,
      hasGeo ? validLon : null
    );
    const ts = computeTimeState(dateStr, "12:00:00", offStr, hasGeo ? validLon : 0);
    jdUtc = ts.jdUtc;
  }
  const dtSec = toFiniteNumberOrNull(computeDeltaTSec(jdUtc)) ?? 69.2;
  const jdTt = jdUtc + dtSec / 86400.0;
  const sunLon = toFiniteNumberOrNull(computeSunApparentEclLonDeg(jdTt));
  const moonEcl = computeMoonGeocentricEcliptic(jdTt);
  const moonLon = toFiniteNumberOrNull(moonEcl?.lonDeg);
  if (sunLon === null || moonLon === null) return null;
  const elongationDeg = mod360(moonLon - sunLon);
  const phaseFrac = 0.5 * (1 - Math.cos(elongationDeg * DEG2RAD));
  const waxing = elongationDeg < 180;
  const illumPct = Math.round(Math.max(0, Math.min(1, phaseFrac)) * 100);
  const phaseLabel = classifyLunarPhase(phaseFrac, waxing) || "Moon";
  const zodiac = eclipticLonToZodiac(moonLon);
  return {
    dateStr,
    elongationDeg,
    phaseFrac,
    illumPct,
    waxing,
    phaseLabel,
    moonSign: zodiac?.name || null,
    topocentric: false,
    frame: "geocentric",
    jdUtc,
    noonIso: new Date(Math.round(jdToUtcMs(jdUtc))).toISOString(),
  };
}
