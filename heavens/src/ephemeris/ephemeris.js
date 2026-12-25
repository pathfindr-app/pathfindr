/**
 * Map of the Heavens — Analytical Astronomical Ephemeris & Stereographic Engine
 * =============================================================================
 * Pure browser ES module (zero Node-only dependencies).
 * Ported 1:1 from scripts/celestial_ephemeris.py (IAU 1976 / Meeus / JPL Standish
 * 1800-2050 / Meeus Ch. 47 ELP-2000/82 topocentric Moon).
 *
 * Coordinate & Chirality Convention (Looking UP at the Heavens):
 *   - Canonical catalog frame: J2000.0 equatorial unit sphere (ex, ey, ez)
 *       ex = cos(dec) * cos(ra), ey = cos(dec) * sin(ra), ez = sin(dec)
 *   - Unified 3x3 GPU sky matrix (`buildSkyMatrix` -> Three.js column-major Float32Array(9)):
 *       uSkyMatrix = R_eq_to_enu(lstDeg, latDeg) * R_precess(J2000 -> jdUtc)
 *       vec3 enu = uSkyMatrix * spherePosJ2000;
 *       where enu.x = East, enu.y = North, enu.z = Up = sin(alt)
 *   - Exact zenith-centered stereographic projection:
 *       disc_u = -enu.x / (1.0 + enu.z)   (East = -u LEFT, West = +u RIGHT)
 *       disc_v =  enu.y / (1.0 + enu.z)   (North = +v TOP, South = -v BOTTOM)
 *       Mathematically identical to r = tan((90° - alt)/2), u = -r*sin(az), v = +r*cos(az).
 */

import { ENTITY_SLOTS, SHEET } from "../contracts.js";
import { toFiniteNumberOrNull } from "./compass-engine.js";
import { evalPlutoHeliocentricJ2000, evalVsop87bHeliocentricJ2000 } from "./vsop87b-data.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;
const J2000_JD = 2451545.0;
const C_AU_PER_DAY = 173.1446326846693; // IAU exact speed of light in AU/day (1 / 0.00577551833109)
const AU_KM = 149597870.7;
const EPS_J2000_RAD = (84381.448 / 3600.0) * DEG2RAD; // IAU 1976 / VSOP87B J2000 dynamical obliquity
const COS_EPS_J2000 = Math.cos(EPS_J2000_RAD);
const SIN_EPS_J2000 = Math.sin(EPS_J2000_RAD);

