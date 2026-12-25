/**
 * Pure ES ephemeris sampling, exact-crossing bisection, retrograde station
 * detection, aspect evaluation, and Cousto orbital-octave tuning.
 *
 * Imports ONLY Pathfindr canonical SSOT engines (Laws 1-4 of heavens/AGENTS.md).
 * Safe in Web Workers, browsers, and Node.js (zero DOM).
 */

import {
  computeBodyEclipticLonDeg,
  computeLunarNodes,
  computePlanetRetrogradeState,
  computeDeltaTSec,
} from "../../heavens/src/ephemeris/ephemeris.js";
import {
  computeBirthChart,
  lonToTropicalSignParts,
  ZODIAC_SIGNS,
} from "../../heavens/src/ephemeris/astrology.js";
import {
  toFiniteNumberOrNull,
  mod360,
  computeEclipticDeltaDeg,
  isAstrologicalTarget,
  findCompassAspectForDelta,
  getCanonicalAspectOrb,
  COMPASS_ASPECTS,
} from "../../heavens/src/ephemeris/compass-engine.js";
import { SYNODIC_ORBITAL_FACTS } from "../../heavens/src/data/sky-events-catalog.js";
import { CONSENSUS_ASPECTS } from "../../heavens/src/data/astro-consensus-matrix.js";
import {
  signedWrap180,
  CYLINDER_RADIUS,
  CYLINDER_LENGTH,
  getAnchorLonDeg,
  jdToBaseX,
  projectToCylinder,
} from "./geometry-math.js";
import {
  PLANET_COLORS_DARK,
  PLANET_GLYPHS,
  ASPECT_TOKENS,
} from "../../heavens/src/data/celestial-tokens.js";

export const DAYS_PER_JULIAN_YEAR = 365.25;
export const UNIX_EPOCH_JD = 2440587.5;
export const MS_PER_DAY = 86400000;
export const SECONDS_PER_DAY = 86400;
export const COUSTO_OCTAVE_LOW_HZ = 130.81278265; // C3
export const COUSTO_OCTAVE_HIGH_HZ = 261.6255653; // C4
export const MOON_SIDEREAL_DAYS = 27.321661;

export const DECADE_BODIES = Object.freeze([
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "North Node",
]);

export const YEAR_BODIES = Object.freeze([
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
  "North Node",
]);

const DECADE_STEP_DAYS = Object.freeze({
  Jupiter: 10.0,
  Saturn: 16.0,
  Uranus: 30.0,
  Neptune: 30.0,
  Pluto: 30.0,
  "North Node": 20.0,
});

const YEAR_STEP_DAYS = Object.freeze({
  Moon: 0.5,
  Sun: 1.0,
  Mercury: 1.0,
  Venus: 1.0,
  Mars: 1.0,
  Jupiter: 3.0,
  Saturn: 3.0,
  Uranus: 3.0,
  Neptune: 3.0,
  Pluto: 3.0,
  "North Node": 1.0,
});

const STATION_ELIGIBLE = new Set([
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
]);

const TRIVIAL_AXIS_PAIRS = new Set([
  "North Node|South Node",
  "South Node|North Node",
  "Ascendant|Descendant",
  "Descendant|Ascendant",
  "IC|Midheaven",
  "Midheaven|IC",
  "ASC|DSC",
  "DSC|ASC",
  "IC|MC",
  "MC|IC",
]);

export function jdUtcToTt(jdUtc) {
  const valid = toFiniteNumberOrNull(jdUtc);
  if (valid === null) return null;
  const dtSec = toFiniteNumberOrNull(computeDeltaTSec(valid));
  return valid + (dtSec !== null ? dtSec : 69.2) / SECONDS_PER_DAY;
}

export function jdToIsoDate(jdUtc) {
  const valid = toFiniteNumberOrNull(jdUtc);
  if (valid === null) return "";
  return new Date((valid - UNIX_EPOCH_JD) * MS_PER_DAY).toISOString().slice(0, 10);
}

export function jdToIsoDateTime(jdUtc) {
  const valid = toFiniteNumberOrNull(jdUtc);
  if (valid === null) return "";
  return new Date((valid - UNIX_EPOCH_JD) * MS_PER_DAY).toISOString().slice(0, 16) + "Z";
}

/**
 * Evaluate exact apparent tropical ecliptic longitude (deg [0, 360)) for any
 * supported body (Sun..Pluto, North Node, South Node) at `jdUtc`.
 */
export function evaluateBodyLonDegAtJdUtc(bodyName, jdUtc, nodeMode = "true") {
  const jdTt = jdUtcToTt(jdUtc);
  if (jdTt === null || typeof bodyName !== "string") return null;

  if (bodyName === "North Node" || bodyName === "South Node") {
    const nodes = computeLunarNodes(jdTt);
    if (!nodes) return null;
    const raw =
      bodyName === "North Node"
        ? nodeMode === "mean"
          ? nodes.meanNorthLonDeg
          : nodes.trueNorthLonDeg
        : nodeMode === "mean"
          ? nodes.meanSouthLonDeg
          : nodes.trueSouthLonDeg;
    return toFiniteNumberOrNull(mod360(raw));
  }

  return toFiniteNumberOrNull(computeBodyEclipticLonDeg(bodyName, jdTt));
}

/**
 * Evaluate retrograde boolean and speed (deg/day) cleanly without null-to-zero coercion.
 */