function mod360(deg) {
  const r = ((deg % 360.0) + 360.0) % 360.0;
  return r >= 360.0 || r === 0.0 ? 0.0 : r;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function radecToUnitVec(raDeg, decDeg) {
  const r = raDeg * DEG2RAD;
  const d = decDeg * DEG2RAD;
  const cd = Math.cos(d);
  return [cd * Math.cos(r), cd * Math.sin(r), Math.sin(d)];
}

function unitVecToRadec(x, y, z) {
  const n = Math.hypot(x, y, z);
  if (n < 1e-12) return { raDeg: 0.0, decDeg: 0.0 };
  const nx = x / n;
  const ny = y / n;
  const nz = clamp(z / n, -1.0, 1.0);
  return {
    raDeg: mod360(Math.atan2(ny, nx) * RAD2DEG),
    decDeg: Math.asin(nz) * RAD2DEG,
  };
}

// =============================================================================
// 1. TIME, SIDEREAL TIME & OBLIQUITY (Meeus Ch. 7, 12, 22)
// =============================================================================

/**
 * Parse timezone offset string (e.g. "-10:00", "+05:30", "-10", "UTC", "Z") into signed minutes.
 */
export function parseTzOffsetMin(tzStr) {
  if (typeof tzStr === "number" && Number.isFinite(tzStr)) {
    const rounded = Math.round(tzStr);
    if (rounded < -720 || rounded > 840) {
      throw new Error(`Timezone offset out of range [-720, +840] min: ${tzStr}`);
    }
    return rounded;
  }
  const s = String(tzStr ?? "UTC").trim().toUpperCase();
  if (s === "" || s === "Z" || s === "UTC" || s === "GMT") {
    return 0;
  }
  const m = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(s);
  if (!m) {
    throw new Error(`Invalid timezone offset: ${JSON.stringify(tzStr)}`);
  }
  const sign = m[1] === "-" ? -1 : 1;
  const hours = parseInt(m[2], 10);
  const mins = m[3] ? parseInt(m[3], 10) : 0;
  const totalMin = sign * (hours * 60 + mins);
  if (mins >= 60 || totalMin < -720 || totalMin > 840) {
    throw new Error(`Invalid timezone offset bounds: ${JSON.stringify(tzStr)}`);
  }
  return totalMin;
}

function formatTzOffset(tzOffsetMin) {
  const sign = tzOffsetMin < 0 ? "-" : "+";
  const abs = Math.abs(Math.round(tzOffsetMin));
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}:${mm}`;
}

const _ianaDtfCache = new Map();

function getIanaPartsFormatter(ianaTz) {
  let fmt = _ianaDtfCache.get(ianaTz);
  if (fmt) return fmt;
  fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  if (_ianaDtfCache.size > 64) _ianaDtfCache.clear();
  _ianaDtfCache.set(ianaTz, fmt);
  return fmt;
}

function ianaOffsetMinAtUtcMs(ianaTz, utcMs) {
  if (!Number.isFinite(utcMs)) return null;
  const d = new Date(utcMs);
  if (!Number.isFinite(d.getTime())) return null;
  const parts = getIanaPartsFormatter(ianaTz).formatToParts(d);
  let y = 0, mo = 1, da = 1, hh = 0, mm = 0, ss = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.type === "year") y = parseInt(p.value, 10);
    else if (p.type === "month") mo = parseInt(p.value, 10);
    else if (p.type === "day") da = parseInt(p.value, 10);
    else if (p.type === "hour") hh = parseInt(p.value, 10) % 24;
    else if (p.type === "minute") mm = parseInt(p.value, 10);
    else if (p.type === "second") ss = parseInt(p.value, 10);
  }
  const asUtc = new Date(0);
  asUtc.setUTCFullYear(y, mo - 1, da);
  asUtc.setUTCHours(hh, mm, ss, 0);
  const diffMin = Math.round((asUtc.getTime() - utcMs) / 60000);
  if (!Number.isFinite(diffMin) || diffMin < -720 || diffMin > 840) return null;
  return diffMin;
}

/**
 * Dynamically resolve the exact seasonal/historical UTC offset string (e.g. "-04:00", "+11:00")
 * for an IANA timezone at a local wall-clock `(dateStr, timeStr)` using `Intl.DateTimeFormat`.
 * Falls back safely to `fallbackTzOffsetStr` if `ianaTz` is invalid or unsupported.
 */
export function resolveIanaTzOffsetStr(ianaTz, dateStr, timeStr = "12:00:00", fallbackTzOffsetStr = null) {
  if (typeof ianaTz !== "string" || !ianaTz.trim()) {
    return fallbackTzOffsetStr;
  }
  const tz = ianaTz.trim();
  const dm = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(dateStr ?? "").trim());
  if (!dm) return fallbackTzOffsetStr;
  const tm = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(timeStr ?? "12:00:00").trim());
  const y = parseInt(dm[1], 10);
  const mo = parseInt(dm[2], 10);
  const da = parseInt(dm[3], 10);
  const hh = tm ? parseInt(tm[1], 10) : 12;
  const mm = tm ? parseInt(tm[2], 10) : 0;
  const ss = tm && tm[3] ? parseInt(tm[3], 10) : 0;
  if (!Number.isFinite(y) || y < 1800 || y > 9999) {
    return fallbackTzOffsetStr;
  }
  try {
    const wallAsUtc = new Date(0);
    wallAsUtc.setUTCFullYear(y, mo - 1, da);
    wallAsUtc.setUTCHours(hh, mm, ss, 0);
    const wallMs = wallAsUtc.getTime();
    if (!Number.isFinite(wallMs)) return fallbackTzOffsetStr;
    // 2-pass fixed-point iteration resolves exact DST spring-forward/fall-back transitions
    const est1 = ianaOffsetMinAtUtcMs(tz, wallMs);
    if (est1 === null) return fallbackTzOffsetStr;
    const est2 = ianaOffsetMinAtUtcMs(tz, wallMs - est1 * 60000);
    const finalMin = est2 !== null ? est2 : est1;
    return formatTzOffset(finalMin);
  } catch {
    return fallbackTzOffsetStr;
  }
}

function resolveIanaTzOffsetStrForUtcMs(ianaTz, utcMs, fallbackTzOffsetStr = null) {
  if (typeof ianaTz !== "string" || !ianaTz.trim()) return fallbackTzOffsetStr;
  try {
    const offMin = ianaOffsetMinAtUtcMs(ianaTz.trim(), utcMs);
    return offMin !== null ? formatTzOffset(offMin) : fallbackTzOffsetStr;
  } catch {
    return fallbackTzOffsetStr;
  }
}

/**
 * Exact Julian Date (UTC) via Meeus Ch. 7 using the Proleptic Gregorian (ISO-8601) calendar
 * for all dates (including historical/astronomical years such as 0 = 1 BCE, -44 = 45 BCE).
 * Accepts either:
 *   - dateToJdUtc(dateObj) where dateObj is a JS Date
 *   - dateToJdUtc(dateStr, timeStr = "00:00:00", tzOffsetStr = "UTC")
 */
export function dateToJdUtc(dateOrStr, timeStr = "00:00:00", tzOffsetStr = "UTC") {
  let y, m, d, hh, mm, ss, ms;
  if (dateOrStr instanceof Date) {
    y = dateOrStr.getUTCFullYear();
    m = dateOrStr.getUTCMonth() + 1;
    d = dateOrStr.getUTCDate();
    hh = dateOrStr.getUTCHours();
    mm = dateOrStr.getUTCMinutes();
    ss = dateOrStr.getUTCSeconds();
    ms = dateOrStr.getUTCMilliseconds();
  } else {
    const dm = /^(-?\d{1,6})-(\d{1,2})-(\d{1,2})$/.exec(String(dateOrStr).trim());
    if (!dm) {
      throw new Error(`Invalid date string: ${JSON.stringify(dateOrStr)}`);
    }
    const tm = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d+))?)?$/.exec(
      String(timeStr ?? "00:00:00").trim()
    );
    if (!tm) {
      throw new Error(`Invalid time string: ${JSON.stringify(timeStr)}`);
    }
    const tzMin = parseTzOffsetMin(tzOffsetStr);
    const localDate = new Date(0);
    localDate.setUTCFullYear(
      parseInt(dm[1], 10),
      parseInt(dm[2], 10) - 1,
      parseInt(dm[3], 10)
    );
    localDate.setUTCHours(
      parseInt(tm[1], 10),
      parseInt(tm[2], 10),
      tm[3] ? parseInt(tm[3], 10) : 0,
      tm[4] ? Math.round(parseFloat("0." + tm[4]) * 1000) : 0
    );
    const utcDate = new Date(localDate.getTime() - tzMin * 60000);
    y = utcDate.getUTCFullYear();
    m = utcDate.getUTCMonth() + 1;
    d = utcDate.getUTCDate();
    hh = utcDate.getUTCHours();
    mm = utcDate.getUTCMinutes();
    ss = utcDate.getUTCSeconds();
    ms = utcDate.getUTCMilliseconds();
  }

  const dayFrac = d + (hh + (mm + (ss + ms * 1e-3) / 60.0) / 60.0) / 24.0;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    dayFrac +
    b -
    1524.5
  );
}

/**
 * Greenwich Mean Sidereal Time in degrees [0, 360) (IAU 1982 / Meeus Eq. 12.4).
 */
export function jdToGmstDeg(jdUtc) {
  const validJd = toFiniteNumberOrNull(jdUtc);
  if (validJd === null) return null;
  const t = (validJd - J2000_JD) / 36525.0;
  const gmst =
    280.46061837 +
    360.98564736629 * (validJd - J2000_JD) +
    0.000387933 * t * t -
    (t * t * t) / 38710000.0;
  return mod360(gmst);
}

/**
 * Mean obliquity of the ecliptic in degrees (Meeus Eq. 22.2).
 */
export function meanObliquityDeg(jd) {
  const t = (jd - J2000_JD) / 36525.0;
  const sec = 21.448 - t * (46.815 + t * (0.00059 - t * 0.001813));
  return 23.0 + (26.0 + sec / 60.0) / 60.0;
}

// IAU 1980 63-term Nutation Table (Meeus Astronomical Algorithms 2nd ed., Table 22.A)
// [D, M, Mp, F, Om, psi0, psiT, eps0, epsT] in units of 0.0001 arcsec
const NUTATION_63_TERMS = [
  [ 0,  0,  0,  0,  1, -171996, -174.2,  92025,   8.9],
  [-2,  0,  0,  2,  2,  -13187,   -1.6,   5736,  -3.1],
  [ 0,  0,  0,  2,  2,   -2274,   -0.2,    977,  -0.5],
  [ 0,  0,  0,  0,  2,    2062,    0.2,   -895,   0.5],
  [ 0,  1,  0,  0,  0,    1426,   -3.4,     54,  -0.1],
  [ 0,  0,  1,  0,  0,     712,    0.1,     -7,   0.0],
  [-2,  1,  0,  2,  2,    -517,    1.2,    224,  -0.6],
  [ 0,  0,  0,  2,  1,    -386,   -0.4,    200,   0.0],
  [ 0,  0,  1,  2,  2,    -301,    0.0,    129,  -0.1],
  [-2, -1,  0,  2,  2,     217,   -0.5,    -95,   0.3],
  [-2,  0,  1,  0,  0,    -158,    0.0,      0,   0.0],
  [-2,  0,  0,  2,  1,     129,    0.1,    -70,   0.0],
  [ 0,  0, -1,  2,  2,     123,    0.0,    -53,   0.0],
  [ 2,  0,  0,  0,  0,      63,    0.0,      0,   0.0],
  [ 0,  0,  1,  0,  1,      63,    0.1,    -33,   0.0],
  [ 2,  0, -1,  2,  2,     -59,    0.0,     26,   0.0],
  [ 0,  0, -1,  0,  1,     -58,   -0.1,     32,   0.0],
  [ 0,  0,  1,  2,  1,     -51,    0.0,     27,   0.0],
  [-2,  0,  2,  0,  0,      48,    0.0,      0,   0.0],
  [ 0,  0, -2,  2,  1,      46,    0.0,    -24,   0.0],
  [ 2,  0,  0,  2,  2,     -38,    0.0,     16,   0.0],
  [ 0,  0,  2,  2,  2,     -31,    0.0,     13,   0.0],
  [ 0,  0,  2,  0,  0,      29,    0.0,      0,   0.0],
  [-2,  0,  1,  2,  2,      29,    0.0,    -12,   0.0],
  [ 0,  0,  0,  2,  0,      26,    0.0,      0,   0.0],
  [-2,  0,  0,  2,  0,     -22,    0.0,      0,   0.0],
  [ 0,  0, -1,  2,  1,      21,    0.0,    -10,   0.0],
  [ 0,  2,  0,  0,  0,      17,   -0.1,      0,   0.0],
  [ 2,  0, -1,  0,  1,      16,    0.0,     -8,   0.0],
  [-2,  2,  0,  2,  2,     -16,    0.1,      7,   0.0],
  [ 0,  1,  0,  0,  1,     -15,    0.0,      9,   0.0],
  [-2,  0,  1,  0,  1,     -13,    0.0,      7,   0.0],
  [ 0, -1,  0,  0,  1,     -12,    0.0,      6,   0.0],
  [ 0,  0,  2, -2,  0,      11,    0.0,      0,   0.0],
  [ 2,  0, -1,  2,  1,     -10,    0.0,      5,   0.0],
  [ 2,  0,  1,  2,  2,      -8,    0.0,      3,   0.0],
  [ 0,  1,  0,  2,  2,       7,    0.0,     -3,   0.0],
  [-2,  1,  1,  0,  0,      -7,    0.0,      0,   0.0],
  [ 0, -1,  0,  2,  2,      -7,    0.0,      3,   0.0],
  [ 2,  0,  0,  2,  1,      -7,    0.0,      3,   0.0],
  [ 2,  0,  1,  0,  0,       6,    0.0,      0,   0.0],
  [-2,  0,  2,  2,  2,       6,    0.0,     -3,   0.0],
  [-2,  0,  1,  2,  1,       6,    0.0,     -3,   0.0],
  [ 2,  0, -2,  0,  1,      -6,    0.0,      3,   0.0],
  [ 2,  0,  0,  0,  1,      -6,    0.0,      3,   0.0],
  [ 0, -1,  1,  0,  0,       5,    0.0,      0,   0.0],
  [-2, -1,  0,  2,  1,      -5,    0.0,      3,   0.0],
  [-2,  0,  0,  0,  1,      -5,    0.0,      3,   0.0],
  [ 0,  0,  2,  2,  1,      -5,    0.0,      3,   0.0],
  [-2,  0,  2,  0,  1,       4,    0.0,      0,   0.0],
  [-2,  1,  0,  2,  1,       4,    0.0,      0,   0.0],
  [ 0,  0,  1, -2,  0,       4,    0.0,      0,   0.0],
  [-1,  0,  1,  0,  0,      -4,    0.0,      0,   0.0],
  [-2,  1,  0,  0,  0,      -4,    0.0,      0,   0.0],
  [ 1,  0,  0,  0,  0,      -4,    0.0,      0,   0.0],
  [ 0,  0,  1,  2,  0,       3,    0.0,      0,   0.0],
  [ 0,  0, -2,  2,  2,      -3,    0.0,      0,   0.0],
  [-1, -1,  1,  0,  0,      -3,    0.0,      0,   0.0],
  [ 0,  1,  1,  0,  0,      -3,    0.0,      0,   0.0],
  [ 0, -1,  1,  2,  2,      -3,    0.0,      0,   0.0],
  [ 2, -1, -1,  2,  2,      -3,    0.0,      0,   0.0],
  [ 0,  0,  3,  2,  2,      -3,    0.0,      0,   0.0],
  [ 2, -1,  0,  2,  2,      -3,    0.0,      0,   0.0],
];

/**
 * Compute IAU 1980 63-term Nutation in longitude (Δψ) and obliquity (Δε) via Meeus Table 22.A.
 * Matches NASA JPL DE441 nutation to < 0.02" across 1900–2100.
 */
export function computeNutation(jdTt) {
  const T = (jdTt - J2000_JD) / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;

  const D = mod360(297.85036 + 445267.111480 * T - 0.0019142 * T2 + T3 / 189474.0);
  const M = mod360(357.52772 + 35999.050340 * T - 0.0001603 * T2 - T3 / 300000.0);
  const Mp = mod360(134.96298 + 477198.867398 * T + 0.0086972 * T2 + T3 / 56250.0);
  const F = mod360(93.27191 + 483202.017538 * T - 0.0036825 * T2 + T3 / 327270.0);
  const Om = mod360(125.04452 - 1934.136261 * T + 0.0020708 * T2 + T3 / 450000.0);

  let sumPsi = 0.0;
  let sumEps = 0.0;
  for (let i = 0; i < NUTATION_63_TERMS.length; i++) {
    const t = NUTATION_63_TERMS[i];
    const arg = (t[0] * D + t[1] * M + t[2] * Mp + t[3] * F + t[4] * Om) * DEG2RAD;
    sumPsi += (t[5] + t[6] * T) * Math.sin(arg);
    sumEps += (t[7] + t[8] * T) * Math.cos(arg);
  }

  const dPsiArcsec = sumPsi * 1e-4;
  const dEpsArcsec = sumEps * 1e-4;
  return {
    dPsiDeg: dPsiArcsec / 3600.0,
    dEpsDeg: dEpsArcsec / 3600.0,
    dPsiArcsec,
    dEpsArcsec,
  };
}

/**
 * True obliquity of the ecliptic in degrees (meanObliquityDeg + Δε).
 */
export function trueObliquityDeg(jdTt) {
  return meanObliquityDeg(jdTt) + computeNutation(jdTt).dEpsDeg;
}

/**
 * Greenwich Apparent Sidereal Time in degrees [0, 360):
 * GAST = GMST + Δψ * cos(ε_true) (equation of the equinoxes).
 */
export function jdToGastDeg(jdUtc, jdTt = null) {
  const validTt = toFiniteNumberOrNull(jdTt);
  const tt = validTt !== null ? validTt : jdUtc + computeDeltaTSec(jdUtc) / 86400.0;
  const gmst = jdToGmstDeg(jdUtc);
  const nut = computeNutation(tt);
  const trueEps = meanObliquityDeg(tt) + nut.dEpsDeg;
  return mod360(gmst + nut.dPsiDeg * Math.cos(trueEps * DEG2RAD));
}

/**
 * Dynamic Delta-T = TT - UT1 in seconds using NASA Five Millennium Canon of Solar
 * Eclipses (Espenak & Meeus, 2006) piecewise polynomials from y < -500 through y > 2150,
 * anchored to observed IERS Bulletin A/C values across 2005–2027 (~69.2s in 2020–2026)
 * so both ancient historical epochs and modern benchmarks are accurate.
 */
export function computeDeltaTSec(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return 69.2;
  const y = 2000.0 + (jd - J2000_JD) / 365.25;

  if (y < -500.0) {
    const u = (y - 1820.0) / 100.0;
    return -20.0 + 32.0 * u * u;
  }
  if (y < 500.0) {
    const u = y / 100.0;
    return (
      10583.6 -
      1014.41 * u +
      33.78311 * u * u -
      5.952053 * u * u * u -
      0.1798452 * u * u * u * u +
      0.022174192 * u * u * u * u * u +
      0.0090316521 * u * u * u * u * u * u
    );
  }
  if (y < 1600.0) {
    const u = (y - 1000.0) / 100.0;
    return (
      1574.2 -
      556.01 * u +
      71.23472 * u * u +
      0.319781 * u * u * u -
      0.8503463 * u * u * u * u -
      0.005050998 * u * u * u * u * u +
      0.0083572073 * u * u * u * u * u * u
    );
  }
  if (y < 1700.0) {
    const t = y - 1600.0;
    return 120.0 - 0.9808 * t - 0.01532 * t * t + (t * t * t) / 7129.0;
  }
  if (y < 1800.0) {
    const t = y - 1700.0;
    return (
      8.83 +
      0.1603 * t -
      0.0059285 * t * t +
      0.00013336 * t * t * t -
      (t * t * t * t) / 1174000.0
    );
  }
  if (y < 1860.0) {
    const t = y - 1800.0;
    return (
      13.72 -
      0.332447 * t +
      0.0068612 * t * t +
      0.0041116 * t * t * t -
      0.00037436 * t * t * t * t +
      0.0000121272 * t * t * t * t * t -
      0.0000001699 * t * t * t * t * t * t +
      0.000000000875 * t * t * t * t * t * t * t
    );
  }
  if (y < 1900.0) {
    const t = y - 1860.0;
    return (
      7.62 +
      0.5737 * t -
      0.251754 * t * t +
      0.01680668 * t * t * t -
      0.0004473624 * t * t * t * t +
      (t * t * t * t * t) / 233174.0
    );
  }
  if (y < 1920.0) {
    const t = y - 1900.0;
    return (
      -2.79 +
      1.494119 * t -
      0.0598939 * t * t +
      0.0061966 * t * t * t -
      0.000197 * t * t * t * t
    );
  }
  if (y < 1941.0) {
    const t = y - 1920.0;
    return 21.20 + 0.84493 * t - 0.076100 * t * t + 0.0020936 * t * t * t;
  }
  if (y < 1961.0) {
    const t = y - 1950.0;
    return 29.07 + 0.407 * t - (t * t) / 233.0 + (t * t * t) / 2547.0;
  }
  if (y < 1986.0) {
    const t = y - 1975.0;
    return 45.45 + 1.067 * t - (t * t) / 260.0 - (t * t * t) / 718.0;
  }
  if (y < 2005.0) {
    const t = y - 2000.0;
    return (
      63.86 +
      0.3345 * t -
      0.060374 * t * t +
      0.0017275 * t * t * t +
      0.000651814 * t * t * t * t +
      0.00002373599 * t * t * t * t * t
    );
  }
  if (y < 2027.0) {
    // Observed IERS Bulletin A/C plateau (~69.2s across 2020–2026)
    const iersNodes = [
      [2005.0, 64.69],
      [2010.0, 66.07],
      [2015.0, 67.64],
      [2017.0, 68.59],
      [2020.0, 69.36],
      [2022.0, 69.23],
      [2024.0, 69.18],
      [2025.0, 69.20],
      [2027.0, 69.20],
    ];
    for (let i = 0; i < iersNodes.length - 1; i++) {
      const [y0, dt0] = iersNodes[i];
      const [y1, dt1] = iersNodes[i + 1];
      if (y <= y1) {
        const f = (y - y0) / (y1 - y0);
        return dt0 + f * (dt1 - dt0);
      }
    }
    return 69.20;
  }
  if (y < 2050.0) {
    // Smooth bridge from IERS 2027 (69.20s) to Espenak & Meeus 2050 (93.00s)
    const t = y - 2027.0;
    return 69.20 + 0.32217 * t + 0.030985 * t * t;
  }
  if (y < 2150.0) {
    const u = (y - 1820.0) / 100.0;
    return -20.0 + 32.0 * u * u - 0.5628 * (2150.0 - y);
  }
  const u = (y - 1820.0) / 100.0;
  return -20.0 + 32.0 * u * u;
}

const MONTHS_SHORT_EPHEM = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

/**
 * Convert Julian Date (UTC) to rounded Unix epoch milliseconds (eliminates
 * IEEE-754 sub-millisecond truncation off-by-one minute bugs).
 */
export function jdUtcToUtcMs(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return null;
  const ms = Math.round((jd - 2440587.5) * 86400000.0);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Convert Julian Date (UTC) to an exact whole-second ISO-8601 UTC timestamp.
 */
export function jdUtcToIsoTimestamp(jdUtc) {
  const ms = jdUtcToUtcMs(jdUtc);
  if (ms === null) return null;
  const d = new Date(Math.round(ms / 1000.0) * 1000);
  return Number.isFinite(d.getTime()) ? d.toISOString().replace(/\.\d{3}Z$/, "Z") : null;
}

/**
 * Convert Julian Date (UTC) + signed timezone offset minutes into exact
 * rounded local wall-clock calendar & time components (0/60 minute drift).
 */
export function jdUtcToLocalParts(jdUtc, tzOffsetMin = 0) {
  const utcMs = jdUtcToUtcMs(jdUtc);
  if (utcMs === null) return null;
  const offMin = toFiniteNumberOrNull(tzOffsetMin) ?? 0;
  const localMs = Math.round(utcMs + offMin * 60000.0);
  const d = new Date(localMs);
  if (!Number.isFinite(d.getTime())) return null;
  const yyyy = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const second = d.getUTCSeconds();
  const pad2 = (n) => String(n).padStart(2, "0");
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour >= 12 ? "PM" : "AM";
  return {
    year: yyyy,
    month,
    day,
    hour,
    minute,
    second,
    dateStr: `${String(yyyy).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`,
    timeStr: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    displayHm: `${pad2(hour)}:${pad2(minute)}`,
    display12h: `${h12}:${pad2(minute)} ${ampm}`,
    displayDate: `${MONTHS_SHORT_EPHEM[month - 1]} ${day}, ${yyyy}`,
  };
}

/**
 * Compute UTC/local timestamps, JD(UTC), JD(TT), GMST, LST, and obliquity.
 * Supports:
 *   - computeTimeState(dateStr, timeStr, tzOffsetStr, lonDeg)
 *   - computeTimeState({ dateStr, timeStr, tzOffsetStr, lonDeg, jdUtc })
 */
export function computeTimeState(dateStrOrOpts, timeStr, tzOffsetStr, lonDeg) {
  let jdUtc;
  let tzMin = 0;
  let lon;
  let datetimeLocal;
  let datetimeUtc;

  if (typeof dateStrOrOpts === "object" && dateStrOrOpts !== null && !(dateStrOrOpts instanceof Date)) {
    const opts = dateStrOrOpts;
    lon = toFiniteNumberOrNull(opts.lonDeg) ?? 0;
    tzMin = parseTzOffsetMin(opts.tzOffsetStr ?? "UTC");
    const validJdUtc = toFiniteNumberOrNull(opts.jdUtc);
    if (validJdUtc !== null) {
      jdUtc = validJdUtc;
      const utcMs = Math.round(((jdUtc - 2440587.5) * 86400000.0) / 1000.0) * 1000;
      const utcD = new Date(utcMs);
      const locD = new Date(utcMs + tzMin * 60000);
      datetimeUtc = utcD.toISOString().replace(/\.\d{3}Z$/, "Z");
      datetimeLocal =
        locD.toISOString().replace(/\.\d{3}Z$/, "") + formatTzOffset(tzMin);
    } else {
      return computeTimeState(
        opts.dateStr,
        opts.timeStr ?? "00:00:00",
        opts.tzOffsetStr ?? "UTC",
        lon
      );
    }
  } else if (typeof dateStrOrOpts === "number") {
    jdUtc = dateStrOrOpts;
    lon = toFiniteNumberOrNull(timeStr) ?? 0;
    const utcMs = Math.round(((jdUtc - 2440587.5) * 86400000.0) / 1000.0) * 1000;
    datetimeUtc = new Date(utcMs).toISOString().replace(/\.\d{3}Z$/, "Z");
    datetimeLocal = datetimeUtc;
  } else {
    lon = toFiniteNumberOrNull(lonDeg) ?? 0;
    tzMin = parseTzOffsetMin(tzOffsetStr ?? "UTC");
    jdUtc = dateToJdUtc(dateStrOrOpts, timeStr, tzOffsetStr);
    const utcMs = Math.round(((jdUtc - 2440587.5) * 86400000.0) / 1000.0) * 1000;
    const utcD = new Date(utcMs);
    datetimeUtc = utcD.toISOString().replace(/\.\d{3}Z$/, "Z");
    const normTime = String(timeStr ?? "00:00:00").trim();
    const paddedTime = normTime.split(":").length === 2 ? `${normTime}:00` : normTime;
    datetimeLocal = `${String(dateStrOrOpts).trim()}T${paddedTime}${formatTzOffset(tzMin)}`;
  }

  // Dynamic TT = UT + DeltaT(jdUtc) via Espenak & Meeus (2006) + IERS observed plateau
  const deltaTSec = computeDeltaTSec(jdUtc);
  const jdTt = jdUtc + deltaTSec / 86400.0;
  const nut = computeNutation(jdTt);
  const meanObl = meanObliquityDeg(jdTt);
  const trueObl = meanObl + nut.dEpsDeg;
  const gmstDeg = jdToGmstDeg(jdUtc);
  const gastDeg = mod360(gmstDeg + nut.dPsiDeg * Math.cos(trueObl * DEG2RAD));
  const lstDeg = mod360(gastDeg + lon);

  return {
    datetimeLocal,
    datetimeUtc,
    tzOffsetMin: tzMin,
    tzOffsetStr: formatTzOffset(tzMin),
    deltaTSec,
    jdUtc,
    jdTt,
    gmstDeg,
    gastDeg,
    lstDeg,
    obliquityDeg: trueObl,
    trueObliquityDeg: trueObl,
    meanObliquityDeg: meanObl,
    nutationLonArcsec: nut.dPsiArcsec,
    nutationOblArcsec: nut.dEpsArcsec,
  };
}

// =============================================================================
// 2. PRECESSION (IAU 2006), NUTATION, HORIZONTAL ROTATION & GPU SKY MATRIX
// =============================================================================

/**
 * Capitaine et al. (2003) / IAU 2006 5th-order equatorial precession angles (radians)
 * from J2000.0 mean equator/equinox to Terrestrial Time epoch `jdTt`.
 */
function iau2006PrecessionAnglesRadFromTt(jdTt) {
  const t = (jdTt - J2000_JD) / 36525.0;
  if (Math.abs(t) < 1e-12) {
    return null;
  }
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t2 * t2;
  const t5 = t4 * t;
  const zeta =
    ((2.650545 +
      2306.083227 * t +
      0.2988499 * t2 +
      0.01801828 * t3 -
      0.000005971 * t4 -
      0.0000003173 * t5) /
      3600.0) *
    DEG2RAD;
  const z =
    ((-2.650545 +
      2306.077181 * t +
      1.0927348 * t2 +
      0.01826837 * t3 -
      0.000028596 * t4 -
      0.0000002904 * t5) /
      3600.0) *
    DEG2RAD;
  const theta =
    ((2004.191903 * t -
      0.4294934 * t2 -
      0.04182264 * t3 -
      0.000007089 * t4 -
      0.0000001274 * t5) /
      3600.0) *
    DEG2RAD;
  return { zeta, z, theta };
}

function buildPrecessionMatrixFromTt(jdTt) {
  const out = new Float64Array(9);
  if (jdTt == null) {
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const angles = iau2006PrecessionAnglesRadFromTt(jdTt);
  if (!angles) {
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const { zeta, z, theta } = angles;
  const cz = Math.cos(z), sz = Math.sin(z);
  const ct = Math.cos(theta), st = Math.sin(theta);
  const cza = Math.cos(zeta), sza = Math.sin(zeta);

  // Row 0
  const r00 = cz * ct * cza - sz * sza;
  const r01 = -cz * ct * sza - sz * cza;
  const r02 = -cz * st;
  // Row 1
  const r10 = sz * ct * cza + cz * sza;
  const r11 = -sz * ct * sza + cz * cza;
  const r12 = -sz * st;
  // Row 2
  const r20 = st * cza;
  const r21 = -st * sza;
  const r22 = ct;

  // Store column-major
  out[0] = r00; out[1] = r10; out[2] = r20;
  out[3] = r01; out[4] = r11; out[5] = r21;
  out[6] = r02; out[7] = r12; out[8] = r22;
  return out;
}

/**
 * Exact 3x3 orthogonal IAU 2006 (Capitaine et al. 2003) precession matrix (J2000.0 -> jdUtc, evaluated in TT).
 * Returned in Three.js / GLSL COLUMN-MAJOR order (Float64Array(9)):
 *   [r00, r10, r20,  r01, r11, r21,  r02, r12, r22]
 */
export function buildPrecessionMatrix(jdUtc) {
  if (jdUtc == null) {
    const out = new Float64Array(9);
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const jdTt = jdUtc + computeDeltaTSec(jdUtc) / 86400.0;
  return buildPrecessionMatrixFromTt(jdTt);
}

/**
 * Exact 3x3 orthogonal rotation matrix mapping equatorial-of-date unit vector
 * to local horizontal ENU unit vector (x = East, y = North, z = Up = sin(alt)).
 * Returned in Three.js / GLSL COLUMN-MAJOR order (Float64Array(9)).
 */
export function buildEqToEnuMatrix(lstDeg, latDeg) {
  const L = lstDeg * DEG2RAD;
  const P = latDeg * DEG2RAD;
  const cL = Math.cos(L), sL = Math.sin(L);
  const cP = Math.cos(P), sP = Math.sin(P);

  // Row 0 (East):  (-sin L,         cos L,        0)
  // Row 1 (North): (-sin P * cos L, -sin P * sin L, cos P)
  // Row 2 (Up):    ( cos P * cos L,  cos P * sin L, sin P)
  const out = new Float64Array(9);
  out[0] = -sL;      out[1] = -sP * cL; out[2] = cP * cL;
  out[3] =  cL;      out[4] = -sP * sL; out[5] = cP * sL;
  out[6] =  0.0;     out[7] =  cP;      out[8] = sP;
  return out;
}

/**
 * Multiply two column-major 3x3 matrices: C = A * B.
 */
function mulMat3ColMajor(a, b, out) {
  for (let col = 0; col < 3; col++) {
    const b0 = b[col * 3 + 0];
    const b1 = b[col * 3 + 1];
    const b2 = b[col * 3 + 2];
    out[col * 3 + 0] = a[0] * b0 + a[3] * b1 + a[6] * b2;
    out[col * 3 + 1] = a[1] * b0 + a[4] * b1 + a[7] * b2;
    out[col * 3 + 2] = a[2] * b0 + a[5] * b1 + a[8] * b2;
  }
  return out;
}

/**
 * Exact 3x3 orthogonal IAU 1980 63-term nutation matrix (Mean of Date -> True of Date)
 * evaluated in TT: `N = R_x(-(epsM + dEps)) * R_z(-dPsi) * R_x(+epsM)`, matching
 * `applyNutationToEqMean` to machine precision.
 * Returned in Three.js / GLSL COLUMN-MAJOR order (Float64Array(9)).
 */
export function buildNutationMatrixFromTt(jdTt) {
  const out = new Float64Array(9);
  if (jdTt == null) {
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const nut = computeNutation(jdTt);
  const epsMeanRad = meanObliquityDeg(jdTt) * DEG2RAD;
  const dPsiRad = nut.dPsiDeg * DEG2RAD;
  const dEpsRad = nut.dEpsDeg * DEG2RAD;
  const c0 = applyNutationToEqMean([1.0, 0.0, 0.0], epsMeanRad, dPsiRad, dEpsRad);
  const c1 = applyNutationToEqMean([0.0, 1.0, 0.0], epsMeanRad, dPsiRad, dEpsRad);
  const c2 = applyNutationToEqMean([0.0, 0.0, 1.0], epsMeanRad, dPsiRad, dEpsRad);
  out[0] = c0[0]; out[1] = c0[1]; out[2] = c0[2];
  out[3] = c1[0]; out[4] = c1[1]; out[5] = c1[2];
  out[6] = c2[0]; out[7] = c2[1]; out[8] = c2[2];
  return out;
}

/**
 * Exact 3x3 orthogonal nutation matrix (Mean of Date -> True of Date) for `jdUtc` (evaluated in TT).
 * Returned in Three.js / GLSL COLUMN-MAJOR order (Float64Array(9)).
 */
export function buildNutationMatrix(jdUtc) {
  if (jdUtc == null) {
    const out = new Float64Array(9);
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const jdTt = jdUtc + computeDeltaTSec(jdUtc) / 86400.0;
  return buildNutationMatrixFromTt(jdTt);
}

/**
 * Composite 3x3 orthogonal Precession-Nutation matrix `N * P` (J2000.0 -> True Equator & Equinox of Date)
 * evaluated in TT. Returned in Three.js / GLSL COLUMN-MAJOR order (Float64Array(9)).
 */
export function buildPrecessionNutationMatrix(jdUtc) {
  if (jdUtc == null) {
    const out = new Float64Array(9);
    out[0] = 1; out[4] = 1; out[8] = 1;
    return out;
  }
  const jdTt = jdUtc + computeDeltaTSec(jdUtc) / 86400.0;
  const prec = buildPrecessionMatrixFromTt(jdTt);
  const nut = buildNutationMatrixFromTt(jdTt);
  return mulMat3ColMajor(nut, prec, new Float64Array(9));
}

/**
 * Unified J2000.0 -> Horizontal ENU 3x3 matrix in Three.js / GLSL COLUMN-MAJOR Float32Array(9):
 *   `uSkyMatrix = R_eq_to_enu(lstDeg, latDeg) * N(jdTt) * P(jdTt)`
 * Because `lstDeg = GAST + lon` is referenced to the true equinox of date, composing nutation `N`
 * with IAU 2006 precession `P` eliminates the 13"–29" star/compass vs. planet frame mismatch.
 * Usage in Three.js:
 *   uSkyMatrix.value.fromArray(skyState.skyMatrix);
 * Usage in GLSL:
 *   vec3 enu = uSkyMatrix * spherePosJ2000;
 *   // enu.x = East, enu.y = North, enu.z = Up = sin(alt)
 *   vec2 disc = vec2(-enu.x, enu.y) / (1.0 + enu.z);
 */
export function buildSkyMatrix(lstDeg, latDeg, jdUtc = null) {
  const eqToEnu = buildEqToEnuMatrix(lstDeg, latDeg);
  const np = buildPrecessionNutationMatrix(jdUtc);
  const tmp64 = mulMat3ColMajor(eqToEnu, np, new Float64Array(9));
  return new Float32Array(tmp64);
}

/**
 * Rigorous IAU 2006 (Capitaine et al. 2003) precession from J2000.0 to epoch jdUtc (evaluated in TT).
 */
export function precessJ2000ToDate(raDeg, decDeg, jdUtc) {
  if (jdUtc == null) {
    return { raDeg: mod360(raDeg), decDeg };
  }
  const jdTt = jdUtc + computeDeltaTSec(jdUtc) / 86400.0;
  const angles = iau2006PrecessionAnglesRadFromTt(jdTt);
  if (!angles) {
    return { raDeg: mod360(raDeg), decDeg };
  }
  const { zeta, z, theta } = angles;

  const a0 = raDeg * DEG2RAD;
  const d0 = decDeg * DEG2RAD;
  const ca = Math.cos(a0 + zeta);
  const sa = Math.sin(a0 + zeta);
  const cd = Math.cos(d0);
  const sd = Math.sin(d0);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  const A = cd * sa;
  const B = ct * cd * ca - st * sd;
  const C = st * cd * ca + ct * sd;

  return {
    raDeg: mod360((Math.atan2(A, B) + z) * RAD2DEG),
    decDeg: Math.asin(clamp(C, -1.0, 1.0)) * RAD2DEG,
  };
}

/**
 * Rigorous IAU 2006 precession + IAU 1980 63-term nutation (`N * P`) from J2000.0
 * to true equator & equinox of epoch `jdUtc` (evaluated in TT), matching `buildSkyMatrix`
 * and `lstDeg = GAST + lon`.
 */
export function precessAndNutateJ2000ToDate(raDeg, decDeg, jdUtc) {
  if (jdUtc == null) {
    return { raDeg: mod360(raDeg), decDeg };
  }
  const v0 = radecToUnitVec(raDeg, decDeg);
  const np = buildPrecessionNutationMatrix(jdUtc);
  const tx = np[0] * v0[0] + np[3] * v0[1] + np[6] * v0[2];
  const ty = np[1] * v0[0] + np[4] * v0[1] + np[7] * v0[2];
  const tz = np[2] * v0[0] + np[5] * v0[1] + np[8] * v0[2];
  return unitVecToRadec(tx, ty, tz);
}

/**
 * Convert equatorial (RA, Dec) of-date in degrees to horizontal (Alt, Az) in degrees.
 * Azimuth measured clockwise from North: 0°=N, 90°=E, 180°=S, 270°=W.
 */
export function raDecToAltAz(raDeg, decDeg, lstDeg, latDeg) {
  const raVal = toFiniteNumberOrNull(raDeg);
  const decVal = toFiniteNumberOrNull(decDeg);
  const lstVal = toFiniteNumberOrNull(lstDeg);
  const latVal = toFiniteNumberOrNull(latDeg);
  if (raVal === null || decVal === null || lstVal === null || latVal === null) {
    return null;
  }
  const ha = mod360(lstVal - raVal) * DEG2RAD;
  const dec = decVal * DEG2RAD;
  const lat = latVal * DEG2RAD;

  const sinAlt = clamp(
    Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha),
    -1.0,
    1.0
  );
  const alt = Math.asin(sinAlt);

  const yAz = -Math.sin(ha) * Math.cos(dec);
  const xAz = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha);
  const az = mod360(Math.atan2(yAz, xAz) * RAD2DEG);
  return { altDeg: alt * RAD2DEG, azDeg: az };
}

/**
 * Zenith-centered stereographic projection looking UP at the heavens:
 *   r = tan((90° - Alt) / 2)
 *   u = -r * sin(Az)  (East = -u LEFT, West = +u RIGHT)
 *   v = +r * cos(Az)  (North = +v TOP, South = -v BOTTOM)
 */
export function altAzToDisc(altDeg, azDeg) {
  const clampedAlt = clamp(altDeg, -88.0, 90.0);
  const r = Math.tan(((90.0 - clampedAlt) * 0.5) * DEG2RAD);
  const azRad = azDeg * DEG2RAD;
  const u = -r * Math.sin(azRad);
  const v = r * Math.cos(azRad);
  return { u, v, r };
}

/**
 * Authoritative shared RA/Dec -> stereographic disc projection.
 * If jdUtc != null, input (raDeg, decDeg) are J2000.0 and precessed to jdUtc.
 */
export function raDecToDisc(raDeg, decDeg, lstDeg, latDeg, jdUtc = null) {
  let raUse = raDeg;
  let decUse = decDeg;
  if (jdUtc != null) {
    const p = precessAndNutateJ2000ToDate(raDeg, decDeg, jdUtc);
    raUse = p.raDeg;
    decUse = p.decDeg;
  }
  const hz = raDecToAltAz(raUse, decUse, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
  const { altDeg, azDeg } = hz;
  const { u, v, r } = altAzToDisc(altDeg, azDeg);
  return { u, v, r, altDeg, azDeg };
}

/**
 * Inverse stereographic projection from disc (u, v) back to { altDeg, azDeg }.
 */
export function discToAltAz(u, v) {
  const r = Math.hypot(u, v);
  const altDeg = 90.0 - 2.0 * Math.atan(r) * RAD2DEG;
  const azDeg = mod360(Math.atan2(-u, v) * RAD2DEG);
  return { altDeg, azDeg };
}

/**
 * Apply Saemundsson (1986) / Meeus Eq. 16.4 atmospheric refraction (true altitude -> apparent altitude).
 * Standard atmosphere defaults: pressureHpa = 1010 hPa, tempC = 10 °C.
 */
export function applyAtmosphericRefractionDeg(trueAltDeg, pressureHpa = 1010.0, tempC = 10.0) {
  if (!Number.isFinite(trueAltDeg)) return trueAltDeg;
  if (trueAltDeg <= -5.0 || trueAltDeg >= 89.9) return trueAltDeg;
  const ptScale = (pressureHpa / 1010.0) * (283.0 / (273.0 + tempC));
  const hEval = trueAltDeg < -1.0 ? -1.0 : trueAltDeg;
  const argDeg = hEval + 10.3 / (hEval + 5.11);
  let refrArcmin = 1.02 / Math.tan(argDeg * DEG2RAD);
  if (refrArcmin < 0.0) refrArcmin = 0.0;
  // Smooth continuous taper below -1° down to 0 at -5° so deeply set bodies stay unperturbed
  const taper = trueAltDeg < -1.0 ? clamp((trueAltDeg + 5.0) / 4.0, 0.0, 1.0) : 1.0;
  return trueAltDeg + (refrArcmin * ptScale * taper) / 60.0;
}

/**
 * Remove Bennett (1982) / Meeus Eq. 16.3 atmospheric refraction (apparent altitude -> true altitude).
 * Standard atmosphere defaults: pressureHpa = 1010 hPa, tempC = 10 °C.
 */
export function removeAtmosphericRefractionDeg(appAltDeg, pressureHpa = 1010.0, tempC = 10.0) {
  if (!Number.isFinite(appAltDeg)) return appAltDeg;
  if (appAltDeg <= -4.0 || appAltDeg >= 89.9) return appAltDeg;
  const ptScale = (pressureHpa / 1010.0) * (283.0 / (273.0 + tempC));
  const hEval = appAltDeg < -0.5 ? -0.5 : appAltDeg;
  const argDeg = hEval + 7.31 / (hEval + 4.4);
  let refrArcmin = 1.0 / Math.tan(argDeg * DEG2RAD) + 0.0013515;
  if (refrArcmin < 0.0) refrArcmin = 0.0;
  const taper = appAltDeg < -0.5 ? clamp((appAltDeg + 4.0) / 3.5, 0.0, 1.0) : 1.0;
  return appAltDeg - (refrArcmin * ptScale * taper) / 60.0;
}

// =============================================================================
// 3. ANALYTICAL PLANETARY, SOLAR & LUNAR EPHEMERIS (VSOP87B + DE441 Pluto + ELP)
// =============================================================================

// JPL Standish (1992/2006) Table 1 fallback elements for extreme historical epochs outside VSOP87B/Pluto range
const PLANET_ELEMENTS = {
  Mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749,
            252.25032350, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  Venus:   [0.72333566, 0.00000390, 0.00677672, -0.00004107, 3.39467605, -0.00078890,
            181.97909950, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  Earth:   [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668,
            100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0.0, 0.0],
  Mars:    [1.52371034, 0.00001847, 0.09339410, 0.00007882, 1.84969142, -0.00813131,
            -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  Jupiter: [5.20288700, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714,
            34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  Saturn:  [9.53667594, -0.00125060, 0.05386179, -0.00050991, 2.48599187, 0.00193609,
            49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  Uranus:  [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939,
            313.23810451, 428.48202785, 170.95427630, 0.40805281, 74.01692503, 0.04240589],
  Neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372,
            -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
  Pluto:   [39.48168677, -0.00076912, 0.24880766, 0.00006465, 17.14175, 0.00307500,
            238.92881, 145.20775000, 224.06676, -0.03673611, 110.30347, -0.01036944],
};

const PLANET_SYMBOLS = {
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
};

// Full 60-term Meeus Table 47.A (ELP-2000/82 longitude & distance periodic terms)
const MOON_LR_TERMS = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445],
  [4, 0, 0, 0, 3861, -11650],
  [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0],
  [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322],
  [2, -2, 0, 0, 2236, -9884],
  [0, 1, 2, 0, -2120, 5751],
  [0, 2, 0, 0, -2069, 0],
  [2, -2, -1, 0, 2048, -4950],
  [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0],
  [4, -1, -1, 0, 1215, -3958],
  [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258],
  [2, 1, 1, 0, -810, 2616],
  [4, -1, -2, 0, 759, -1897],
  [0, 2, -1, 0, -713, -2117],
  [2, 2, -1, 0, -700, 2354],
  [2, 1, -2, 0, 691, 0],
  [2, -1, 0, -2, 596, 0],
  [4, 0, 1, 0, 549, -1423],
  [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571],
  [1, 0, -2, 0, -487, -1739],
  [2, 1, 0, -2, -399, 0],
  [0, 0, 2, -2, -381, -4421],
  [1, 1, 1, 0, 351, 0],
  [3, 0, -2, 0, -340, 0],
  [4, 0, -3, 0, 330, 0],
  [2, -1, 2, 0, 327, 0],
  [0, 2, 1, 0, -323, 1165],
  [1, 1, -1, 0, 299, 0],
  [2, 0, 3, 0, 294, 0],
  [2, 0, -1, -2, 0, 8752],
];

// Full 60-term Meeus Table 47.B (ELP-2000/82 latitude periodic terms)
const MOON_B_TERMS = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
  [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065],
  [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828],
  [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565],
  [1, 0, 0, 1, -1491],
  [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344],
  [1, 0, 0, -1, -1335],
  [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021],
  [4, 0, -1, 1, 833],
  [0, 0, 1, -3, 777],
  [4, 0, -2, 1, 671],
  [2, 0, 0, -3, 607],
  [2, 0, 2, -1, 596],
  [2, -1, 1, -1, 491],
  [2, 0, -2, 1, -451],
  [0, 0, 3, -1, 439],
  [2, 0, 2, 1, 422],
  [2, 0, -3, -1, 421],
  [2, 1, -1, 1, -366],
  [2, 1, 0, 1, -351],
  [4, 0, 0, 1, 331],
  [2, -1, 1, 1, 315],
  [2, -2, 0, -1, 302],
  [0, 0, 1, 3, -283],
  [2, 1, 1, -1, -229],
  [1, 1, 0, -1, 223],
  [1, 1, 0, 1, 223],
  [0, 1, -2, -1, -220],
  [2, 1, -1, -1, -220],
  [1, 0, 1, 1, -185],
  [2, -1, -2, -1, 181],
  [0, 1, 2, 1, -177],
  [4, 0, -2, -1, 176],
  [4, -1, -1, -1, 166],
  [1, 0, 1, -1, -164],
  [4, 0, 1, -1, 132],
  [1, 0, -1, -1, -119],
  [4, -1, 0, -1, 115],
  [2, -2, 0, 1, 107],
];

function heliocentricStandishXyz(name, tCenturies) {
  const [a0, ad, e0, ed, i0, idot, l0, ldot, wb0, wbdot, om0, omdot] = PLANET_ELEMENTS[name];
  const a = a0 + ad * tCenturies;
  const e = clamp(e0 + ed * tCenturies, 0.0, 0.99);
  const inc = (i0 + idot * tCenturies) * DEG2RAD;
  const L = l0 + ldot * tCenturies;
  const wbar = wb0 + wbdot * tCenturies;
  const omegaDeg = om0 + omdot * tCenturies;
  const omegaNode = omegaDeg * DEG2RAD;
  const w = (wbar - omegaDeg) * DEG2RAD;

  const mDeg = mod360(L - wbar + 180.0) - 180.0;
  const M = mDeg * DEG2RAD;

  // Solve Kepler's equation E - e*sin(E) = M via Newton-Raphson
  let E = M + e * Math.sin(M);
  for (let iter = 0; iter < 12; iter++) {
    const dE = (E - e * Math.sin(E) - M) / (1.0 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }

  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1.0 - e * e) * Math.sin(E);

  const cw = Math.cos(w), sw = Math.sin(w);
  const co = Math.cos(omegaNode), so = Math.sin(omegaNode);
  const ci = Math.cos(inc), si = Math.sin(inc);

  const x = (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp;
  const y = (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp;
  const z = sw * si * xp + cw * si * yp;
  return [x, y, z];
}

/**
 * High-precision heliocentric J2000 dynamical ecliptic Cartesian coordinates [x, y, z] (AU):
 *   - Mercury..Neptune: Official IMCCE VSOP87B (Earth includes Earth-Moon barycenter reflex)
 *   - Pluto (1850-2100): Meeus Ch. 37 J/S/P harmonic series calibrated to NASA JPL DE441
 *   - Extreme epochs outside series validity: automatic Standish Keplerian fallback
 */
function heliocentricEclipticXyz(name, jdTt) {
  if (name === "Pluto") {
    const p = evalPlutoHeliocentricJ2000(jdTt);
    if (p) return [p.x, p.y, p.z];
    return heliocentricStandishXyz("Pluto", (jdTt - J2000_JD) / 36525.0);
  }
  const v = evalVsop87bHeliocentricJ2000(name, jdTt);
  if (v) return [v.x, v.y, v.z];
  return heliocentricStandishXyz(name, (jdTt - J2000_JD) / 36525.0);
}

function evalEarthStateJ2000(jdTt) {
  const [xe, ye, ze] = heliocentricEclipticXyz("Earth", jdTt);
  const dt = 0.005;
  const [xm, ym, zm] = heliocentricEclipticXyz("Earth", jdTt - dt);
  const [xp, yp, zp] = heliocentricEclipticXyz("Earth", jdTt + dt);
  const inv2dt = 0.5 / dt;
  return {
    x: xe,
    y: ye,
    z: ze,
    rAu: Math.hypot(xe, ye, ze),
    vx: (xp - xm) * inv2dt,
    vy: (yp - ym) * inv2dt,
    vz: (zp - zm) * inv2dt,
  };
}

function rotXVec(vx, vy, vz, angRad) {
  const c = Math.cos(angRad);
  const s = Math.sin(angRad);
  return [vx, c * vy + s * vz, -s * vy + c * vz];
}

function rotZVec(vx, vy, vz, angRad) {
  const c = Math.cos(angRad);
  const s = Math.sin(angRad);
  return [c * vx + s * vy, -s * vx + c * vy, vz];
}

// Forward nutation: equatorial mean-of-date -> true-of-date: N = R_x(-(epsM+dEps)) * R_z(-dPsi) * R_x(+epsM)
function applyNutationToEqMean(vMean, epsMeanRad, dPsiRad, dEpsRad) {
  const v1 = rotXVec(vMean[0], vMean[1], vMean[2], epsMeanRad);
  const v2 = rotZVec(v1[0], v1[1], v1[2], -dPsiRad);
  return rotXVec(v2[0], v2[1], v2[2], -(epsMeanRad + dEpsRad));
}

// Inverse nutation: equatorial true-of-date -> mean-of-date: N^T = R_x(-epsM) * R_z(+dPsi) * R_x(+(epsM+dEps))
function removeNutationFromEqTrue(vTrue, epsMeanRad, dPsiRad, dEpsRad) {
  const v1 = rotXVec(vTrue[0], vTrue[1], vTrue[2], epsMeanRad + dEpsRad);
  const v2 = rotZVec(v1[0], v1[1], v1[2], dPsiRad);
  return rotXVec(v2[0], v2[1], v2[2], -epsMeanRad);
}

// Exact special-relativistic annual stellar aberration (matches IAU SOFA to < 0.0002")
function applyAnnualAberration(ux, uy, uz, vxAuDay, vyAuDay, vzAuDay) {
  const bx = vxAuDay / C_AU_PER_DAY;
  const by = vyAuDay / C_AU_PER_DAY;
  const bz = vzAuDay / C_AU_PER_DAY;
  const b2 = bx * bx + by * by + bz * bz;
  const gammaInv = Math.sqrt(Math.max(0.0, 1.0 - b2));
  const uDotB = ux * bx + uy * by + uz * bz;
  const f = 1.0 + uDotB / (1.0 + gammaInv);
  const invDenom = 1.0 / (1.0 + uDotB);
  const ax = (gammaInv * ux + f * bx) * invDenom;
  const ay = (gammaInv * uy + f * by) * invDenom;
  const az = (gammaInv * uz + f * bz) * invDenom;
  const len = Math.hypot(ax, ay, az) || 1.0;
  return [ax / len, ay / len, az / len];
}

/**
 * Unified rigorous astrometric J2000 & apparent of-date state for Sun, Mercury..Neptune, and Pluto.
 * Applies exact light-time iteration, relativistic annual stellar aberration (v_E / c),
 * IAU 2006 (Capitaine 2003) precession in TT, and IAU 1980 63-term nutation.
 */
function computeBodyApparentState(name, jdTt, earthState, precMat, nut, meanOblRad, trueOblRad) {
  let dx, dy, dz, rAu, deltaAu;

  if (name === "Sun") {
    dx = -earthState.x;
    dy = -earthState.y;
    dz = -earthState.z;
    rAu = 0.0;
    deltaAu = earthState.rAu;
  } else {
    let [xp, yp, zp] = heliocentricEclipticXyz(name, jdTt);
    // 3-iteration light-time convergence (< 1e-10" residual even for Mercury)
    for (let iter = 0; iter < 3; iter++) {
      dx = xp - earthState.x;
      dy = yp - earthState.y;
      dz = zp - earthState.z;
      const tauDays = Math.hypot(dx, dy, dz) / C_AU_PER_DAY;
      [xp, yp, zp] = heliocentricEclipticXyz(name, jdTt - tauDays);
    }
    dx = xp - earthState.x;
    dy = yp - earthState.y;
    dz = zp - earthState.z;
    rAu = Math.hypot(xp, yp, zp);
    deltaAu = Math.hypot(dx, dy, dz);
  }

  const invDist = 1.0 / Math.max(1e-12, deltaAu);
  const ux = dx * invDist;
  const uy = dy * invDist;
  const uz = dz * invDist;

  // Clean astrometric J2000 equatorial unit vector (NO aberration, NO nutation)
  const astEqJ2000 = [
    ux,
    COS_EPS_J2000 * uy - SIN_EPS_J2000 * uz,
    SIN_EPS_J2000 * uy + COS_EPS_J2000 * uz,
  ];

  // Apparent direction: add relativistic annual stellar aberration (+v_E / c) in J2000 ecliptic
  const [ax, ay, az] = applyAnnualAberration(ux, uy, uz, earthState.vx, earthState.vy, earthState.vz);
  const appEqJ2000X = ax;
  const appEqJ2000Y = COS_EPS_J2000 * ay - SIN_EPS_J2000 * az;
  const appEqJ2000Z = SIN_EPS_J2000 * ay + COS_EPS_J2000 * az;

  // Precess J2000 -> Mean of Date via IAU 2006 column-major P
  const mX = precMat[0] * appEqJ2000X + precMat[3] * appEqJ2000Y + precMat[6] * appEqJ2000Z;
  const mY = precMat[1] * appEqJ2000X + precMat[4] * appEqJ2000Y + precMat[7] * appEqJ2000Z;
  const mZ = precMat[2] * appEqJ2000X + precMat[5] * appEqJ2000Y + precMat[8] * appEqJ2000Z;

  // Nutate Mean of Date -> True of Date via 63-term IAU 1980 nutation matrix
  const appEqTrue = applyNutationToEqMean(
    [mX, mY, mZ],
    meanOblRad,
    nut.dPsiDeg * DEG2RAD,
    nut.dEpsDeg * DEG2RAD
  );

  // Rotate True Equatorial of Date -> True Ecliptic of Date by +trueOblRad
  const appEclTrue = rotXVec(appEqTrue[0], appEqTrue[1], appEqTrue[2], trueOblRad);

  const raDeg = mod360(Math.atan2(appEqTrue[1], appEqTrue[0]) * RAD2DEG);
  const decDeg = Math.asin(clamp(appEqTrue[2], -1.0, 1.0)) * RAD2DEG;
  const eclLonDeg = mod360(Math.atan2(appEclTrue[1], appEclTrue[0]) * RAD2DEG);
  const eclLatDeg = Math.asin(clamp(appEclTrue[2], -1.0, 1.0)) * RAD2DEG;

  const cosPhase =
    name === "Sun"
      ? 1.0
      : clamp(
          (rAu * rAu + deltaAu * deltaAu - earthState.rAu * earthState.rAu) /
            Math.max(1e-9, 2.0 * rAu * deltaAu),
          -1.0,
          1.0
        );
  const phaseDeg = name === "Sun" ? 0.0 : Math.acos(cosPhase) * RAD2DEG;

  return {
    astEqJ2000,
    raDeg,
    decDeg,
    eclLonDeg,
    eclLatDeg,
    rAu,
    deltaAu,
    phaseDeg,
  };
}

function saturnRingTiltSinB(jdTt, eclLonDeg, eclLatDeg) {
  // Meeus Ch. 45 (Eq. 45.1 & 45.2): Saturnicentric latitude B of Earth relative to ring plane
  const T = (jdTt - J2000_JD) / 36525.0;
  const T2 = T * T;
  const iRad = (28.075216 - 0.012998 * T + 0.000004 * T2) * DEG2RAD;
  const omRad = (169.508470 + 1.394681 * T + 0.000412 * T2) * DEG2RAD;
  const lam = eclLonDeg * DEG2RAD;
  const bet = eclLatDeg * DEG2RAD;
  return clamp(
    Math.sin(iRad) * Math.cos(bet) * Math.sin(lam - omRad) - Math.cos(iRad) * Math.sin(bet),
    -1.0,
    1.0
  );
}

function planetVisualMag(name, rAu, deltaAu, phaseDeg, saturnCtx = null) {
  const p = clamp(phaseDeg, 0.0, 180.0);
  const base = 5.0 * Math.log10(Math.max(1e-6, rAu * deltaAu));
  switch (name) {
    case "Mercury": {
      // Mallama & Hilton (2018) 6th-order phase curve (matches JPL Horizons APmag across 0°..180°)
      const p2 = p * p;
      const p3 = p2 * p;
      const p4 = p2 * p2;
      const p5 = p4 * p;
      const p6 = p3 * p3;
      return (
        -0.613 +
        base +
        6.3280e-2 * p -
        1.6336e-3 * p2 +
        3.3644e-5 * p3 -
        3.4265e-7 * p4 +
        1.6893e-9 * p5 -
        3.0334e-12 * p6
      );
    }
    case "Venus":
      return -4.4 + base + 0.0009 * p + 0.000239 * p * p - 0.00000065 * p * p * p;
    case "Mars":
      return -1.52 + base + 0.016 * p;
    case "Jupiter":
      return -9.4 + base + 0.005 * p;
    case "Saturn": {
      // Müller / Meeus Ch. 41 & 45 Saturn ring inclination term: -2.60*sin|B| + 1.25*sin^2(B)
      let ringTerm = -0.15;
      if (
        saturnCtx &&
        Number.isFinite(saturnCtx.jdTt) &&
        Number.isFinite(saturnCtx.eclLonDeg) &&
        Number.isFinite(saturnCtx.eclLatDeg)
      ) {
        const sinAbsB = Math.abs(
          saturnRingTiltSinB(saturnCtx.jdTt, saturnCtx.eclLonDeg, saturnCtx.eclLatDeg)
        );
        ringTerm = -2.60 * sinAbsB + 1.25 * sinAbsB * sinAbsB;
      }
      return -8.88 + base + 0.044 * p + ringTerm;
    }
    case "Uranus":
      return -7.19 + base;
    case "Neptune":
      return -6.87 + base;
    case "Pluto":
      return -1.0 + base;
    default:
      return 0.0;
  }
}

/**
 * Canonical lunar phase classifier SSOT (Law 4).
 * Boundaries:
 *   - phasePct < 2            -> "New Moon"
 *   - phasePct > 98           -> "Full Moon"
 *   - 46 <= phasePct <= 54    -> "First Quarter" (waxing) / "Last Quarter" (waning)
 *   - phasePct < 50           -> "Waxing Crescent" / "Waning Crescent"
 *   - else                    -> "Waxing Gibbous" / "Waning Gibbous"
 * Strictly obeys Law 2: returns `null` when `phaseFrac` is nullish/non-finite.
 */
export function classifyLunarPhase(phaseFrac, waxing = true) {
  const frac = toFiniteNumberOrNull(phaseFrac);
  if (frac === null) return null;
  const phasePct = clamp(frac, 0.0, 1.0) * 100.0;
  if (phasePct < 2.0) return "New Moon";
  if (phasePct > 98.0) return "Full Moon";
  if (phasePct >= 46.0 && phasePct <= 54.0) {
    return waxing ? "First Quarter" : "Last Quarter";
  }
  if (phasePct < 50.0) {
    return waxing ? "Waxing Crescent" : "Waning Crescent";
  }
  return waxing ? "Waxing Gibbous" : "Waning Gibbous";
}

/**
 * Geocentric 60-term ELP-2000/82 (Meeus Ch. 47) lunar ecliptic coordinates:
 *   - `lonDeg`: apparent ecliptic longitude of true equinox of date (mean + Δψ)
 *   - `meanEclLonDeg`: ecliptic longitude of mean equinox of date (Meeus Ex 47.a frame)
 *   - `latEclDeg`: ecliptic latitude of date (deg)
 *   - `distKm`: Earth-Moon center-to-center distance (km)
 */
export function computeMoonGeocentricEcliptic(jdTt) {
  const T = (jdTt - J2000_JD) / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T2 * T2;

  const Lp = mod360(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841.0 - T4 / 65194000.0);
  const D = mod360(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868.0 - T4 / 113065000.0);
  const M = mod360(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000.0);
  const Mp = mod360(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699.0 - T4 / 14712000.0);
  const F = mod360(93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000.0 + T4 / 863310000.0);

  const A1 = mod360(119.75 + 131.849 * T);
  const A2 = mod360(53.09 + 479264.29 * T);
  const A3 = mod360(313.45 + 481266.484 * T);
  const E = 1.0 - 0.002516 * T - 0.0000074 * T2;

  let sumL = 0.0;
  let sumR = 0.0;
  for (let i = 0; i < MOON_LR_TERMS.length; i++) {
    const [dc, mc, mpc, fc, cl, cr] = MOON_LR_TERMS[i];
    const arg = (dc * D + mc * M + mpc * Mp + fc * F) * DEG2RAD;
    const ef = mc === 0 ? 1.0 : Math.pow(E, Math.abs(mc));
    sumL += cl * ef * Math.sin(arg);
    sumR += cr * ef * Math.cos(arg);
  }
  sumL +=
    3958.0 * Math.sin(A1 * DEG2RAD) +
    1962.0 * Math.sin((Lp - F) * DEG2RAD) +
    318.0 * Math.sin(A2 * DEG2RAD);

  let sumB = 0.0;
  for (let i = 0; i < MOON_B_TERMS.length; i++) {
    const [dc, mc, mpc, fc, cb] = MOON_B_TERMS[i];
    const arg = (dc * D + mc * M + mpc * Mp + fc * F) * DEG2RAD;
    const ef = mc === 0 ? 1.0 : Math.pow(E, Math.abs(mc));
    sumB += cb * ef * Math.sin(arg);
  }
  sumB +=
    -2235.0 * Math.sin(Lp * DEG2RAD) +
    382.0 * Math.sin(A3 * DEG2RAD) +
    175.0 * Math.sin((A1 - F) * DEG2RAD) +
    175.0 * Math.sin((A1 + F) * DEG2RAD) +
    127.0 * Math.sin((Lp - Mp) * DEG2RAD) -
    115.0 * Math.sin((Lp + Mp) * DEG2RAD);

  const meanEclLonDeg = mod360(Lp + sumL / 1e6);
  const nut = computeNutation(jdTt);
  return {
    lonDeg: mod360(meanEclLonDeg + nut.dPsiDeg),
    meanEclLonDeg,
    latEclDeg: sumB / 1e6,
    distKm: 385000.56 + sumR / 1000.0,
  };
}

function computeMoonTopocentric(jdTt, lstDeg, latDeg, sunEclLonDeg, sunDistAu = 1.0) {
  const { lonDeg, meanEclLonDeg, latEclDeg, distKm } = computeMoonGeocentricEcliptic(jdTt);

  // Apparent ecliptic of-date -> true equatorial of-date using true obliquity (mean + Δε)
  const eps = trueObliquityDeg(jdTt) * DEG2RAD;
  const lam = lonDeg * DEG2RAD;
  const bet = latEclDeg * DEG2RAD;
  const raGeo = mod360(
    Math.atan2(Math.sin(lam) * Math.cos(eps) - Math.tan(bet) * Math.sin(eps), Math.cos(lam)) * RAD2DEG
  );
  const decGeo =
    Math.asin(
      clamp(Math.sin(bet) * Math.cos(eps) + Math.cos(bet) * Math.sin(eps) * Math.sin(lam), -1.0, 1.0)
    ) * RAD2DEG;

  // Topocentric parallax correction (Meeus Ch. 40, WGS84 flattening)
  const earthRKm = 6378.137;
  const sinPi = earthRKm / distKm;
  const phi = latDeg * DEG2RAD;
  const uGeo = Math.atan(0.99664719 * Math.tan(phi));
  const rhoSinPhi = 0.99664719 * Math.sin(uGeo);
  const rhoCosPhi = Math.cos(uGeo);

  const H = mod360(lstDeg - raGeo) * DEG2RAD;
  const decR = decGeo * DEG2RAD;
  const deltaRa = Math.atan2(
    -rhoCosPhi * sinPi * Math.sin(H),
    Math.cos(decR) - rhoCosPhi * sinPi * Math.cos(H)
  );
  const raTopo = mod360(raGeo + deltaRa * RAD2DEG);
  const decTopo =
    Math.atan2(
      (Math.sin(decR) - rhoSinPhi * sinPi) * Math.cos(deltaRa),
      Math.cos(decR) - rhoCosPhi * sinPi * Math.cos(H)
    ) * RAD2DEG;

  // Illuminated fraction & canonical phase name via exact Meeus Eq. 48.3 phase angle
  const elongDeg = mod360(lonDeg - sunEclLonDeg);
  const cosPsi = Math.cos(latEclDeg * DEG2RAD) * Math.cos(elongDeg * DEG2RAD);
  const psi = Math.acos(clamp(cosPsi, -1.0, 1.0));
  const sunDistKm = Math.max(0.5, sunDistAu) * AU_KM;
  const iRad = Math.atan2(sunDistKm * Math.sin(psi), distKm - sunDistKm * Math.cos(psi));
  const phaseFrac = 0.5 * (1.0 + Math.cos(iRad));
  const waxing = elongDeg < 180.0;
  const phaseName = classifyLunarPhase(phaseFrac, waxing);

  const pDeg = iRad * RAD2DEG;
  const mag = -12.73 + 0.026 * pDeg + 4e-9 * Math.pow(pDeg, 4);

  const hz = raDecToAltAz(raTopo, decTopo, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
  const { altDeg, azDeg } = hz;
  const refractedAltDeg = applyAtmosphericRefractionDeg(altDeg);
  const { u, v, r } = altAzToDisc(altDeg, azDeg);

  // Real instantaneous geocentric lunar daily speed via ±0.25d central difference (~11.8°/d apogee .. ~15.3°/d perigee)
  const moonLonPrev = computeMoonGeocentricEcliptic(jdTt - 0.25).lonDeg;
  const moonLonNext = computeMoonGeocentricEcliptic(jdTt + 0.25).lonDeg;
  const dLonDegPerDay = wrapSigned180(moonLonNext - moonLonPrev) / 0.5;

  return {
    name: "Moon",
    entityIndex: ENTITY_SLOTS.PLANET_IDS.Moon,
    symbol: PLANET_SYMBOLS.Moon,
    raDeg: raTopo,
    decDeg: decTopo,
    raGeoDeg: raGeo,
    decGeoDeg: decGeo,
    eclLonDeg: lonDeg,
    meanEclLonDeg,
    eclLatDeg: latEclDeg,
    dLonDegPerDay,
    isRetrograde: false,
    retrogradeFactor: 0.0,
    altDeg,
    refractedAltDeg,
    azDeg,
    u,
    v,
    r,
    mag,
    visible: altDeg >= 0.0,
    apparentVisible: refractedAltDeg >= 0.0,
    phaseFrac,
    phasePct: Math.round(phaseFrac * 1000.0) / 10.0,
    phaseName,
    waxing,
    elongationDeg: elongDeg,
    distKm,
  };
}

/**
 * Apparent geocentric solar ecliptic longitude of true equinox of date (degrees [0, 360))
 * via official IMCCE VSOP87B Earth (with Earth-Moon barycenter reflex), relativistic annual
 * stellar aberration, IAU 2006 precession, and 63-term IAU 1980 nutation.
 * Matches NASA JPL DE441 to < 0.3" (< 5 seconds on equinoxes & solstices).
 */
export function computeSunApparentEclLonDeg(jdTt) {
  const earthState = evalEarthStateJ2000(jdTt);
  const precMat = buildPrecessionMatrixFromTt(jdTt);
  const nut = computeNutation(jdTt);
  const meanOblRad = meanObliquityDeg(jdTt) * DEG2RAD;
  const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;
  return computeBodyApparentState("Sun", jdTt, earthState, precMat, nut, meanOblRad, trueOblRad).eclLonDeg;
}

/**
 * Compute geocentric apparent ecliptic longitude of true equinox of date (degrees [0, 360))
 * for any planet (Mercury..Pluto), Sun, or Moon at `jdTt`.
 * 100% unified with `computeSolarSystem` & `computePluto` (zero scalar-precession drift).
 */
export function computeBodyEclipticLonDeg(name, jdTt) {
  const validJdTt = toFiniteNumberOrNull(jdTt);
  if (typeof name !== "string" || validJdTt === null) return null;
  if (name === "Sun") {
    return computeSunApparentEclLonDeg(validJdTt);
  }
  if (name === "Moon") {
    return computeMoonGeocentricEcliptic(validJdTt).lonDeg;
  }
  if (!PLANET_ELEMENTS[name]) return null;
  const earthState = evalEarthStateJ2000(validJdTt);
  const precMat = buildPrecessionMatrixFromTt(validJdTt);
  const nut = computeNutation(validJdTt);
  const meanOblRad = meanObliquityDeg(validJdTt) * DEG2RAD;
  const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;
  return computeBodyApparentState(name, validJdTt, earthState, precMat, nut, meanOblRad, trueOblRad).eclLonDeg;
}

/**
 * Compute clean astrometric geocentric J2000.0 equatorial unit vector `[ex, ey, ez]` for Sun,
 * Moon, or any planet (Mercury..Pluto) at `jdTt`, using exact light-time correction (NO aberration
 * or nutation baked into J2000 astrometric vectors).
 * Returns `null` for unknown body names (Law 1 & Law 2 — never fabricates `[1, 0, 0]`).
 */
export function computeBodyJ2000UnitVec(name, jdTt) {
  const validJdTt = toFiniteNumberOrNull(jdTt);
  if (typeof name !== "string" || validJdTt === null) return null;
  if (name === "Sun") {
    const [xe, ye, ze] = heliocentricEclipticXyz("Earth", validJdTt);
    const inv = 1.0 / Math.max(1e-12, Math.hypot(xe, ye, ze));
    const ux = -xe * inv;
    const uy = -ye * inv;
    const uz = -ze * inv;
    return [
      ux,
      COS_EPS_J2000 * uy - SIN_EPS_J2000 * uz,
      SIN_EPS_J2000 * uy + COS_EPS_J2000 * uz,
    ];
  }
  if (name === "Moon") {
    const { lonDeg, latEclDeg } = computeMoonGeocentricEcliptic(validJdTt);
    const nut = computeNutation(validJdTt);
    const meanOblRad = meanObliquityDeg(validJdTt) * DEG2RAD;
    const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;
    const lam = lonDeg * DEG2RAD;
    const bet = latEclDeg * DEG2RAD;
    const cb = Math.cos(bet);
    const sb = Math.sin(bet);
    const vEcl = [cb * Math.cos(lam), cb * Math.sin(lam), sb];
    // True ecliptic of date -> true equatorial of date
    const vEqTrue = rotXVec(vEcl[0], vEcl[1], vEcl[2], -trueOblRad);
    // True equatorial -> mean equatorial of date (inverse nutation N^T)
    const vEqMean = removeNutationFromEqTrue(
      vEqTrue,
      meanOblRad,
      nut.dPsiDeg * DEG2RAD,
      nut.dEpsDeg * DEG2RAD
    );
    // Mean equatorial of date -> J2000 equatorial (inverse IAU 2006 precession P^T)
    const p = buildPrecessionMatrixFromTt(validJdTt);
    const jx = p[0] * vEqMean[0] + p[1] * vEqMean[1] + p[2] * vEqMean[2];
    const jy = p[3] * vEqMean[0] + p[4] * vEqMean[1] + p[5] * vEqMean[2];
    const jz = p[6] * vEqMean[0] + p[7] * vEqMean[1] + p[8] * vEqMean[2];
    // Convert apparent ELP-2000/82 direction to true SSB-light-time astrometric ICRF/J2000
    // by removing annual stellar aberration (-v_E / c) in J2000 ecliptic
    const jEclX = jx;
    const jEclY = COS_EPS_J2000 * jy + SIN_EPS_J2000 * jz;
    const jEclZ = -SIN_EPS_J2000 * jy + COS_EPS_J2000 * jz;
    const earthState = evalEarthStateJ2000(validJdTt);
    const [ax, ay, az] = applyAnnualAberration(
      jEclX, jEclY, jEclZ,
      -earthState.vx, -earthState.vy, -earthState.vz
    );
    const outX = ax;
    const outY = COS_EPS_J2000 * ay - SIN_EPS_J2000 * az;
    const outZ = SIN_EPS_J2000 * ay + COS_EPS_J2000 * az;
    const len = Math.hypot(outX, outY, outZ) || 1.0;
    return [outX / len, outY / len, outZ / len];
  }
  if (!PLANET_ELEMENTS[name]) return null;
  const [xe, ye, ze] = heliocentricEclipticXyz("Earth", validJdTt);
  let [xp, yp, zp] = heliocentricEclipticXyz(name, validJdTt);
  let dx = xp - xe, dy = yp - ye, dz = zp - ze;
  for (let iter = 0; iter < 3; iter++) {
    const tauDays = Math.hypot(dx, dy, dz) / C_AU_PER_DAY;
    [xp, yp, zp] = heliocentricEclipticXyz(name, validJdTt - tauDays);
    dx = xp - xe;
    dy = yp - ye;
    dz = zp - ze;
  }
  const inv = 1.0 / Math.max(1e-12, Math.hypot(dx, dy, dz));
  const ux = dx * inv;
  const uy = dy * inv;
  const uz = dz * inv;
  return [
    ux,
    COS_EPS_J2000 * uy - SIN_EPS_J2000 * uz,
    SIN_EPS_J2000 * uy + COS_EPS_J2000 * uz,
  ];
}

function wrapSigned180(deg) {
  let d = ((deg + 180.0) % 360.0 + 360.0) % 360.0 - 180.0;
  return d;
}

/**
 * Compute daily geocentric ecliptic longitude velocity (deg/day) and retrograde state.
 */
export function computePlanetRetrogradeState(name, jdTt) {
  const validJdTt = toFiniteNumberOrNull(jdTt);
  if (typeof name !== "string" || validJdTt === null) return null;
  const lonPrev = computeBodyEclipticLonDeg(name, validJdTt - 0.5);
  const lonNext = computeBodyEclipticLonDeg(name, validJdTt + 0.5);
  if (lonPrev === null || lonNext === null) return null;
  const dLonDegPerDay = wrapSigned180(lonNext - lonPrev);
  const isRetrograde = dLonDegPerDay < 0.0;
  // Smooth station ramp (0 = direct, 0.35..1.0 = approaching/in retrograde)
  const stationScale =
    name === "Mercury" || name === "Venus"
      ? 0.14
      : name === "Mars"
        ? 0.06
        : name === "Pluto"
          ? 0.012
          : 0.025;
  const retrogradeFactor = isRetrograde
    ? clamp(-dLonDegPerDay / stationScale, 0.0, 1.0)
    : 0.0;
  return { dLonDegPerDay, isRetrograde, retrogradeFactor };
}

/**
 * Convert ecliptic-of-date (true equinox) longitude & latitude (deg) into a J2000.0 equatorial unit
 * vector `[ex, ey, ez]` using the exact inverse nutation `N^T` followed by inverse IAU 2006
 * precession `P^T` (zero frame mismatch when multiplied by `skyMatrix = E * N * P`).
 */
export function eclipticLonLatToJ2000Vec(lonDeg, latDeg = 0.0, jdUtc = J2000_JD, obliquityDeg = null) {
  const lonVal = toFiniteNumberOrNull(lonDeg);
  const latVal = toFiniteNumberOrNull(latDeg);
  const validJdUtc = toFiniteNumberOrNull(jdUtc);
  if (lonVal === null || latVal === null || validJdUtc === null) return null;
  const validObl = toFiniteNumberOrNull(obliquityDeg);
  const jdTt = validJdUtc + computeDeltaTSec(validJdUtc) / 86400.0;
  const nut = computeNutation(jdTt);
  const meanOblDeg = meanObliquityDeg(jdTt);
  const meanOblRad = meanOblDeg * DEG2RAD;
  const eps = (validObl !== null ? validObl : (meanOblDeg + nut.dEpsDeg)) * DEG2RAD;
  const cosEps = Math.cos(eps);
  const sinEps = Math.sin(eps);
  const lam = lonVal * DEG2RAD;
  const bet = latVal * DEG2RAD;
  const cb = Math.cos(bet);
  const sb = Math.sin(bet);
  const exTrue = cb * Math.cos(lam);
  const eyTrue = cb * Math.sin(lam) * cosEps - sb * sinEps;
  const ezTrue = cb * Math.sin(lam) * sinEps + sb * cosEps;
  // Exact inverse nutation N^T: True Equatorial of Date -> Mean Equatorial of Date
  const [exMean, eyMean, ezMean] = removeNutationFromEqTrue(
    [exTrue, eyTrue, ezTrue],
    meanOblRad,
    nut.dPsiDeg * DEG2RAD,
    nut.dEpsDeg * DEG2RAD
  );
  const p = buildPrecessionMatrixFromTt(jdTt);
  // Column-major transpose P^T * v_mean: Mean Equatorial of Date -> J2000.0
  const jx = p[0] * exMean + p[1] * eyMean + p[2] * ezMean;
  const jy = p[3] * exMean + p[4] * eyMean + p[5] * ezMean;
  const jz = p[6] * exMean + p[7] * eyMean + p[8] * ezMean;
  const len = Math.hypot(jx, jy, jz) || 1.0;
  return [jx / len, jy / len, jz / len];
}

/**
 * Fast single-pass planetary transit path sampler for multiple planets simultaneously
 * (reuses heliocentric Earth state, precession, and nutation per time step).
 */
export function samplePlanetTransitPathsFast(planetNames, centerSkyState, spanDays = 30, samples = 32) {
  const out = {};
  if (!centerSkyState?.timeState || !Array.isArray(planetNames) || !planetNames.length) {
    return out;
  }
  const { jdUtc, lstDeg } = centerSkyState.timeState;
  const latDeg = centerSkyState.latDeg;
  const halfSpan = spanDays * 0.5;
  for (const name of planetNames) {
    out[name] = [];
  }
  const prevLonByPlanet = {};

  for (let i = 0; i <= samples; i++) {
    const dOff = -halfSpan + (spanDays * i) / samples;
    const sampleJdUtc = jdUtc + dOff;
    const sampleJdTt = sampleJdUtc + computeDeltaTSec(sampleJdUtc) / 86400.0;
    const earthState = evalEarthStateJ2000(sampleJdTt);
    const precMat = buildPrecessionMatrixFromTt(sampleJdTt);
    const nut = computeNutation(sampleJdTt);
    const meanOblRad = meanObliquityDeg(sampleJdTt) * DEG2RAD;
    const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;

    for (let pIdx = 0; pIdx < planetNames.length; pIdx++) {
      const name = planetNames[pIdx];
      if (!PLANET_ELEMENTS[name]) {
        out[name].push(null);
        continue;
      }
      const st = computeBodyApparentState(name, sampleJdTt, earthState, precMat, nut, meanOblRad, trueOblRad);
      const hz = raDecToAltAz(st.raDeg, st.decDeg, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
      const disc = altAzToDisc(hz.altDeg, hz.azDeg);
      const lonNow = st.eclLonDeg;
      let isRx = false;
      if (i > 0 && prevLonByPlanet[name] != null) {
        isRx = wrapSigned180(lonNow - prevLonByPlanet[name]) < 0.0;
      } else {
        isRx = computePlanetRetrogradeState(name, sampleJdTt).isRetrograde;
      }
      prevLonByPlanet[name] = lonNow;

      if (hz.altDeg < 0.0 || disc.r > 0.992) {
        out[name].push(null);
      } else {
        out[name].push({
          u: disc.u,
          v: disc.v,
          isRetrograde: isRx,
          offsetDays: dOff,
        });
      }
    }
  }
  return out;
}

/**
 * Compute all 10 canonical Solar System bodies: Sun, Moon (60-term topocentric ELP-2000/82 +
 * dual geocentric/topocentric J2000 vectors + bright-limb angles), Mercury..Neptune (official
 * IMCCE VSOP87B), and Pluto (Meeus Ch. 37 J/S/P harmonics calibrated to NASA JPL DE441),
 * with exact light-time, relativistic aberration, IAU 2006 precession, and 63-term nutation.
 */
export function computeSolarSystem(timeState, latDeg) {
  const jdTt = timeState.jdTt;
  const lstDeg = timeState.lstDeg;

  const earthState = evalEarthStateJ2000(jdTt);
  const precMat = buildPrecessionMatrixFromTt(jdTt);
  const nut = computeNutation(jdTt);
  const meanOblRad = meanObliquityDeg(jdTt) * DEG2RAD;
  const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;

  // Sun: VSOP87B Earth + relativistic aberration + IAU 2006 precession + 63-term nutation
  const sunSt = computeBodyApparentState("Sun", jdTt, earthState, precMat, nut, meanOblRad, trueOblRad);
  const sunHz = raDecToAltAz(sunSt.raDeg, sunSt.decDeg, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
  const sunRefractedAltDeg = applyAtmosphericRefractionDeg(sunHz.altDeg);
  const sunDisc = altAzToDisc(sunHz.altDeg, sunHz.azDeg);
  // Real instantaneous solar daily speed via ±0.25d central difference (~0.953°/d aphelion .. ~1.019°/d perihelion)
  const sunLonPrev = computeSunApparentEclLonDeg(jdTt - 0.25);
  const sunLonNext = computeSunApparentEclLonDeg(jdTt + 0.25);
  const sunDLonDegPerDay = wrapSigned180(sunLonNext - sunLonPrev) / 0.5;

  const results = [
    {
      name: "Sun",
      entityIndex: ENTITY_SLOTS.PLANET_IDS.Sun,
      symbol: PLANET_SYMBOLS.Sun,
      raDeg: sunSt.raDeg,
      decDeg: sunSt.decDeg,
      j2000Vec: sunSt.astEqJ2000,
      eclLonDeg: sunSt.eclLonDeg,
      eclLatDeg: sunSt.eclLatDeg,
      distAu: sunSt.deltaAu,
      dLonDegPerDay: sunDLonDegPerDay,
      isRetrograde: false,
      retrogradeFactor: 0.0,
      altDeg: sunHz.altDeg,
      refractedAltDeg: sunRefractedAltDeg,
      azDeg: sunHz.azDeg,
      u: sunDisc.u,
      v: sunDisc.v,
      r: sunDisc.r,
      mag: -26.74,
      visible: sunHz.altDeg >= 0.0,
      apparentVisible: sunRefractedAltDeg >= 0.0,
    },
  ];

  // Moon (60-term ELP-2000/82 + Δψ nutation + true obliquity + WGS84 parallax + Meeus Eq. 48.3 phase)
  const moonObj = computeMoonTopocentric(jdTt, lstDeg, latDeg, sunSt.eclLonDeg, sunSt.deltaAu);
  // Helper: Apparent true equatorial of-date -> astrometric J2000 equatorial
  // (inverse nutation N^T -> inverse IAU 2006 precession P^T -> inverse annual aberration -v_E/c)
  const apparentEqTrueToAstJ2000 = (raDeg, decDeg) => {
    const vDate = radecToUnitVec(raDeg, decDeg);
    const vMean = removeNutationFromEqTrue(
      vDate,
      meanOblRad,
      nut.dPsiDeg * DEG2RAD,
      nut.dEpsDeg * DEG2RAD
    );
    const jx = precMat[0] * vMean[0] + precMat[1] * vMean[1] + precMat[2] * vMean[2];
    const jy = precMat[3] * vMean[0] + precMat[4] * vMean[1] + precMat[5] * vMean[2];
    const jz = precMat[6] * vMean[0] + precMat[7] * vMean[1] + precMat[8] * vMean[2];
    const eclX = jx;
    const eclY = COS_EPS_J2000 * jy + SIN_EPS_J2000 * jz;
    const eclZ = -SIN_EPS_J2000 * jy + COS_EPS_J2000 * jz;
    const [ax, ay, az] = applyAnnualAberration(
      eclX, eclY, eclZ,
      -earthState.vx, -earthState.vy, -earthState.vz
    );
    const outX = ax;
    const outY = COS_EPS_J2000 * ay - SIN_EPS_J2000 * az;
    const outZ = SIN_EPS_J2000 * ay + COS_EPS_J2000 * az;
    const len = Math.hypot(outX, outY, outZ) || 1.0;
    return [outX / len, outY / len, outZ / len];
  };
  // Dual-frame J2000 vectors:
  //   - j2000GeoVec: canonical geocentric ICRF matching `computeBodyJ2000UnitVec("Moon", jdTt)`
  //   - j2000TopoVec / j2000Vec: observer topocentric ICRF for live sky projection & solar eclipse totality
  moonObj.j2000GeoVec = apparentEqTrueToAstJ2000(moonObj.raGeoDeg, moonObj.decGeoDeg);
  moonObj.j2000TopoVec = apparentEqTrueToAstJ2000(moonObj.raDeg, moonObj.decDeg);
  moonObj.j2000Vec = moonObj.j2000TopoVec;
  // 1) Direct stereographic vector Moon -> Sun
  const chordDeg = Math.atan2(sunDisc.v - moonObj.v, sunDisc.u - moonObj.u) * RAD2DEG;
  // 2) Exact conformal spherical great-circle tangent at Moon pointing toward Sun
  const vm = radecToUnitVec(moonObj.raDeg, moonObj.decDeg);
  const vs = radecToUnitVec(sunSt.raDeg, sunSt.decDeg);
  const dotMs = vm[0] * vs[0] + vm[1] * vs[1] + vm[2] * vs[2];
  const tx = vs[0] - dotMs * vm[0];
  const ty = vs[1] - dotMs * vm[1];
  const tz = vs[2] - dotMs * vm[2];
  const tn = Math.hypot(tx, ty, tz);
  let tangentDeg = chordDeg;
  if (tn > 1e-12) {
    const step = 0.05 * DEG2RAD;
    const stepped = unitVecToRadec(
      vm[0] + (step * tx) / tn,
      vm[1] + (step * ty) / tn,
      vm[2] + (step * tz) / tn
    );
    const stepDisc = raDecToDisc(stepped.raDeg, stepped.decDeg, lstDeg, latDeg);
    tangentDeg = Math.atan2(stepDisc.v - moonObj.v, stepDisc.u - moonObj.u) * RAD2DEG;
  }
  moonObj.moonBrightLimbPaDiscDeg = chordDeg;
  moonObj.moonBrightLimbTangentDiscDeg = tangentDeg;
  results.push(moonObj);

  // All 8 Planets Mercury..Pluto (Mercury..Neptune via VSOP87B, Pluto via Meeus Ch. 37 / DE441)
  const planetNames = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  for (let i = 0; i < planetNames.length; i++) {
    const name = planetNames[i];
    const st = computeBodyApparentState(name, jdTt, earthState, precMat, nut, meanOblRad, trueOblRad);
    const hz = raDecToAltAz(st.raDeg, st.decDeg, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
    const refractedAltDeg = applyAtmosphericRefractionDeg(hz.altDeg);
    const disc = altAzToDisc(hz.altDeg, hz.azDeg);
    const mag = planetVisualMag(
      name,
      st.rAu,
      st.deltaAu,
      st.phaseDeg,
      name === "Saturn" ? { jdTt, eclLonDeg: st.eclLonDeg, eclLatDeg: st.eclLatDeg } : null
    );
    const rx = computePlanetRetrogradeState(name, jdTt);

    results.push({
      name,
      entityIndex: ENTITY_SLOTS.PLANET_IDS[name],
      symbol: PLANET_SYMBOLS[name],
      raDeg: st.raDeg,
      decDeg: st.decDeg,
      j2000Vec: st.astEqJ2000,
      eclLonDeg: st.eclLonDeg,
      eclLatDeg: st.eclLatDeg,
      distAu: st.deltaAu,
      dLonDegPerDay: rx.dLonDegPerDay,
      isRetrograde: rx.isRetrograde,
      retrogradeFactor: rx.retrogradeFactor,
      altDeg: hz.altDeg,
      refractedAltDeg,
      azDeg: hz.azDeg,
      u: disc.u,
      v: disc.v,
      r: disc.r,
      mag,
      visible: hz.altDeg >= 0.0,
      apparentVisible: refractedAltDeg >= 0.0,
      phaseFrac: 0.5 * (1.0 + Math.cos(st.phaseDeg * DEG2RAD)),
    });
  }

  return results;
}

/**
 * Compute Pluto's apparent geocentric/horizontal ephemeris using Meeus Ch. 37 J/S/P harmonics
 * calibrated to NASA JPL DE441 (1850-2100) + VSOP87B Earth + light-time + annual aberration +
 * IAU 2006 precession + 63-term nutation. Pluto is now also returned natively in
 * `computeSolarSystem()` (10 canonical bodies); this standalone export is preserved for
 * backward compatibility.
 */
export function computePluto(timeState, latDeg) {
  const jdTt = timeState.jdTt;
  const lstDeg = timeState.lstDeg;

  const earthState = evalEarthStateJ2000(jdTt);
  const precMat = buildPrecessionMatrixFromTt(jdTt);
  const nut = computeNutation(jdTt);
  const meanOblRad = meanObliquityDeg(jdTt) * DEG2RAD;
  const trueOblRad = meanOblRad + nut.dEpsDeg * DEG2RAD;

  const st = computeBodyApparentState("Pluto", jdTt, earthState, precMat, nut, meanOblRad, trueOblRad);
  const hz = raDecToAltAz(st.raDeg, st.decDeg, lstDeg, latDeg) ?? { altDeg: NaN, azDeg: NaN };
  const refractedAltDeg = applyAtmosphericRefractionDeg(hz.altDeg);
  const disc = altAzToDisc(hz.altDeg, hz.azDeg);
  const mag = planetVisualMag("Pluto", st.rAu, st.deltaAu, st.phaseDeg);
  const rx = computePlanetRetrogradeState("Pluto", jdTt);

  return {
    name: "Pluto",
    entityIndex: ENTITY_SLOTS.PLANET_IDS.Pluto,
    symbol: PLANET_SYMBOLS.Pluto,
    raDeg: st.raDeg,
    decDeg: st.decDeg,
    j2000Vec: st.astEqJ2000,
    eclLonDeg: st.eclLonDeg,
    eclLatDeg: st.eclLatDeg,
    distAu: st.deltaAu,
    dLonDegPerDay: rx.dLonDegPerDay,
    isRetrograde: rx.isRetrograde,
    retrogradeFactor: rx.retrogradeFactor,
    altDeg: hz.altDeg,
    refractedAltDeg,
    azDeg: hz.azDeg,
    u: disc.u,
    v: disc.v,
    r: disc.r,
    mag,
    visible: hz.altDeg >= 0.0,
    apparentVisible: refractedAltDeg >= 0.0,
    phaseFrac: 0.5 * (1.0 + Math.cos(st.phaseDeg * DEG2RAD)),
  };
}

function moonMeanEclipticCartesianKm(jdTt) {
  const m = computeMoonGeocentricEcliptic(jdTt);
  const lam = m.meanEclLonDeg * DEG2RAD;
  const bet = m.latEclDeg * DEG2RAD;
  const cb = Math.cos(bet);
  return [m.distKm * cb * Math.cos(lam), m.distKm * cb * Math.sin(lam), m.distKm * Math.sin(bet)];
}

/**
 * Compute Mean & True (osculating) Lunar Nodes (North / Ascending and South / Descending).
 * True Node is derived directly from the instantaneous lunar orbital angular momentum vector
 * h = r x v via central finite difference (±0.01 day) of the 60-term ELP-2000/82 lunar ephemeris
 * plus Δψ nutation in longitude (matches NASA JPL DE441 osculating OM to < 0.55').
 */
export function computeLunarNodes(jdTt) {
  const validJdTt = toFiniteNumberOrNull(jdTt);
  if (validJdTt === null) return null;
  const T = (validJdTt - J2000_JD) / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T2 * T2;

  const meanEquinoxNorthLonDeg = mod360(
    125.0445479 - 1934.1362891 * T + 0.0020754 * T2 + T3 / 467441.0 - T4 / 60616000.0
  );

  // Instantaneous osculating ascending node from h = r x v (ascending node vector n = k x h = (-hy, hx, 0))
  const dt = 0.01;
  const r0 = moonMeanEclipticCartesianKm(validJdTt);
  const rM = moonMeanEclipticCartesianKm(validJdTt - dt);
  const rP = moonMeanEclipticCartesianKm(validJdTt + dt);
  const inv2dt = 0.5 / dt;
  const vx = (rP[0] - rM[0]) * inv2dt;
  const vy = (rP[1] - rM[1]) * inv2dt;
  const vz = (rP[2] - rM[2]) * inv2dt;
  const hx = r0[1] * vz - r0[2] * vy;
  const hy = r0[2] * vx - r0[0] * vz;

  const osculatingMeanNorthLonDeg = mod360(Math.atan2(hx, -hy) * RAD2DEG);
  const nut = computeNutation(validJdTt);
  const meanNorthLonDeg = mod360(meanEquinoxNorthLonDeg + nut.dPsiDeg);
  const meanSouthLonDeg = mod360(meanNorthLonDeg + 180.0);
  const trueNorthLonDeg = mod360(osculatingMeanNorthLonDeg + nut.dPsiDeg);
  const trueSouthLonDeg = mod360(trueNorthLonDeg + 180.0);

  return {
    meanNorthLonDeg,
    meanSouthLonDeg,
    meanEquinoxNorthLonDeg,
    trueNorthLonDeg,
    trueSouthLonDeg,
    osculatingMeanNorthLonDeg,
  };
}

// =============================================================================
// 4. GEOMETRIC CLIPPING, GREAT CIRCLES & GRATICULE
// =============================================================================

function clipSegmentToUnitDisc(p1, p2, rMax = 1.0) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const a = dx * dx + dy * dy;
  if (a < 1e-16) {
    return x1 * x1 + y1 * y1 <= rMax * rMax ? [p1, p2] : null;
  }
  const b = 2.0 * (x1 * dx + y1 * dy);
  const c = x1 * x1 + y1 * y1 - rMax * rMax;
  const disc = b * b - 4.0 * a * c;
  if (disc < 0.0) return null;

  const sq = Math.sqrt(Math.max(0.0, disc));
  const t0 = (-b - sq) / (2.0 * a);
  const t1 = (-b + sq) / (2.0 * a);
  const lo = Math.max(0.0, t0);
  const hi = Math.min(1.0, t1);
  if (hi < lo) return null;
  return [
    [x1 + lo * dx, y1 + lo * dy],
    [x1 + hi * dx, y1 + hi * dy],
  ];
}

function stitchPolylines(polylines, tol = 1e-3) {
  if (polylines.length <= 1) return polylines;
  const segs = polylines.map((s) => s.slice());
  let changed = true;
  while (changed && segs.length > 1) {
    changed = false;
    for (let i = 0; i < segs.length; i++) {
      for (let j = 0; j < segs.length; j++) {
        if (i === j) continue;
        const aEnd = segs[i][segs[i].length - 1];
        const bStart = segs[j][0];
        if (Math.hypot(aEnd[0] - bStart[0], aEnd[1] - bStart[1]) <= tol) {
          segs[i] = segs[i].concat(segs[j].slice(1));
          segs.splice(j, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }
  return segs;
}

function clipPolylineToDisc(pts, rMax = 1.0, maxStep = 0.65) {
  if (pts.length < 2) return [];
  const polylines = [];
  let cur = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (Math.hypot(p1[0], p1[1]) > 3.0 && Math.hypot(p2[0], p2[1]) > 3.0) {
      if (cur.length >= 2) polylines.push(cur);
      cur = [];
      continue;
    }
    const clipped = clipSegmentToUnitDisc(p1, p2, rMax);
    if (!clipped) {
      if (cur.length >= 2) polylines.push(cur);
      cur = [];
      continue;
    }
    const [q1, q2] = clipped;
    if (Math.hypot(q2[0] - q1[0], q2[1] - q1[1]) > maxStep) {
      if (cur.length >= 2) polylines.push(cur);
      cur = [];
      continue;
    }
    if (cur.length === 0) {
      cur = [q1, q2];
    } else {
      const last = cur[cur.length - 1];
      if (Math.hypot(q1[0] - last[0], q1[1] - last[1]) < 1e-4) {
        cur.push(q2);
      } else {
        if (cur.length >= 2) polylines.push(cur);
        cur = [q1, q2];
      }
    }
  }
  if (cur.length >= 2) polylines.push(cur);
  return stitchPolylines(polylines);
}

/**
 * Build exact horizon-flush Ecliptic & Celestial Equator (52-iter horizon bisection r = 1.000000),
 * full South-to-North Local Meridian (v = -1.0..+1.0), and 15° tick markers with tangents.
 */
export function buildGreatCircles(lstDeg, latDeg, obliquityDeg) {
  const eps = obliquityDeg * DEG2RAD;
  const cosEps = Math.cos(eps);
  const sinEps = Math.sin(eps);

  function eclipticPt(lamDeg) {
    const lam = lamDeg * DEG2RAD;
    const ra = mod360(Math.atan2(Math.sin(lam) * cosEps, Math.cos(lam)) * RAD2DEG);
    const dec = Math.asin(clamp(sinEps * Math.sin(lam), -1.0, 1.0)) * RAD2DEG;
    const { u, v } = raDecToDisc(ra, dec, lstDeg, latDeg);
    return [u, v];
  }

  function equatorPt(raDeg) {
    const { u, v } = raDecToDisc(raDeg, 0.0, lstDeg, latDeg);
    return [u, v];
  }

  function bisectHorizonCrossing(ptFn, degOut, degIn) {
    let lo = degOut;
    let hi = degIn;
    if (hi - lo > 180.0) lo += 360.0;
    else if (lo - hi > 180.0) hi += 360.0;
    for (let k = 0; k < 52; k++) {
      const mid = 0.5 * (lo + hi);
      const [um, vm] = ptFn(mod360(mid));
      if (Math.hypot(um, vm) <= 1.0) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    const degExact = mod360(0.5 * (lo + hi));
    let [ue, ve] = ptFn(degExact);
    const rn = Math.hypot(ue, ve);
    if (rn > 1e-12) {
      ue /= rn;
      ve /= rn;
    }
    return [ue, ve, degExact];
  }

  function continuousDegSamples(ptFn) {
    const raw = [];
    for (let deg = 0; deg < 360; deg++) {
      const [u, v] = ptFn(deg);
      raw.push([deg, u, v, Math.hypot(u, v) <= 1.0]);
    }

    let startIdx = -1;
    for (let i = 0; i < 360; i++) {
      const prev = raw[(i + 359) % 360];
      if (raw[i][3] && !prev[3]) {
        startIdx = i;
        break;
      }
    }

    if (startIdx === -1) {
      const anyInside = raw.some((r) => r[3]);
      if (!anyInside) return { ptsDeg: [], segments: [] };
      const ptsDeg = raw.map(([deg, u, v]) => [u, v, deg]);
      const dense = [];
      for (let k = 0; k <= 720; k++) {
        dense.push(ptFn(k * 0.5));
      }
      return { ptsDeg, segments: [dense] };
    }

    const insideDegs = [];
    for (let k = 0; k < 360; k++) {
      const [deg, u, v, inside] = raw[(startIdx + k) % 360];
      if (inside) {
        insideDegs.push([deg, u, v]);
      } else if (insideDegs.length > 0) {
        break;
      }
    }

    const firstInDeg = insideDegs[0][0];
    const prevOutDeg = (firstInDeg + 359) % 360;
    const lastInDeg = insideDegs[insideDegs.length - 1][0];
    const nextOutDeg = (lastInDeg + 1) % 360;

    const [uEnt, vEnt, degEnt] = bisectHorizonCrossing(ptFn, prevOutDeg, firstInDeg);
    const [uExt, vExt, degExt] = bisectHorizonCrossing(ptFn, nextOutDeg, lastInDeg);

    const ptsDeg = [[uEnt, vEnt, degEnt]];
    for (let i = 0; i < insideDegs.length; i++) {
      const [deg, u, v] = insideDegs[i];
      if (
        Math.hypot(u - uEnt, v - vEnt) > 1e-5 &&
        Math.hypot(u - uExt, v - vExt) > 1e-5
      ) {
        ptsDeg.push([u, v, deg]);
      }
    }
    ptsDeg.push([uExt, vExt, degExt]);

    const span = mod360(degExt - degEnt);
    const nSteps = Math.max(2, Math.round(span * 2.0));
    const dense = [[uEnt, vEnt]];
    for (let s = 1; s < nSteps; s++) {
      const dCur = mod360(degEnt + span * (s / nSteps));
      const [uc, vc] = ptFn(dCur);
      if (Math.hypot(uc, vc) <= 1.000001) {
        dense.push([uc, vc]);
      }
    }
    dense.push([uExt, vExt]);

    return { ptsDeg, segments: [dense] };
  }

  // Ecliptic
  const ecl = continuousDegSamples(eclipticPt);
  const eclipticTicks = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const [u, v] = eclipticPt(deg);
    if (Math.hypot(u, v) <= 0.992) {
      const [u2, v2] = eclipticPt(deg + 0.5);
      const [u1, v1] = eclipticPt(deg - 0.5);
      const tangentDeg = Math.atan2(v2 - v1, u2 - u1) * RAD2DEG;
      eclipticTicks.push({ deg, u, v, tangentDeg });
    }
  }

  // Celestial Equator
  const eq = continuousDegSamples(equatorPt);
  const equatorTicks = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const [u, v] = equatorPt(deg);
    if (Math.hypot(u, v) <= 0.992) {
      const [u2, v2] = equatorPt(deg + 0.5);
      const [u1, v1] = equatorPt(deg - 0.5);
      const tangentDeg = Math.atan2(v2 - v1, u2 - u1) * RAD2DEG;
      equatorTicks.push({ deg, u, v, tangentDeg });
    }
  }

  // Local Meridian: straight vertical line u = 0 from South (v = -1.0) to North (v = +1.0)
  const meridianSeg = [];
  for (let i = 0; i <= 100; i++) {
    meridianSeg.push([0.0, -1.0 + i * 0.02]);
  }
  const meridian = [meridianSeg];

  const southDec = latDeg >= 0.0 ? latDeg - 90.0 : -(90.0 + latDeg);
  const northDec = latDeg >= 0.0 ? 90.0 - latDeg : 90.0 + latDeg;
  const meridianPtsDeg = [[0.0, -1.0, southDec]];
  if (latDeg >= 0.0) {
    // Northern Hemisphere: South horizon (lat - 90) -> Zenith (lat) -> NCP (+90) via upper culmination (RA = LST)
    for (let dec = -90; dec <= 90; dec++) {
      const p = raDecToDisc(lstDeg, dec, lstDeg, latDeg);
      if (p.altDeg > 0.01 && Math.abs(p.v) < 0.9999) {
        meridianPtsDeg.push([p.u, p.v, dec]);
      }
    }
    // Past NCP -> North horizon (90 - lat) via lower culmination (RA = LST + 180°)
    for (let dec = 89; dec >= 1; dec--) {
      const p = raDecToDisc(mod360(lstDeg + 180.0), dec, lstDeg, latDeg);
      if (p.altDeg > 0.01 && Math.abs(p.v) < 0.9999) {
        meridianPtsDeg.push([p.u, p.v, dec]);
      }
    }
  } else {
    // Southern Hemisphere: South horizon (-(90 + lat)) -> SCP (-90) via lower culmination (RA = LST + 180°)
    for (let dec = -1; dec >= -89; dec--) {
      const p = raDecToDisc(mod360(lstDeg + 180.0), dec, lstDeg, latDeg);
      if (p.altDeg > 0.01 && Math.abs(p.v) < 0.9999) {
        meridianPtsDeg.push([p.u, p.v, dec]);
      }
    }
    // SCP (-90) -> Zenith (lat) -> North horizon (90 + lat) via upper culmination (RA = LST)
    for (let dec = -90; dec <= 90; dec++) {
      const p = raDecToDisc(lstDeg, dec, lstDeg, latDeg);
      if (p.altDeg > 0.01 && Math.abs(p.v) < 0.9999) {
        meridianPtsDeg.push([p.u, p.v, dec]);
      }
    }
  }
  meridianPtsDeg.push([0.0, 1.0, northDec]);

  const meridianTicks = [];
  if (latDeg >= 0.0) {
    for (let dec = -75; dec <= 90; dec += 15) {
      const p = raDecToDisc(lstDeg, dec, lstDeg, latDeg);
      if (p.altDeg >= 0.5 && Math.hypot(p.u, p.v) <= 0.992) {
        meridianTicks.push({ deg: dec, branch: "upper", u: p.u, v: p.v, tangentDeg: 90.0 });
      }
    }
    for (let dec = 75; dec >= 15; dec -= 15) {
      const p = raDecToDisc(mod360(lstDeg + 180.0), dec, lstDeg, latDeg);
      if (p.altDeg >= 0.5 && Math.hypot(p.u, p.v) <= 0.992) {
        meridianTicks.push({ deg: dec, branch: "lower", u: p.u, v: p.v, tangentDeg: 90.0 });
      }
    }
  } else {
    for (let dec = -15; dec >= -75; dec -= 15) {
      const p = raDecToDisc(mod360(lstDeg + 180.0), dec, lstDeg, latDeg);
      if (p.altDeg >= 0.5 && Math.hypot(p.u, p.v) <= 0.992) {
        meridianTicks.push({ deg: dec, branch: "lower", u: p.u, v: p.v, tangentDeg: 90.0 });
      }
    }
    for (let dec = -90; dec <= 75; dec += 15) {
      const p = raDecToDisc(lstDeg, dec, lstDeg, latDeg);
      if (p.altDeg >= 0.5 && Math.hypot(p.u, p.v) <= 0.992) {
        meridianTicks.push({ deg: dec, branch: "upper", u: p.u, v: p.v, tangentDeg: 90.0 });
      }
    }
  }

  return {
    ecliptic: ecl.segments,
    equator: eq.segments,
    meridian,
    eclipticTicks,
    equatorTicks,
    meridianTicks,
    eclipticPtsDeg: ecl.ptsDeg,
    equatorPtsDeg: eq.ptsDeg,
    meridianPtsDeg,
  };
}

// Precomputed static equatorial unit-sphere sample cache for fast 60fps `buildGraticule`
let GRAT_CACHE = null;
const GRAT_SCRATCH_U = new Float64Array(361);
const GRAT_SCRATCH_V = new Float64Array(361);
const SIN_NEG88 = Math.sin(-88.0 * DEG2RAD);

function getGraticuleCache() {
  if (GRAT_CACHE) return GRAT_CACHE;
  const raLines = [];
  for (let raDeg = 0; raDeg < 360; raDeg += 15) {
    const count = 161;
    const xyz = new Float64Array(count * 3);
    const raRad = raDeg * DEG2RAD;
    const cosRa = Math.cos(raRad);
    const sinRa = Math.sin(raRad);
    let idx = 0;
    for (let dec = -80; dec <= 80; dec += 1) {
      const decRad = dec * DEG2RAD;
      const cosDec = Math.cos(decRad);
      xyz[idx++] = cosDec * cosRa;
      xyz[idx++] = cosDec * sinRa;
      xyz[idx++] = Math.sin(decRad);
    }
    raLines.push({ raDeg, count, xyz });
  }

  const decCircles = [];
  const decVals = [-75, -60, -45, -30, -15, 15, 30, 45, 60, 75];
  for (let i = 0; i < decVals.length; i++) {
    const decDeg = decVals[i];
    const count = 361;
    const xyz = new Float64Array(count * 3);
    const decRad = decDeg * DEG2RAD;
    const cosDec = Math.cos(decRad);
    const sinDec = Math.sin(decRad);
    let idx = 0;
    for (let ra = 0; ra <= 360; ra += 1) {
      const raRad = ra * DEG2RAD;
      xyz[idx++] = cosDec * Math.cos(raRad);
      xyz[idx++] = cosDec * Math.sin(raRad);
      xyz[idx++] = sinDec;
    }
    decCircles.push({ decDeg, count, xyz });
  }

  const cardinals = { 0: "N", 90: "E", 180: "S", 270: "W" };
  const horizonAz = [];
  for (let az = 0; az < 360; az += 5) {
    const azR = az * DEG2RAD;
    const sinAz = Math.sin(azR);
    const cosAz = Math.cos(azR);
    horizonAz.push({
      azDeg: az,
      u: -sinAz,
      v: cosAz,
      sinAz,
      cosAz,
      major: az % 15 === 0,
      cardinal: cardinals[az] ?? "",
    });
  }

  GRAT_CACHE = { raLines, decCircles, horizonAz };
  return GRAT_CACHE;
}

function projectAndClipCachedPolyline(xyz, count, m00, m10, m20, m01, m11, m21, m02, m12, m22, rMax = 1.0, maxStep = 0.65) {
  let anyNear = false;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const x = xyz[i3];
    const y = xyz[i3 + 1];
    const z = xyz[i3 + 2];
    const enuZ = m20 * x + m21 * y + m22 * z;
    if (enuZ >= -0.05) anyNear = true;
    const enuX = m00 * x + m01 * y + m02 * z;
    const enuY = m10 * x + m11 * y + m12 * z;
    const zClamped = enuZ < SIN_NEG88 ? SIN_NEG88 : enuZ;
    const inv = 1.0 / (1.0 + zClamped);
    GRAT_SCRATCH_U[i] = -enuX * inv;
    GRAT_SCRATCH_V[i] = enuY * inv;
  }
  if (!anyNear) return [];

  const rMaxSq = rMax * rMax;
  const maxStepSq = maxStep * maxStep;
  const polylines = [];
  let cur = null;

  for (let i = 0; i < count - 1; i++) {
    const x1 = GRAT_SCRATCH_U[i];
    const y1 = GRAT_SCRATCH_V[i];
    const x2 = GRAT_SCRATCH_U[i + 1];
    const y2 = GRAT_SCRATCH_V[i + 1];
    const r1Sq = x1 * x1 + y1 * y1;
    const r2Sq = x2 * x2 + y2 * y2;

    // Fast reject: both far outside horizon disc
    if (r1Sq > 9.0 && r2Sq > 9.0) {
      if (cur && cur.length >= 2) polylines.push(cur);
      cur = null;
      continue;
    }

    let q1x, q1y, q2x, q2y;
    if (r1Sq <= rMaxSq && r2Sq <= rMaxSq) {
      q1x = x1; q1y = y1;
      q2x = x2; q2y = y2;
    } else {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const a = dx * dx + dy * dy;
      if (a < 1e-16) {
        if (cur && cur.length >= 2) polylines.push(cur);
        cur = null;
        continue;
      }
      const b = 2.0 * (x1 * dx + y1 * dy);
      const c = r1Sq - rMaxSq;
      const disc = b * b - 4.0 * a * c;
      if (disc < 0.0) {
        if (cur && cur.length >= 2) polylines.push(cur);
        cur = null;
        continue;
      }
      const sq = Math.sqrt(disc);
      const inv2a = 0.5 / a;
      const lo = Math.max(0.0, (-b - sq) * inv2a);
      const hi = Math.min(1.0, (-b + sq) * inv2a);
      if (hi < lo) {
        if (cur && cur.length >= 2) polylines.push(cur);
        cur = null;
        continue;
      }
      q1x = x1 + lo * dx;
      q1y = y1 + lo * dy;
      q2x = x1 + hi * dx;
      q2y = y1 + hi * dy;
    }

    const sdx = q2x - q1x;
    const sdy = q2y - q1y;
    if (sdx * sdx + sdy * sdy > maxStepSq) {
      if (cur && cur.length >= 2) polylines.push(cur);
      cur = null;
      continue;
    }

    if (!cur) {
      cur = [[q1x, q1y], [q2x, q2y]];
    } else {
      const last = cur[cur.length - 1];
      const ldx = q1x - last[0];
      const ldy = q1y - last[1];
      if (ldx * ldx + ldy * ldy < 1e-8) {
        cur.push([q2x, q2y]);
      } else {
        if (cur.length >= 2) polylines.push(cur);
        cur = [[q1x, q1y], [q2x, q2y]];
      }
    }
  }

  if (cur && cur.length >= 2) polylines.push(cur);
  return stitchPolylines(polylines);
}

/**
 * Build RA hour circles (every 15°), Dec parallels (every 15°), and 5°/15° horizon ticks.
 * Uses precomputed equatorial unit-sphere sample cache + fast 3x3 matrix projection
 * (zero per-sample trig) for smooth 60fps real-time playback.
 */
export function buildGraticule(lstDeg, latDeg, options = {}) {
  if (options && options.skipGraticule) {
    return { raLines: [], decCircles: [], horizonTicks: [] };
  }

  const cache = getGraticuleCache();
  const M = buildEqToEnuMatrix(lstDeg, latDeg);
  const m00 = M[0], m10 = M[1], m20 = M[2];
  const m01 = M[3], m11 = M[4], m21 = M[5];
  const m02 = M[6], m12 = M[7], m22 = M[8];

  const raLines = [];
  for (let i = 0; i < cache.raLines.length; i++) {
    const entry = cache.raLines[i];
    const segments = projectAndClipCachedPolyline(
      entry.xyz, entry.count,
      m00, m10, m20, m01, m11, m21, m02, m12, m22,
      1.0
    );
    if (segments.length > 0) {
      raLines.push({ raDeg: entry.raDeg, segments });
    }
  }

  const decCircles = [];
  for (let i = 0; i < cache.decCircles.length; i++) {
    const entry = cache.decCircles[i];
    const segments = projectAndClipCachedPolyline(
      entry.xyz, entry.count,
      m00, m10, m20, m01, m11, m21, m02, m12, m22,
      1.0
    );
    if (segments.length > 0) {
      decCircles.push({ decDeg: entry.decDeg, segments });
    }
  }

  const horizonTicks = [];
  const latR = latDeg * DEG2RAD;
  const cosLat = Math.cos(latR);
  const sinLat = Math.sin(latR);
  for (let i = 0; i < cache.horizonAz.length; i++) {
    const h = cache.horizonAz[i];
    const decH = Math.asin(clamp(cosLat * h.cosAz, -1.0, 1.0));
    const haH = Math.atan2(-h.sinAz, -sinLat * h.cosAz);
    const raH = mod360(lstDeg - haH * RAD2DEG);
    horizonTicks.push({
      azDeg: h.azDeg,
      u: h.u,
      v: h.v,
      raDeg: raH,
      decDeg: decH * RAD2DEG,
      major: h.major,
      cardinal: h.cardinal,
    });
  }

  return { raLines, decCircles, horizonTicks };
}

// =============================================================================
// 5. STAR VISIBILITY COUNTER & COMPOSITE SKY STATE
// =============================================================================

/**
 * Count visible stars from a parsed `stars.bin` catalog using the exact GPU skyMatrix
 * projection (r <= rMax, mag < magMax).
 */
export function countVisibleStars(stars, skyMatrix, opts = {}) {
  const rMax = opts.rMax ?? SHEET.starClipR;
  const rMaxSq = rMax * rMax;
  const magMax = opts.magMax ?? 5.5;

  const m00 = skyMatrix[0], m10 = skyMatrix[1], m20 = skyMatrix[2];
  const m01 = skyMatrix[3], m11 = skyMatrix[4], m21 = skyMatrix[5];
  const m02 = skyMatrix[6], m12 = skyMatrix[7], m22 = skyMatrix[8];

  const { count, positions, mags, flags } = stars;
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, total: 0 };

  for (let i = 0; i < count; i++) {
    const mag = mags[i];
    if (mag >= magMax) continue;
    const i3 = i * 3;
    const x = positions[i3];
    const y = positions[i3 + 1];
    const z = positions[i3 + 2];

    const enuZ = m20 * x + m21 * y + m22 * z;
    if (enuZ < 0.0) continue;

    const enuX = m00 * x + m01 * y + m02 * z;
    const enuY = m10 * x + m11 * y + m12 * z;
    const inv = 1.0 / (1.0 + enuZ);
    const u = -enuX * inv;
    const v = enuY * inv;
    if (u * u + v * v <= rMaxSq) {
      const tier = flags[i] & 0x7;
      if (tier >= 1 && tier <= 5) {
        counts[tier]++;
        counts.total++;
      }
    }
  }
  return counts;
}

/**
 * Compute complete sky state for a given observer location & instant.
 * Suitable for both initial setup and 60fps time scrubbing.
 */
export function computeSkyState(params, catalogs = null) {
  const latDeg = toFiniteNumberOrNull(params.latDeg) ?? NaN;
  const lonDeg = toFiniteNumberOrNull(params.lonDeg) ?? NaN;

  const validJdUtc = toFiniteNumberOrNull(params.jdUtc);
  const useAutoDst =
    typeof params.ianaTz === "string" &&
    params.ianaTz.trim() !== "" &&
    (!params.tzOffsetStr || params.autoResolveDst !== false);
  const effectiveTimeStr = params.timeStr ?? "00:00:00";
  const resolvedTzOffsetStr = useAutoDst
    ? (validJdUtc !== null
        ? resolveIanaTzOffsetStrForUtcMs(
            params.ianaTz,
            Math.round(((validJdUtc - 2440587.5) * 86400000.0) / 1000.0) * 1000,
            params.tzOffsetStr ?? "UTC"
          )
        : resolveIanaTzOffsetStr(
            params.ianaTz,
            params.dateStr,
            effectiveTimeStr,
            params.tzOffsetStr ?? "UTC"
          ))
    : (params.tzOffsetStr ?? "UTC");

  const timeState =
    validJdUtc !== null
      ? computeTimeState({
          jdUtc: validJdUtc,
          tzOffsetStr: resolvedTzOffsetStr,
          lonDeg,
        })
      : computeTimeState(
          params.dateStr,
          effectiveTimeStr,
          resolvedTzOffsetStr,
          lonDeg
        );

  // Optional continuous de-spun LST override for buttery-smooth multi-day/yearly orbital motion:
  // keeps exact continuous float64 planetary ephemeris & precession while preventing 360°/day diurnal strobe!
  const validLstOverride = toFiniteNumberOrNull(params.lstDegOverride);
  if (validLstOverride !== null) {
    timeState.lstDeg = mod360(validLstOverride);
  }

  const { lstDeg, jdUtc, obliquityDeg } = timeState;
  const precessionMatrix = buildPrecessionMatrix(jdUtc);
  const nutationMatrix = buildNutationMatrix(jdUtc);
  const eqToEnuMatrix = buildEqToEnuMatrix(lstDeg, latDeg);
  const skyMatrix = buildSkyMatrix(lstDeg, latDeg, jdUtc);

  const planets = computeSolarSystem(timeState, latDeg);
  const pluto = planets.find((p) => p.name === "Pluto") ?? null;
  const moon = planets.find((p) => p.name === "Moon") ?? null;
  const sun = planets.find((p) => p.name === "Sun") ?? null;

  const includeGreatCircles = params.includeGreatCircles !== false;
  const includeGraticule = params.includeGraticule !== false && !params.skipGraticule;
  const greatCircles = includeGreatCircles
    ? buildGreatCircles(lstDeg, latDeg, obliquityDeg)
    : null;
  const graticule = includeGraticule ? buildGraticule(lstDeg, latDeg) : null;

  const polaris = raDecToDisc(37.9545, 89.2641, lstDeg, latDeg, jdUtc);
  const ncp = raDecToDisc(0.0, 90.0, lstDeg, latDeg);
  const scp = raDecToDisc(0.0, -90.0, lstDeg, latDeg);

  const specialPoints = {
    zenith: { u: 0.0, v: 0.0, r: 0.0, altDeg: 90.0, azDeg: 0.0 },
    northCelestialPole: ncp,
    southCelestialPole: scp,
    polaris: { hip: 11767, ...polaris },
  };

  const starCounts =
    params.skipStarCounts
      ? (params.cachedStarCounts ?? null)
      : (catalogs && catalogs.stars
          ? countVisibleStars(catalogs.stars, skyMatrix)
          : null);

  return {
    latDeg,
    lonDeg,
    timeState,
    precessionMatrix,
    nutationMatrix,
    eqToEnuMatrix,
    skyMatrix,
    planets,
    sun,
    moon,
    pluto,
    greatCircles,
    graticule,
    specialPoints,
    starCounts,
  };
}