export function evaluateBodyMotionAtJdUtc(bodyName, jdUtc, nodeMode = "true") {
  const jdTt = jdUtcToTt(jdUtc);
  if (jdTt === null || typeof bodyName !== "string") {
    return { isRetrograde: null, dLonDegPerDay: null };
  }

  if (bodyName === "North Node" || bodyName === "South Node") {
    if (nodeMode === "mean") {
      return { isRetrograde: true, dLonDegPerDay: -0.052954 };
    }
    const lonPrev = evaluateBodyLonDegAtJdUtc(bodyName, jdUtc - 0.5, nodeMode);
    const lonNext = evaluateBodyLonDegAtJdUtc(bodyName, jdUtc + 0.5, nodeMode);
    if (lonPrev === null || lonNext === null) {
      return { isRetrograde: null, dLonDegPerDay: null };
    }
    const speed = signedWrap180(lonNext - lonPrev);
    return { isRetrograde: speed < 0, dLonDegPerDay: speed };
  }

  if (bodyName === "Sun" || bodyName === "Moon") {
    const lonPrev = toFiniteNumberOrNull(computeBodyEclipticLonDeg(bodyName, jdTt - 0.5));
    const lonNext = toFiniteNumberOrNull(computeBodyEclipticLonDeg(bodyName, jdTt + 0.5));
    if (lonPrev === null || lonNext === null) {
      return { isRetrograde: false, dLonDegPerDay: null };
    }
    return { isRetrograde: false, dLonDegPerDay: signedWrap180(lonNext - lonPrev) };
  }

  const rxState = computePlanetRetrogradeState(bodyName, jdTt);
  if (!rxState) return { isRetrograde: null, dLonDegPerDay: null };
  return {
    isRetrograde: rxState.isRetrograde === true,
    dLonDegPerDay: toFiniteNumberOrNull(rxState.dLonDegPerDay),
  };
}

export function getScopeWindow(scope, birthJdUtc, centerJdUtc = null) {
  const validBirth = toFiniteNumberOrNull(birthJdUtc);
  if (validBirth === null) return null;
  if (scope === "year") {
    const anchor = toFiniteNumberOrNull(centerJdUtc) ?? validBirth + 30 * DAYS_PER_JULIAN_YEAR;
    const half = DAYS_PER_JULIAN_YEAR * 0.5; // 182.625 d
    return {
      scope: "year",
      jdStart: anchor - half,
      jdEnd: anchor + half,
      centerJdUtc: anchor,
      bodies: [...YEAR_BODIES],
    };
  }
  return {
    scope: "decade",
    jdStart: validBirth,
    jdEnd: validBirth + 100 * DAYS_PER_JULIAN_YEAR,
    centerJdUtc: toFiniteNumberOrNull(centerJdUtc) ?? validBirth + 30 * DAYS_PER_JULIAN_YEAR,
    bodies: [...DECADE_BODIES],
  };
}

export function getStepDaysForBody(bodyName, scope, nodeMode = "true") {
  if (scope === "year") {
    return YEAR_STEP_DAYS[bodyName] ?? 3.0;
  }
  if (bodyName === "North Node" || bodyName === "South Node") {
    return nodeMode === "true" ? 10.0 : 30.0;
  }
  return DECADE_STEP_DAYS[bodyName] ?? 60.0;
}

/**
 * Sample body ephemeris tracks into transferable Float64Array / Uint8Array buffers.
 */
export function sampleScopeTracks({
  scope = "decade",
  jdStart,
  jdEnd,
  bodies = null,
  nodeMode = "true",
}) {
  const start = toFiniteNumberOrNull(jdStart);
  const end = toFiniteNumberOrNull(jdEnd);
  if (start === null || end === null || end <= start) {
    throw new Error("sampleScopeTracks requires finite jdEnd > jdStart");
  }

  const list = Array.isArray(bodies) && bodies.length > 0
    ? bodies
    : scope === "year"
      ? YEAR_BODIES
      : DECADE_BODIES;

  const tracks = {};
  for (const body of list) {
    const step = getStepDaysForBody(body, scope, nodeMode);
    const count = Math.max(2, Math.ceil((end - start) / step) + 1);
    const jdArr = new Float64Array(count);
    const lonArr = new Float64Array(count);
    const rxArr = new Uint8Array(count);

    for (let i = 0; i < count; i++) {
      const jd = i === count - 1 ? end : Math.min(end, start + i * step);
      jdArr[i] = jd;
      const lon = evaluateBodyLonDegAtJdUtc(body, jd, nodeMode);
      lonArr[i] = lon !== null ? lon : Number.NaN;
      const motion = evaluateBodyMotionAtJdUtc(body, jd, nodeMode);
      rxArr[i] = motion.isRetrograde === true ? 1 : 0;
    }

    tracks[body] = {
      body,
      stepDays: step,
      count,
      jdUtc: jdArr,
      lonDeg: lonArr,
      isRx: rxArr,
    };
  }

  return {
    scope,
    jdStart: start,
    jdEnd: end,
    nodeMode,
    tracks,
  };
}

/**
 * Extract tropical zodiac sign name from `lonToTropicalSignParts()` safely.
 * Note: `lonToTropicalSignParts()` returns `{ sign: { name, ... }, degFormatted }`.
 */
export function getSignName(lonParts) {
  return lonParts?.sign?.name || "";
}

/**
 * Strict validation for read-only saved birth profiles read from localStorage.
 * Rejects malformed dates (e.g. "bad", "1994-99-99", "2023-02-29"), bad times,
 * and non-finite or out-of-range coordinates (Law 2).
 */
export function isValidSavedProfile(profile) {
  if (!profile || typeof profile !== "object") return false;
  if (typeof profile.dateStr !== "string") return false;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(profile.dateStr.trim());
  if (!dm) return false;
  const y = Number.parseInt(dm[1], 10);
  const m = Number.parseInt(dm[2], 10);
  const d = Number.parseInt(dm[3], 10);
  if (y < 1800 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return false;
  }

  const lat = toFiniteNumberOrNull(profile.latDeg);
  const lon = toFiniteNumberOrNull(profile.lonDeg);
  if (lat === null || lon === null) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;

  if (profile.timeUnknown !== true && profile.timeStr !== undefined && profile.timeStr !== null && profile.timeStr !== "") {
    if (typeof profile.timeStr !== "string") return false;
    const tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(profile.timeStr.trim());
    if (!tm) return false;
    const hh = Number.parseInt(tm[1], 10);
    const mm = Number.parseInt(tm[2], 10);
    const ss = tm[3] !== undefined ? Number.parseInt(tm[3], 10) : 0;
    if (hh > 23 || mm > 59 || ss > 59) return false;
  }

  return true;
}

const NATAL_TARGETS_CACHE = new WeakMap();

/**
 * Extract verified astrological natal targets (Law 2 + Law 3 gated).
 * Cached per (natalChart, nodeMode) so 60fps playback never reallocates targets.
 */
export function getNatalTargets(natalChart, nodeMode = "true") {
  if (!natalChart || typeof natalChart !== "object") return [];
  const modeKey = nodeMode === "mean" ? "mean" : "true";
  let byMode = NATAL_TARGETS_CACHE.get(natalChart);
  if (byMode && byMode[modeKey]) {
    return byMode[modeKey];
  }
  const targets = [];

  for (const p of natalChart.placements || []) {
    const lon = toFiniteNumberOrNull(p?.eclLonDeg);
    if (lon === null || !p?.name) continue;
    targets.push({
      name: p.name,
      kind: "natal",
      isNatal: true,
      eclLonDeg: mod360(lon),
      sign: p.name && p.sign ? p.sign : getSignName(lonToTropicalSignParts(lon)),
      isRetrograde: p.isRetrograde === true,
    });
  }

  const nnSource =
    modeKey === "mean" ? natalChart.meanNorthNodeSign : natalChart.northNodeSign;
  const nnLon = toFiniteNumberOrNull(nnSource?.eclLonDeg);
  if (nnLon !== null) {
    targets.push({
      name: "North Node",
      kind: "natal",
      isNatal: true,
      eclLonDeg: mod360(nnLon),
      sign: nnSource.name || getSignName(lonToTropicalSignParts(nnLon)),
      isRetrograde: modeKey === "mean",
    });
    const snLon = mod360(nnLon + 180);
    targets.push({
      name: "South Node",
      kind: "natal",
      isNatal: true,
      eclLonDeg: snLon,
      sign: getSignName(lonToTropicalSignParts(snLon)),
      isRetrograde: modeKey === "mean",
    });
  }

  if (natalChart.timeUnknown !== true) {
    const angleEntries = [
      ["Ascendant", natalChart.risingSign],
      ["Descendant", natalChart.descendantSign],
      ["Midheaven", natalChart.mcSign],
      ["IC", natalChart.icSign],
    ];
    for (const [name, obj] of angleEntries) {
      const lon = toFiniteNumberOrNull(obj?.eclLonDeg);
      if (lon === null) continue;
      targets.push({
        name,
        kind: "natal",
        isNatal: true,
        eclLonDeg: mod360(lon),
        sign: obj.name || getSignName(lonToTropicalSignParts(lon)),
        isRetrograde: false,
      });
    }
  }

  const filtered = targets.filter((t) => isAstrologicalTarget(t));
  if (!byMode) {
    byMode = {};
    NATAL_TARGETS_CACHE.set(natalChart, byMode);
  }
  byMode[modeKey] = filtered;
  return filtered;
}

function goldenSectionMinAbs(fn, a, b, iters = 18) {
  const phi = (Math.sqrt(5) - 1) * 0.5;
  let lo = a;
  let hi = b;
  let c = hi - phi * (hi - lo);
  let d = lo + phi * (hi - lo);
  let fc = Math.abs(fn(c));
  let fd = Math.abs(fn(d));

  for (let i = 0; i < iters; i++) {
    if (fc < fd) {
      hi = d;
      d = c;
      fd = fc;
      c = hi - phi * (hi - lo);
      fc = Math.abs(fn(c));
    } else {
      lo = c;
      c = d;
      fc = fd;
      d = lo + phi * (hi - lo);
      fd = Math.abs(fn(d));
    }
  }
  const mid = 0.5 * (lo + hi);
  return { jd: mid, absErr: Math.abs(fn(mid)) };
}

function bisectCrossing(fn, t0, t1, g0, iters = 22) {
  let lo = t0;
  let hi = t1;
  let glo = g0;
  for (let k = 0; k < iters; k++) {
    const mid = 0.5 * (lo + hi);
    const gm = fn(mid);
    if (!Number.isFinite(gm)) return null;
    if ((glo <= 0 && gm >= 0) || (glo >= 0 && gm <= 0)) {
      hi = mid;
    } else {
      lo = mid;
      glo = gm;
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Scan ALL exact natal returns across `[jdStart, jdEnd]`, including 3-pass
 * retrograde returns and optional graze minima inside `maxOrb`.
 * Uses 1-day stepping for True North Node so osculating wobble never skips a pass.
 */
export function scanNatalReturns(
  natalChart,
  jdStart,
  jdEnd,
  bodies = DECADE_BODIES,
  nodeMode = "true",
  opts = {}
) {
  const start = toFiniteNumberOrNull(jdStart);
  const end = toFiniteNumberOrNull(jdEnd);
  if (!natalChart || start === null || end === null || end <= start) return [];

  const birthJd = toFiniteNumberOrNull(natalChart.timeState?.jdUtc);
  const scanStart = birthJd !== null ? Math.max(start, birthJd + 365.25 * 0.25) : start;
  if (scanStart >= end) return [];

  const natalTargets = getNatalTargets(natalChart, nodeMode);
  const natalMap = new Map(natalTargets.map((t) => [t.name, t.eclLonDeg]));
  const conjOrb = toFiniteNumberOrNull(opts.maxOrb) ?? getCanonicalAspectOrb("Conjunction")?.maxOrb ?? 8.0;
  const dedupeDays = 0.02;

  const allReturns = [];

  for (const body of bodies) {
    const natalLon = toFiniteNumberOrNull(natalMap.get(body));
    if (natalLon === null) continue;

    // Step tight enough to catch True Node osculation and outer retrograde loops cleanly.
    const stepDays =
      body === "Moon"
        ? 0.5
        : body === "North Node" || body === "South Node"
          ? nodeMode === "true"
            ? 1.0
            : 10.0
          : body === "Mercury" || body === "Venus" || body === "Sun" || body === "Mars"
            ? 1.0
            : 10.0;

    const deltaFn = (jdUtc) => {
      const lon = evaluateBodyLonDegAtJdUtc(body, jdUtc, nodeMode);
      if (lon === null) return Number.NaN;
      return signedWrap180(lon - natalLon);
    };

    const hits = [];
    let tPrev = scanStart;
    let gPrev = deltaFn(tPrev);
    let prevAbs = Number.isFinite(gPrev) ? Math.abs(gPrev) : Infinity;

    for (let t = scanStart + stepDays; t <= end + 1e-9; t += stepDays) {
      const tc = Math.min(t, end);
      const gCurr = deltaFn(tc);
      const currAbs = Number.isFinite(gCurr) ? Math.abs(gCurr) : Infinity;

      if (
        Number.isFinite(gPrev) &&
        Number.isFinite(gCurr) &&
        Math.abs(gCurr - gPrev) < 90.0
      ) {
        const crossed = (gPrev <= 0 && gCurr >= 0) || (gPrev >= 0 && gCurr <= 0);
        if (crossed) {
          const jdHit = bisectCrossing(deltaFn, tPrev, tc, gPrev, 22);
          if (jdHit !== null) {
            const lonHit = evaluateBodyLonDegAtJdUtc(body, jdHit, nodeMode);
            if (lonHit !== null) {
              const motion = evaluateBodyMotionAtJdUtc(body, jdHit, nodeMode);
              hits.push({
                body,
                jdUtc: jdHit,
                lonDeg: lonHit,
                natalLonDeg: natalLon,
                orbDeg: Math.abs(signedWrap180(lonHit - natalLon)),
                isRetrograde: motion.isRetrograde === true,
                exact: true,
                dateIso: jdToIsoDate(jdHit),
              });
            }
          }
        } else if (
          body !== "North Node" &&
          body !== "South Node" &&
          (prevAbs <= Math.min(conjOrb, 3.0) || currAbs <= Math.min(conjOrb, 3.0))
        ) {
          // Near-grazing outer-planet turnaround within <= 3.0 deg orb (exclude osculating True Node wobble flood).
          const grazeCap = Math.min(conjOrb, 3.0);
          const gMid = deltaFn(0.5 * (tPrev + tc));
          if (
            Number.isFinite(gMid) &&
            Math.abs(gMid) < Math.min(prevAbs, currAbs) &&
            Math.abs(gMid) <= grazeCap
          ) {
            const minRes = goldenSectionMinAbs(deltaFn, tPrev, tc, 18);
            if (minRes.absErr <= grazeCap) {
              const lonHit = evaluateBodyLonDegAtJdUtc(body, minRes.jd, nodeMode);
              if (lonHit !== null) {
                const motion = evaluateBodyMotionAtJdUtc(body, minRes.jd, nodeMode);
                hits.push({
                  body,
                  jdUtc: minRes.jd,
                  lonDeg: lonHit,
                  natalLonDeg: natalLon,
                  orbDeg: minRes.absErr,
                  isRetrograde: motion.isRetrograde === true,
                  exact: minRes.absErr < 0.05,
                  graze: minRes.absErr >= 0.05,
                  dateIso: jdToIsoDate(minRes.jd),
                });
              }
            }
          }
        }
      }

      tPrev = tc;
      gPrev = gCurr;
      prevAbs = currAbs;
      if (tc >= end) break;
    }

    // Deduplicate hits within 0.02 days, preferring smaller orb.
    hits.sort((a, b) => a.jdUtc - b.jdUtc);
    const deduped = [];
    for (const h of hits) {
      const prev = deduped[deduped.length - 1];
      if (prev && Math.abs(h.jdUtc - prev.jdUtc) <= dedupeDays) {
        if (h.orbDeg < prev.orbDeg) deduped[deduped.length - 1] = h;
      } else {
        deduped.push(h);
      }
    }

    // Group exact crossings separated by < 450 days into P1/P2/P3 cycles; grazes never bump pass numbers.
    let cycleIndex = 0;
    let passInCycle = 0;
    let lastExactJd = -Infinity;
    for (let i = 0; i < deduped.length; i++) {
      const h = deduped[i];
      let assignedCycle = cycleIndex || 1;
      let assignedPass = null;
      if (h.exact) {
        if (lastExactJd === -Infinity || h.jdUtc - lastExactJd > 450) {
          cycleIndex += 1;
          passInCycle = 1;
        } else {
          passInCycle += 1;
        }
        assignedCycle = cycleIndex;
        assignedPass = passInCycle;
        lastExactJd = h.jdUtc;
      }
      const signParts = lonToTropicalSignParts(h.lonDeg);
      allReturns.push({
        ...h,
        graze: h.exact ? false : true,
        cycleIndex: assignedCycle,
        passIndex: assignedPass,
        signName: getSignName(signParts),
        degFormatted: signParts?.degFormatted || "",
        ageYears: birthJd !== null ? (h.jdUtc - birthJd) / DAYS_PER_JULIAN_YEAR : null,
      });
    }
  }

  return allReturns.sort((a, b) => a.jdUtc - b.jdUtc);
}

/**
 * Scan retrograde station flips (`Direct -> Rx` and `Rx -> Direct`) by
 * bisecting `computePlanetRetrogradeState(body, jdTt).isRetrograde` (16 iterations).
 */
export function scanRetrogradeStations(jdStart, jdEnd, bodies = YEAR_BODIES) {
  const start = toFiniteNumberOrNull(jdStart);
  const end = toFiniteNumberOrNull(jdEnd);
  if (start === null || end === null || end <= start) return [];

  const stations = [];
  for (const body of bodies) {
    if (!STATION_ELIGIBLE.has(body)) continue;
    const stepDays = body === "Mercury" || body === "Venus" || body === "Mars" ? 2.0 : 8.0;

    const isRxAt = (jdUtc) => {
      const jdTt = jdUtcToTt(jdUtc);
      if (jdTt === null) return null;
      const st = computePlanetRetrogradeState(body, jdTt);
      return st ? st.isRetrograde === true : null;
    };

    let tPrev = start;
    let rxPrev = isRxAt(tPrev);
    for (let t = start + stepDays; t <= end + 1e-9; t += stepDays) {
      const tc = Math.min(t, end);
      const rxCurr = isRxAt(tc);
      if (rxPrev !== null && rxCurr !== null && rxPrev !== rxCurr) {
        let lo = tPrev;
        let hi = tc;
        for (let k = 0; k < 16; k++) {
          const mid = 0.5 * (lo + hi);
          const rm = isRxAt(mid);
          if (rm === null) break;
          if (rm === rxPrev) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        const jdHit = 0.5 * (lo + hi);
        const lonHit = evaluateBodyLonDegAtJdUtc(body, jdHit);
        const signParts = lonHit !== null ? lonToTropicalSignParts(lonHit) : null;
        stations.push({
          body,
          direction: rxCurr ? "retrograde" : "direct",
          label: rxCurr ? "Station Rx" : "Station Direct",
          jdUtc: jdHit,
          dateIso: jdToIsoDate(jdHit),
          lonDeg: lonHit,
          signName: getSignName(signParts),
          degFormatted: signParts?.degFormatted || "",
        });
      }
      tPrev = tc;
      rxPrev = rxCurr;
      if (tc >= end) break;
    }
  }

  return stations.sort((a, b) => a.jdUtc - b.jdUtc);
}

/**
 * Evaluate exact active ecliptic aspects at `jdUtc` using canonical SSOT functions
 * (`isAstrologicalTarget`, `computeEclipticDeltaDeg`, `findCompassAspectForDelta`,
 * `getCanonicalAspectOrb`). Skips trivial opposite axes.
 */
export function scanActiveAspectsAtJd(
  transitLonMapOrTracks,
  natalChart,
  jdUtc,
  mode = "transit_natal",
  opts = {}
) {
  if (mode === "off") return [];
  const validJd = toFiniteNumberOrNull(jdUtc);
  if (validJd === null) return [];

  const nodeMode = opts.nodeMode || "true";
  const includeMinor = opts.includeMinor === true;
  const visibleBodies = opts.visibleBodies instanceof Set ? opts.visibleBodies : null;
  const exactEval = opts.exactEval === true;

  // Build validated astrological transit targets at jdUtc.
  const transitTargets = [];
  const candidateNames = Array.isArray(opts.bodies)
    ? opts.bodies
    : transitLonMapOrTracks instanceof Map
      ? Array.from(transitLonMapOrTracks.keys())
      : transitLonMapOrTracks && typeof transitLonMapOrTracks === "object"
        ? Object.keys(transitLonMapOrTracks)
        : [];

  for (const name of candidateNames) {
    if (visibleBodies && !visibleBodies.has(name)) continue;
    let lon = null;
    if (exactEval) {
      lon = evaluateBodyLonDegAtJdUtc(name, validJd, nodeMode);
    } else if (transitLonMapOrTracks instanceof Map) {
      lon = toFiniteNumberOrNull(transitLonMapOrTracks.get(name));
    } else if (transitLonMapOrTracks && typeof transitLonMapOrTracks[name] === "number") {
      lon = toFiniteNumberOrNull(transitLonMapOrTracks[name]);
    } else {
      lon = evaluateBodyLonDegAtJdUtc(name, validJd, nodeMode);
    }
    if (lon === null) continue;

    const pt = {
      name,
      kind: name === "North Node" || name === "South Node" ? "node" : "planet",
      isNatal: false,
      eclLonDeg: mod360(lon),
      sign: getSignName(lonToTropicalSignParts(lon)),
    };
    if (isAstrologicalTarget(pt)) {
      transitTargets.push(pt);
    }
  }

  const out = [];

  const evalPair = (a, b, pairType) => {
    if (TRIVIAL_AXIS_PAIRS.has(`${a.name}|${b.name}`)) return;
    if (!isAstrologicalTarget(a) || !isAstrologicalTarget(b)) return;
    const eclDelta = computeEclipticDeltaDeg(a.eclLonDeg, b.eclLonDeg);
    if (eclDelta === null) return;
    const found = findCompassAspectForDelta(eclDelta);
    if (!found.match) return;
    if (!includeMinor && !found.match.major) return;

    const orbRule = getCanonicalAspectOrb(found.match.name, {
      context: "compass",
      transitBody: a.name,
    });
    const maxOrb = orbRule ? orbRule.maxOrb : found.match.maxOrb;
    if (found.match.orb > maxOrb) return;

    const consensus = CONSENSUS_ASPECTS[found.match.name] || null;
    out.push({
      pairType,
      bodyA: a.name,
      bodyB: b.name,
      isNatalB: pairType === "transit_natal",
      lonA: a.eclLonDeg,
      lonB: b.eclLonDeg,
      signA: a.sign,
      signB: b.sign,
      eclDeltaDeg: eclDelta,
      aspectName: found.match.name,
      aspectAngleDeg: found.match.angle,
      symbol: found.match.symbol,
      major: found.match.major === true,
      orbDeg: found.match.orb,
      maxOrb,
      fraction: consensus?.fraction || null,
      tone: found.match.tone,
    });
  };

  if (mode === "transit_natal" || mode === "both") {
    const natalTargets = getNatalTargets(natalChart, nodeMode);
    for (const t of transitTargets) {
      for (const n of natalTargets) {
        evalPair(t, n, "transit_natal");
      }
    }
  }

  if (mode === "transit_transit" || mode === "both") {
    for (let i = 0; i < transitTargets.length; i++) {
      for (let j = i + 1; j < transitTargets.length; j++) {
        evalPair(transitTargets[i], transitTargets[j], "transit_transit");
      }
    }
  }

  return out.sort((a, b) => a.orbDeg - b.orbDeg);
}

/**
 * Octave-shift an orbital frequency (cycles/sec) into `[130.8128, 261.6256) Hz` (C3..C4).
 */
export function octaveShiftToRange(freqCyclesPerSec, lowHz = COUSTO_OCTAVE_LOW_HZ) {
  const highHz = lowHz * 2.0;
  if (!Number.isFinite(freqCyclesPerSec) || freqCyclesPerSec <= 0) return null;
  let f = freqCyclesPerSec;
  let octaves = 0;
  while (f < lowHz) {
    f *= 2.0;
    octaves += 1;
  }
  while (f >= highHz) {
    f *= 0.5;
    octaves -= 1;
  }
  return { hz: f, octaves };
}

/**
 * Cousto planetary octave frequencies derived dynamically from
 * `SYNODIC_ORBITAL_FACTS` (Moon uses exact sidereal 27.321661 d).
 */
export function computeCoustoFrequencies() {
  const result = {};
  for (const [body, fact] of Object.entries(SYNODIC_ORBITAL_FACTS)) {
    const meanDaily = toFiniteNumberOrNull(fact?.meanDailyMotionDeg);
    let periodDays = null;
    if (body === "Moon") {
      periodDays = MOON_SIDEREAL_DAYS;
    } else if (meanDaily !== null && Math.abs(meanDaily) > 0) {
      periodDays = 360.0 / Math.abs(meanDaily);
    }
    if (periodDays === null || periodDays <= 0) continue;

    const baseFreqHz = 1.0 / (periodDays * SECONDS_PER_DAY);
    const shifted = octaveShiftToRange(baseFreqHz);
    if (!shifted) continue;

    result[body] = {
      body,
      periodDays,
      baseFreqHz,
      freqHz: shifted.hz,
      octaves: shifted.octaves,
      motionFrame: fact.motionFrame,
    };
  }
  return result;
}

/**
 * Ptolemaic superparticular ratio derived from `CONSENSUS_ASPECTS[name].divisor`:
 *   d = 1 -> 1/1 (1.0)
 *   d = 2 -> 2/1 (2.0)
 *   d = 3 -> 3/2 (1.5)
 *   d = 4 -> 4/3 (1.333333...)
 *   d = 6 -> 6/5 (1.2)
 */
export function getPtolemaicAspectRatio(aspectName) {
  if (typeof aspectName !== "string") return null;
  const entry =
    CONSENSUS_ASPECTS[aspectName] ||
    Object.entries(CONSENSUS_ASPECTS).find(
      ([k]) => k.toLowerCase() === aspectName.trim().toLowerCase()
    )?.[1] ||
    null;
  const d = toFiniteNumberOrNull(entry?.divisor);
  if (d === null || d < 1) return null;
  return d === 1 ? 1.0 : d / (d - 1);
}

const OUTER_PLANET_SET = new Set([
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
]);

function round6(val) {
  const num = toFiniteNumberOrNull(val);
  if (num === null) return null;
  const r = Number(num.toFixed(6));
  return r === 0 ? 0 : r;
}

function buildAngleExport(angleObj, timeUnknown) {
  if (timeUnknown) return null;
  const lon = toFiniteNumberOrNull(angleObj?.eclLonDeg);
  if (lon === null) return null;
  const norm = mod360(lon);
  const parts = lonToTropicalSignParts(norm);
  return {
    lonDeg: round6(norm),
    signName: angleObj?.name || getSignName(parts),
    degFormatted: angleObj?.degFormatted || parts?.degFormatted || "",
    house: Number.isInteger(angleObj?.house) ? angleObj.house : null,
  };
}

/**
 * Build a deterministic, Node-safe JSON payload matching schema
 * `pathfindr_waveform_blender_v1` for Blender Geometry Nodes / Cycles import.
 * Obeys Laws 1-4: zero null-to-zero coercion, strictly null angles & [] houses
 * when `timeUnknown === true`, zero NaN/undefined coordinates.
 */
export function buildBlenderExportPayload({
  profile = null,
  natalChart = null,
  scope = "decade",
  nodeMode = "true",
  sampledTracks = null,
  returns = [],
  stations = [],
  focusJdUtc = null,
  activeAspects = [],
  aspectMode = "transit_natal",
  anchorLonDeg = null,
} = {}) {
  const timeUnknown = natalChart?.timeUnknown === true || profile?.timeUnknown === true;
  const anchor = toFiniteNumberOrNull(anchorLonDeg) ?? getAnchorLonDeg(natalChart);
  const rawTracksMap =
    sampledTracks && sampledTracks.tracks && typeof sampledTracks.tracks === "object"
      ? sampledTracks.tracks
      : sampledTracks && typeof sampledTracks === "object"
        ? sampledTracks
        : {};

  let jdStart = toFiniteNumberOrNull(sampledTracks?.jdStart);
  let jdEnd = toFiniteNumberOrNull(sampledTracks?.jdEnd);
  if (jdStart === null || jdEnd === null) {
    let minJd = Infinity;
    let maxJd = -Infinity;
    for (const tr of Object.values(rawTracksMap)) {
      const arr = tr?.jdUtc;
      if (!arr || !arr.length) continue;
      const first = toFiniteNumberOrNull(arr[0]);
      const last = toFiniteNumberOrNull(arr[arr.length - 1]);
      if (first !== null && first < minJd) minJd = first;
      if (last !== null && last > maxJd) maxJd = last;
    }
    if (jdStart === null && Number.isFinite(minJd)) jdStart = minJd;
    if (jdEnd === null && Number.isFinite(maxJd)) jdEnd = maxJd;
  }

  const validStart = jdStart !== null ? jdStart : toFiniteNumberOrNull(natalChart?.timeState?.jdUtc);
  const validEnd =
    jdEnd !== null && validStart !== null && jdEnd > validStart
      ? jdEnd
      : validStart !== null
        ? validStart + (scope === "year" ? DAYS_PER_JULIAN_YEAR : 90 * DAYS_PER_JULIAN_YEAR)
        : null;
  const span = validStart !== null && validEnd !== null && validEnd > validStart ? validEnd - validStart : null;
  const focusJd = toFiniteNumberOrNull(focusJdUtc) ?? validStart;

  const safeProfile = {
    id: typeof profile?.id === "string" ? profile.id : "custom",
    displayName:
      typeof profile?.displayName === "string"
        ? profile.displayName
        : typeof profile?.firstName === "string"
          ? profile.firstName
          : "Chart",
    dateStr: typeof profile?.dateStr === "string" ? profile.dateStr : "",
    timeStr: timeUnknown ? null : typeof profile?.timeStr === "string" ? profile.timeStr : null,
    latDeg: toFiniteNumberOrNull(profile?.latDeg),
    lonDeg: toFiniteNumberOrNull(profile?.lonDeg),
    timeUnknown,
  };

  const angles = timeUnknown
    ? { asc: null, dsc: null, mc: null, ic: null, houses: [] }
    : {
        asc: buildAngleExport(natalChart?.risingSign, false),
        dsc: buildAngleExport(natalChart?.descendantSign, false),
        mc: buildAngleExport(natalChart?.mcSign, false),
        ic: buildAngleExport(natalChart?.icSign, false),
        houses: Array.isArray(natalChart?.houses)
          ? natalChart.houses
              .map((h) => {
                const cusp = toFiniteNumberOrNull(h?.cuspLonDeg);
                if (cusp === null) return null;
                const norm = mod360(cusp);
                return {
                  house: Number.isInteger(h?.house) ? h.house : null,
                  cuspLonDeg: round6(norm),
                  signName: h?.sign || getSignName(lonToTropicalSignParts(norm)),
                };
              })
              .filter(Boolean)
          : [],
      };

  const natalPlacements = [];
  const pushNatal = (name, rawLon, houseVal, isRetrograde, explicitSign = null, explicitDeg = null) => {
    const lon = toFiniteNumberOrNull(rawLon);
    if (lon === null || !name) return;
    const norm = mod360(lon);
    const parts = lonToTropicalSignParts(norm);
    const pt = projectToCylinder(norm, 0, anchor, 0, 0);
    natalPlacements.push({
      name,
      symbol: PLANET_GLYPHS[name] || "",
      eclLonDeg: round6(norm),
      signName: explicitSign || getSignName(parts),
      degFormatted: explicitDeg || parts?.degFormatted || "",
      house: timeUnknown ? null : Number.isInteger(houseVal) ? houseVal : null,
      isRetrograde: isRetrograde === true,
      colorHex: PLANET_COLORS_DARK[name] || "#e5c578",
      xBase: 0,
      y: round6(pt.y),
      z: round6(pt.z),
    });
  };

  if (natalChart && Array.isArray(natalChart.placements)) {
    for (const p of natalChart.placements) {
      pushNatal(p?.name, p?.eclLonDeg, p?.house, p?.isRetrograde, p?.sign || null, p?.degFormatted || null);
    }
  }
  const nnSource = nodeMode === "mean" ? natalChart?.meanNorthNodeSign : natalChart?.northNodeSign;
  const nnLon = toFiniteNumberOrNull(nnSource?.eclLonDeg);
  if (nnLon !== null) {
    pushNatal("North Node", nnLon, nnSource?.house, nodeMode === "mean", nnSource?.name || null, nnSource?.degFormatted || null);
    const snLon = mod360(nnLon + 180);
    const snParts = lonToTropicalSignParts(snLon);
    const snHouse = !timeUnknown && Number.isInteger(nnSource?.house) ? ((nnSource.house + 5) % 12) + 1 : null;
    pushNatal("South Node", snLon, snHouse, nodeMode === "mean", getSignName(snParts), snParts?.degFormatted || null);
  }

  const tracks = [];
  if (validStart !== null && validEnd !== null && span !== null) {
    for (const [bodyName, tr] of Object.entries(rawTracksMap)) {
      const jdArr = tr?.jdUtc;
      const lonArr = tr?.lonDeg;
      const rxArr = tr?.isRx;
      if (!jdArr || !lonArr || jdArr.length === 0) continue;
      const count = Math.min(jdArr.length, lonArr.length);
      const points = [];
      for (let i = 0; i < count; i++) {
        const jd = toFiniteNumberOrNull(jdArr[i]);
        const lon = toFiniteNumberOrNull(lonArr[i]);
        if (jd === null || lon === null) continue;
        const normLon = mod360(lon);
        const tNorm = (jd - validStart) / span;
        const xBase = jdToBaseX(jd, validStart, validEnd, CYLINDER_LENGTH);
        const pt = projectToCylinder(normLon, xBase, anchor, 1.0, 0.0);
        const isRx = rxArr && rxArr[i] === 1 ? 1 : 0;
        points.push([
          round6(tNorm),
          round6(jd),
          round6(normLon),
          round6(xBase),
          round6(pt.y),
          round6(pt.z),
          isRx,
        ]);
      }
      if (points.length > 0) {
        tracks.push({
          name: bodyName,
          symbol: PLANET_GLYPHS[bodyName] || "",
          colorHex: PLANET_COLORS_DARK[bodyName] || "#e5c578",
          isOuter: OUTER_PLANET_SET.has(bodyName),
          points,
        });
      }
    }
  }

  const mappedReturns = (Array.isArray(returns) ? returns : [])
    .map((r) => {
      const jd = toFiniteNumberOrNull(r?.jdUtc);
      const lon = toFiniteNumberOrNull(r?.lonDeg);
      if (jd === null || lon === null || !r?.body) return null;
      const xBase = span !== null ? jdToBaseX(jd, validStart, validEnd, CYLINDER_LENGTH) : 0;
      const pt = projectToCylinder(lon, xBase, anchor, 1.0, 0.0);
      return {
        body: r.body,
        dateIso: r.dateIso || jdToIsoDate(jd),
        jdUtc: round6(jd),
        lonDeg: round6(mod360(lon)),
        natalLonDeg: round6(r.natalLonDeg),
        orbDeg: round6(r.orbDeg),
        isRetrograde: r.isRetrograde === true,
        exact: r.exact === true,
        graze: r.graze === true,
        cycleIndex: Number.isInteger(r.cycleIndex) ? r.cycleIndex : null,
        passIndex: Number.isInteger(r.passIndex) ? r.passIndex : null,
        signName: r.signName || "",
        degFormatted: r.degFormatted || "",
        ageYears: round6(r.ageYears),
        xBase: round6(xBase),
        y: round6(pt.y),
        z: round6(pt.z),
      };
    })
    .filter(Boolean);

  const mappedStations = (Array.isArray(stations) ? stations : [])
    .map((st) => {
      const jd = toFiniteNumberOrNull(st?.jdUtc);
      const lon = toFiniteNumberOrNull(st?.lonDeg);
      if (jd === null || lon === null || !st?.body) return null;
      const xBase = span !== null ? jdToBaseX(jd, validStart, validEnd, CYLINDER_LENGTH) : 0;
      const pt = projectToCylinder(lon, xBase, anchor, 1.0, 0.0);
      return {
        body: st.body,
        direction: st.direction || "",
        label: st.label || "",
        jdUtc: round6(jd),
        dateIso: st.dateIso || jdToIsoDate(jd),
        lonDeg: round6(mod360(lon)),
        signName: st.signName || "",
        degFormatted: st.degFormatted || "",
        xBase: round6(xBase),
        y: round6(pt.y),
        z: round6(pt.z),
      };
    })
    .filter(Boolean);

  const focusXBase = focusJd !== null && span !== null ? jdToBaseX(focusJd, validStart, validEnd, CYLINDER_LENGTH) : 0;
  const activeAspectsAtFocus = (Array.isArray(activeAspects) ? activeAspects : [])
    .map((a) => {
      const lonA = toFiniteNumberOrNull(a?.lonA);
      const lonB = toFiniteNumberOrNull(a?.lonB);
      const orb = toFiniteNumberOrNull(a?.orbDeg);
      if (lonA === null || lonB === null || orb === null || !a?.bodyA || !a?.bodyB) return null;
      const pA = projectToCylinder(lonA, focusXBase, anchor, 1.0, 0.0);
      const pB = projectToCylinder(lonB, focusXBase, anchor, 1.0, 0.0);
      const aspName = a.aspectName || "";
      return {
        pA: a.bodyA,
        pB: a.bodyB,
        isNatalB: a.isNatalB === true,
        aspectName: aspName,
        aspectAngleDeg: toFiniteNumberOrNull(a.aspectAngleDeg),
        symbol: a.symbol || ASPECT_TOKENS[aspName]?.glyph || "",
        orbDeg: round6(orb),
        maxOrb: round6(a.maxOrb),
        fraction: a.fraction || null,
        tone: a.tone || null,
        colorHex: ASPECT_TOKENS[aspName]?.darkHex || "#e5c578",
        isExact: orb <= 0.1,
        lonA: round6(mod360(lonA)),
        lonB: round6(mod360(lonB)),
        xA: round6(focusXBase),
        yA: round6(pA.y),
        zA: round6(pA.z),
        xB: round6(focusXBase),
        yB: round6(pB.y),
        zB: round6(pB.z),
      };
    })
    .filter(Boolean);

  return {
    schema: "pathfindr_waveform_blender_v1",
    profile: safeProfile,
    scope: scope === "year" ? "year" : "decade",
    nodeMode: nodeMode === "mean" ? "mean" : "true",
    aspectMode: typeof aspectMode === "string" ? aspectMode : "transit_natal",
    anchorLonDeg: round6(anchor),
    timeUnknown,
    jdStart: round6(validStart),
    jdEnd: round6(validEnd),
    focusJdUtc: round6(focusJd),
    focusDateIso: focusJd !== null ? jdToIsoDate(focusJd) : "",
    cylinder: {
      radius: CYLINDER_RADIUS,
      length: CYLINDER_LENGTH,
    },
    angles,
    natalPlacements,
    tracks,
    returns: mappedReturns,
    stations: mappedStations,
    activeAspectsAtFocus,
  };
}

/**
 * Expose exact re-exports used by `app.js` so everything routes through one module.
 */
export {
  computeBirthChart,
  lonToTropicalSignParts,
  ZODIAC_SIGNS,
  COMPASS_ASPECTS,
  CONSENSUS_ASPECTS,
  toFiniteNumberOrNull,
  mod360,
  computeEclipticDeltaDeg,
};
