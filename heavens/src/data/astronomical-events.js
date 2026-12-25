/**
 * Map of the Heavens — Factual Astronomical Events Catalog (Meteor Showers & Seasons)
 * ===================================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Strictly obeys Map of the Heavens Laws 1-4:
 *   - Law 1 (Real Provenance): Annual meteor shower windows, nominal ZHRs,
 *     radiant IAU constellations, and parent bodies from the International
 *     Astronomical Union (IAU) Meteor Data Center & International Meteor
 *     Organization (IMO) Working List of Visual Meteor Showers.
 *     Solstices and Equinoxes are computed analytically from true solar
 *     tropical ecliptic longitude (0°, 90°, 180°, 270°).
 *   - Law 2 (Zero Null-to-Zero Coercion): All numeric arguments validated via
 *     `toFiniteNumberOrNull` from `compass-engine.js`.
 *   - Law 3 (Astronomy vs Astrology Separation): Pure observational astronomy;
 *     zero planetary aspect badges or astrological copy.
 */

import { mod360, toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import * as ephemerisApi from "../ephemeris/ephemeris.js";
import { computeBodyEclipticLonDeg, dateToJdUtc } from "../ephemeris/ephemeris.js";
import {
  METEOR_SHOWERS as CANONICAL_METEOR_SHOWERS,
  isSolarLonInSpan,
} from "./sky-events-catalog.js";

const CANONICAL_BY_ID = new Map(
  CANONICAL_METEOR_SHOWERS.map((s) => [s.id.replace(/_/g, "-"), s])
);

function syncFromCanonical(entry) {
  const c = CANONICAL_BY_ID.get(entry.id);
  if (!c) return Object.freeze(entry);
  const zhr = c.zhr;
  const boundaryNote =
    c.actualPolygonIau && c.actualPolygonIau !== c.radiantConstellationIau
      ? ` Peak J2000 radiant lies just across the IAU boundary in ${c.actualPolygonIau}.`
      : "";
  return Object.freeze({
    ...entry,
    canonicalId: c.id,
    zhr,
    zhrMin: entry.id === "geminids" ? 120 : entry.zhrMin,
    zhrMax: Math.max(entry.zhrMax, zhr),
    zhrLabel: entry.id === "geminids" ? "~120\u2013150/hr" : entry.zhrLabel,
    radiantName: c.radiantConstellationName,
    iauCode: c.radiantConstellationIau,
    actualPolygonIau: c.actualPolygonIau || c.radiantConstellationIau,
    parentBody: c.parentBody,
    peakSolarLonDeg: c.peakSolarLonDeg,
    activeStartSolarLonDeg: c.activeStartSolarLonDeg,
    activeEndSolarLonDeg: c.activeEndSolarLonDeg,
    note: `${entry.note}${boundaryNote}`,
  });
}

const DAY_MS = 86400000;
const MONTHS_SHORT = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

/**
 * Verified IAU / IMO catalog of the 10 major annual meteor showers.
 */
export const MAJOR_METEOR_SHOWERS = Object.freeze([
  Object.freeze({
    id: "quadrantids",
    name: "Quadrantids",
    peakMonth: 1,
    peakDay: 3,
    peakEndMonth: 1,
    peakEndDay: 4,
    peakLabel: "Jan 3\u20134",
    activeStartMonth: 12,
    activeStartDay: 28,
    activeEndMonth: 1,
    activeEndDay: 12,
    activeLabel: "Dec 28\u2013Jan 12",
    zhr: 120,
    zhrMin: 80,
    zhrMax: 120,
    zhrLabel: "~80\u2013120/hr",
    radiantName: "Bo\u00f6tes",
    iauCode: "Boo",
    parentBody: "2003 EH1",
    source: "IAU / IMO",
    note: "Sharp Northern-Hemisphere maximum originating near the northern edge of Bo\u00f6tes.",
  }),
  Object.freeze({
    id: "lyrids",
    name: "Lyrids",
    peakMonth: 4,
    peakDay: 22,
    peakEndMonth: 4,
    peakEndDay: 23,
    peakLabel: "Apr 22\u201323",
    activeStartMonth: 4,
    activeStartDay: 14,
    activeEndMonth: 4,
    activeEndDay: 30,
    activeLabel: "Apr 14\u201330",
    zhr: 18,
    zhrMin: 15,
    zhrMax: 20,
    zhrLabel: "~18/hr",
    radiantName: "Lyra",
    iauCode: "Lyr",
    parentBody: "C/1861 G1 Thatcher",
    source: "IAU / IMO",
    note: "One of the oldest recorded annual showers, radiating near Vega in Lyra.",
  }),
  Object.freeze({
    id: "eta-aquariids",
    name: "Eta Aquariids",
    peakMonth: 5,
    peakDay: 5,
    peakEndMonth: 5,
    peakEndDay: 6,
    peakLabel: "May 5\u20136",
    activeStartMonth: 4,
    activeStartDay: 19,
    activeEndMonth: 5,
    activeEndDay: 28,
    activeLabel: "Apr 19\u2013May 28",
    zhr: 50,
    zhrMin: 40,
    zhrMax: 50,
    zhrLabel: "~50/hr",
    radiantName: "Aquarius",
    iauCode: "Aqr",
    parentBody: "1P/Halley",
    source: "IAU / IMO",
    note: "Swift pre-dawn meteors shed by Comet 1P/Halley, favored from tropical and southern latitudes.",
  }),
  Object.freeze({
    id: "southern-delta-aquariids",
    name: "Southern Delta Aquariids",
    peakMonth: 7,
    peakDay: 30,
    peakEndMonth: 7,
    peakEndDay: 31,
    peakLabel: "Jul 30\u201331",
    activeStartMonth: 7,
    activeStartDay: 12,
    activeEndMonth: 8,
    activeEndDay: 23,
    activeLabel: "Jul 12\u2013Aug 23",
    zhr: 25,
    zhrMin: 20,
    zhrMax: 25,
    zhrLabel: "~25/hr",
    radiantName: "Aquarius",
    iauCode: "Aqr",
    parentBody: "96P/Machholz",
    source: "IAU / IMO",
    note: "Broad mid-summer stream radiating from Aquarius, often overlapping early Perseids.",
  }),
  Object.freeze({
    id: "perseids",
    name: "Perseids",
    peakMonth: 8,
    peakDay: 12,
    peakEndMonth: 8,
    peakEndDay: 13,
    peakLabel: "Aug 12\u201313",
    activeStartMonth: 7,
    activeStartDay: 17,
    activeEndMonth: 8,
    activeEndDay: 24,
    activeLabel: "Jul 17\u2013Aug 24",
    zhr: 100,
    zhrMin: 80,
    zhrMax: 100,
    zhrLabel: "~100/hr",
    radiantName: "Perseus",
    iauCode: "Per",
    parentBody: "109P/Swift-Tuttle",
    source: "IAU / IMO",
    note: "Fast, bright meteors with persistent trains radiating from northern Perseus.",
  }),
  Object.freeze({
    id: "draconids",
    name: "Draconids",
    peakMonth: 10,
    peakDay: 8,
    peakEndMonth: 10,
    peakEndDay: 9,
    peakLabel: "Oct 8\u20139",
    activeStartMonth: 10,
    activeStartDay: 6,
    activeEndMonth: 10,
    activeEndDay: 10,
    activeLabel: "Oct 6\u201310",
    zhr: 10,
    zhrMin: 5,
    zhrMax: 10,
    zhrLabel: "~10/hr",
    radiantName: "Draco",
    iauCode: "Dra",
    parentBody: "21P/Giacobini-Zinner",
    source: "IAU / IMO",
    note: "Slow evening meteors best observed shortly after nightfall as Draco stands high.",
  }),
  Object.freeze({
    id: "orionids",
    name: "Orionids",
    peakMonth: 10,
    peakDay: 21,
    peakEndMonth: 10,
    peakEndDay: 22,
    peakLabel: "Oct 21\u201322",
    activeStartMonth: 10,
    activeStartDay: 2,
    activeEndMonth: 11,
    activeEndDay: 7,
    activeLabel: "Oct 2\u2013Nov 7",
    zhr: 20,
    zhrMin: 15,
    zhrMax: 20,
    zhrLabel: "~20/hr",
    radiantName: "Orion",
    iauCode: "Ori",
    parentBody: "1P/Halley",
    source: "IAU / IMO",
    note: "Earth\u2019s second annual crossing of Comet 1P/Halley\u2019s debris trail, radiating near Betelgeuse.",
  }),
  Object.freeze({
    id: "leonids",
    name: "Leonids",
    peakMonth: 11,
    peakDay: 17,
    peakEndMonth: 11,
    peakEndDay: 18,
    peakLabel: "Nov 17\u201318",
    activeStartMonth: 11,
    activeStartDay: 6,
    activeEndMonth: 11,
    activeEndDay: 30,
    activeLabel: "Nov 6\u201330",
    zhr: 15,
    zhrMin: 10,
    zhrMax: 15,
    zhrLabel: "~15/hr",
    radiantName: "Leo",
    iauCode: "Leo",
    parentBody: "55P/Tempel-Tuttle",
    source: "IAU / IMO",
    note: "Ultra-fast meteors (71 km/s) radiating from the Sickle of Leo after midnight.",
  }),
  Object.freeze({
    id: "geminids",
    name: "Geminids",
    peakMonth: 12,
    peakDay: 13,
    peakEndMonth: 12,
    peakEndDay: 14,
    peakLabel: "Dec 13\u201314",
    activeStartMonth: 12,
    activeStartDay: 4,
    activeEndMonth: 12,
    activeEndDay: 20,
    activeLabel: "Dec 4\u201320",
    zhr: 120,
    zhrMin: 100,
    zhrMax: 120,
    zhrLabel: "~120/hr",
    radiantName: "Gemini",
    iauCode: "Gem",
    parentBody: "3200 Phaethon",
    source: "IAU / IMO",
    note: "Richest dependable annual shower, radiating near Castor in Gemini from rock-comet 3200 Phaethon.",
  }),
  Object.freeze({
    id: "ursids",
    name: "Ursids",
    peakMonth: 12,
    peakDay: 22,
    peakEndMonth: 12,
    peakEndDay: 23,
    peakLabel: "Dec 22\u201323",
    activeStartMonth: 12,
    activeStartDay: 17,
    activeEndMonth: 12,
    activeEndDay: 26,
    activeLabel: "Dec 17\u201326",
    zhr: 10,
    zhrMin: 10,
    zhrMax: 10,
    zhrLabel: "~10/hr",
    radiantName: "Ursa Minor",
    iauCode: "UMi",
    parentBody: "8P/Tuttle",
    source: "IAU / IMO",
    note: "Solstice-week circumpolar stream radiating near Kochab in Ursa Minor.",
  }),
].map(syncFromCanonical));

/**
 * Exact astronomical seasonal markers anchored to tropical solar ecliptic longitude.
 */
export const SOLSTICES_EQUINOXES = Object.freeze([
  Object.freeze({
    id: "vernal-equinox",
    name: "March Equinox",
    alternateName: "Vernal Equinox",
    kind: "equinox",
    targetSunLonDeg: 0,
    tropicalSign: "Aries",
    summary: "Sun crosses 0\u00b0 ecliptic longitude (0\u00b0 Aries) \u00b7 Nearly equal day and night worldwide (refraction & solar disk radius add a few minutes of daylight)",
  }),
  Object.freeze({
    id: "june-solstice",
    name: "June Solstice",
    alternateName: "Northern Summer Solstice",
    kind: "solstice",
    targetSunLonDeg: 90,
    tropicalSign: "Cancer",
    summary: "Sun reaches 90\u00b0 ecliptic longitude (0\u00b0 Cancer) \u00b7 Northernmost solar declination (+23.4\u00b0)",
  }),
  Object.freeze({
    id: "autumnal-equinox",
    name: "September Equinox",
    alternateName: "Autumnal Equinox",
    kind: "equinox",
    targetSunLonDeg: 180,
    tropicalSign: "Libra",
    summary: "Sun crosses 180\u00b0 ecliptic longitude (0\u00b0 Libra) \u00b7 Sun descends across the celestial equator",
  }),
  Object.freeze({
    id: "december-solstice",
    name: "December Solstice",
    alternateName: "Northern Winter Solstice",
    kind: "solstice",
    targetSunLonDeg: 270,
    tropicalSign: "Capricorn",
    summary: "Sun reaches 270\u00b0 ecliptic longitude (0\u00b0 Capricorn) \u00b7 Southernmost solar declination (\u221223.4\u00b0)",
  }),
]);

function normalizeUtcDate(input) {
  if (input instanceof Date) {
    return Number.isFinite(input.getTime()) ? input : null;
  }
  if (typeof input === "string" && input.trim() !== "") {
    const parsed = new Date(input);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }
  const num = toFiniteNumberOrNull(input);
  if (num !== null) {
    // Support both JS ms timestamps (> 1e10) and Julian Date UTC (~2.4e6)
    const ms = Math.abs(num) > 1e10 ? num : Math.round((num - 2440587.5) * DAY_MS);
    const d = new Date(ms);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  return null;
}

function formatUtcMonthDay(dateObj) {
  return `${MONTHS_SHORT[dateObj.getUTCMonth()]} ${dateObj.getUTCDate()}`;
}

function signedSolarDeltaDeg(fromLon, targetLon) {
  const a = mod360(fromLon);
  const b = mod360(targetLon);
  if (a === null || b === null) return null;
  let d = b - a;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function bisectSolarTargetJdUtc(approxJdUtc, targetSunLonDeg) {
  const evalSignedErr = (jdUtc) => {
    const deltaTSec = typeof ephemerisApi?.computeDeltaTSec === "function"
      ? (toFiniteNumberOrNull(ephemerisApi.computeDeltaTSec(jdUtc)) ?? 69.2)
      : 69.2;
    const sunLon = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jdUtc + deltaTSec / 86400.0));
    if (sunLon === null) return null;
    // Signed error (sunLon - target): negative before crossing, positive after crossing
    let err = sunLon - targetSunLonDeg;
    err = (((err + 180.0) % 360.0) + 360.0) % 360.0 - 180.0;
    return err;
  };
  let lo = approxJdUtc - 1.5;
  let hi = approxJdUtc + 1.5;
  let fLo = evalSignedErr(lo);
  let fHi = evalSignedErr(hi);
  if (fLo === null || fHi === null) return null;
  if (!((fLo <= 0 && fHi >= 0) || (fLo >= 0 && fHi <= 0))) return null;
  for (let i = 0; i < 20; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = evalSignedErr(mid);
    if (fMid === null) break;
    if (Math.abs(fMid) < 1e-6) return mid;
    if ((fLo <= 0 && fMid <= 0) || (fLo >= 0 && fMid >= 0)) {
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
 * Resolve active & upcoming IAU/IMO meteor showers and ephemeris-driven seasonal markers
 * (equinoxes & solstices) for any UTC date.
 *
 * @param {Date|string|number} dateUtc
 * @param {object} [opts]
 * @param {number|null} [opts.sunLonDeg=null] Live solar tropical ecliptic longitude (0..360)
 * @param {number} [opts.windowDays=14] Lookahead window in days for upcoming meteor showers
 * @returns {Array<object>} Chronologically prioritized factual astronomical events
 */
export function getActiveAndUpcomingAstronomicalEvents(
  dateUtc,
  { sunLonDeg = null, windowDays = 14 } = {}
) {
  const obsDate = normalizeUtcDate(dateUtc);
  if (!obsDate) return [];

  const validWindow = toFiniteNumberOrNull(windowDays);
  const effWindowDays = validWindow !== null ? Math.max(0, Math.min(90, validWindow)) : 14;

  const year = obsDate.getUTCFullYear();
  const obsDayMs = Date.UTC(year, obsDate.getUTCMonth(), obsDate.getUTCDate());
  const events = [];

  // Compute true solar ecliptic longitude once so BOTH meteor showers and seasonal markers
  // evaluate against orbital solar longitude (preventing centuries of Gregorian calendar drift).
  let effSunLon = toFiniteNumberOrNull(sunLonDeg);
  if (effSunLon === null) {
    try {
      const jdUtc = dateToJdUtc(obsDate);
      const deltaTSec = typeof ephemerisApi?.computeDeltaTSec === "function"
        ? (toFiniteNumberOrNull(ephemerisApi.computeDeltaTSec(jdUtc)) ?? 69.2)
        : 69.2;
      const jdTt = jdUtc + deltaTSec / 86400.0;
      effSunLon = toFiniteNumberOrNull(computeBodyEclipticLonDeg("Sun", jdTt));
    } catch {
      effSunLon = null;
    }
  }
  const normSunLon = effSunLon !== null ? mod360(effSunLon) : null;
  // Sun moves ~0.9856°/day on average (~1.019°/day near Dec perihelion, ~0.953°/day near Jul aphelion)
  const approxSolarRateDegPerDay = normSunLon !== null
    ? 0.985647 + 0.033 * Math.cos(((normSunLon - 283) * Math.PI) / 180)
    : 0.985647;

  // 1. Evaluate all 10 major annual meteor showers via solar longitude spans (matching sky-events-catalog.js)
  for (const shower of MAJOR_METEOR_SHOWERS) {
    const peakSolLon = toFiniteNumberOrNull(shower.peakSolarLonDeg);
    const startSolLon = toFiniteNumberOrNull(shower.activeStartSolarLonDeg);
    const endSolLon = toFiniteNumberOrNull(shower.activeEndSolarLonDeg);

    if (normSunLon !== null && peakSolLon !== null && startSolLon !== null && endSolLon !== null) {
      const deltaToPeakDeg = signedSolarDeltaDeg(normSunLon, peakSolLon);
      if (deltaToPeakDeg === null) continue;
      const approxDaysUntil = deltaToPeakDeg / approxSolarRateDegPerDay;
      const isPeak = Math.abs(deltaToPeakDeg) <= 1.0;
      const isActive = isSolarLonInSpan(normSunLon, startSolLon, endSolLon);
      const daysUntilPeak = isPeak ? 0 : Math.round(approxDaysUntil);

      let status = null;
      if (isPeak) {
        status = "peak";
      } else if (isActive) {
        status = "active";
      } else if (approxDaysUntil > 0 && approxDaysUntil <= effWindowDays + 0.5) {
        status = "upcoming";
      }

      if (!status) continue;

      let statusLabel;
      if (status === "peak") {
        statusLabel = "Peak Tonight";
      } else if (status === "active") {
        if (daysUntilPeak > 0) {
          statusLabel = `Active \u00b7 Peak in ${daysUntilPeak}d`;
        } else {
          statusLabel = "Active";
        }
      } else {
        const upDays = Math.max(1, daysUntilPeak);
        statusLabel = upDays === 1 ? "Peak tomorrow" : `Peak in ${upDays}d`;
      }

      events.push({
        id: shower.id,
        category: "meteor_shower",
        name: shower.name,
        status,
        statusLabel,
        peakLabel: shower.peakLabel,
        activeLabel: shower.activeLabel,
        daysUntilPeak: status === "upcoming" ? Math.max(1, daysUntilPeak) : daysUntilPeak,
        zhr: shower.zhr,
        zhrLabel: shower.zhrLabel,
        radiantName: shower.radiantName,
        iauCode: shower.iauCode,
        parentBody: shower.parentBody,
        source: shower.source,
        summary: shower.note,
      });
      continue;
    }

    // Fallback when solar longitude is unavailable
    let bestMatch = null;
    for (const startYear of [year - 1, year, year + 1]) {
      const wrapsYear = shower.activeStartMonth > shower.activeEndMonth;
      const endYear = wrapsYear ? startYear + 1 : startYear;
      const peakStartYear = wrapsYear && shower.peakMonth < shower.activeStartMonth ? startYear + 1 : startYear;
      const peakEndYear = wrapsYear && shower.peakEndMonth < shower.activeStartMonth ? startYear + 1 : startYear;

      const activeStartMs = Date.UTC(startYear, shower.activeStartMonth - 1, shower.activeStartDay);
      const activeEndMs = Date.UTC(endYear, shower.activeEndMonth - 1, shower.activeEndDay);
      const peakStartMs = Date.UTC(peakStartYear, shower.peakMonth - 1, shower.peakDay);
      const peakEndMs = Date.UTC(peakEndYear, shower.peakEndMonth - 1, shower.peakEndDay);

      const isPeak = obsDayMs >= peakStartMs && obsDayMs <= peakEndMs;
      const isActive = obsDayMs >= activeStartMs && obsDayMs <= activeEndMs;
      const daysUntilPeak = Math.round((peakStartMs - obsDayMs) / DAY_MS);

      let status = null;
      if (isPeak) {
        status = "peak";
      } else if (isActive) {
        status = "active";
      } else if (daysUntilPeak > 0 && daysUntilPeak <= effWindowDays) {
        status = "upcoming";
      }

      if (!status) continue;

      let statusLabel;
      if (status === "peak") {
        statusLabel = "Peak Tonight";
      } else if (status === "active") {
        if (daysUntilPeak > 0) {
          statusLabel = `Active \u00b7 Peak in ${daysUntilPeak}d`;
        } else {
          statusLabel = "Active";
        }
      } else {
        statusLabel = daysUntilPeak === 1 ? "Peak tomorrow" : `Peak in ${daysUntilPeak}d`;
      }

      const candidate = {
        id: shower.id,
        category: "meteor_shower",
        name: shower.name,
        status,
        statusLabel,
        peakLabel: shower.peakLabel,
        activeLabel: shower.activeLabel,
        daysUntilPeak,
        zhr: shower.zhr,
        zhrLabel: shower.zhrLabel,
        radiantName: shower.radiantName,
        iauCode: shower.iauCode,
        parentBody: shower.parentBody,
        source: shower.source,
        summary: shower.note,
      };

      if (
        !bestMatch
        || (candidate.status === "peak" && bestMatch.status !== "peak")
        || (candidate.status === "active" && bestMatch.status === "upcoming")
        || Math.abs(candidate.daysUntilPeak) < Math.abs(bestMatch.daysUntilPeak)
      ) {
        bestMatch = candidate;
      }
    }

    if (bestMatch) {
      events.push(bestMatch);
    }
  }

  // 2. Evaluate Solstices & Equinoxes via exact ephemeris solar longitude bisection
  if (normSunLon !== null) {
    const seasonalWindowDays = 7;
    const obsJdUtc = dateToJdUtc(obsDate);

    for (const marker of SOLSTICES_EQUINOXES) {
      const deltaDeg = signedSolarDeltaDeg(normSunLon, marker.targetSunLonDeg);
      if (deltaDeg === null) continue;
      const approxDaysUntil = deltaDeg / approxSolarRateDegPerDay;
      if (approxDaysUntil > seasonalWindowDays + 2.0 || approxDaysUntil < -3.0) continue;

      const bisectedJdUtc = bisectSolarTargetJdUtc(obsJdUtc + approxDaysUntil, marker.targetSunLonDeg);
      const exactMs = bisectedJdUtc !== null
        ? Math.round(((bisectedJdUtc - 2440587.5) * DAY_MS) / 1000.0) * 1000
        : obsDate.getTime() + approxDaysUntil * DAY_MS;
      const exactEstDate = new Date(exactMs);
      const exactDaysUntil = (exactMs - obsDate.getTime()) / DAY_MS;
      const exactDayMs = Date.UTC(
        exactEstDate.getUTCFullYear(),
        exactEstDate.getUTCMonth(),
        exactEstDate.getUTCDate()
      );
      const isSameUtcDay = exactDayMs === obsDayMs;
      const isExactToday =
        Math.abs(exactDaysUntil) <= 0.35 ||
        (isSameUtcDay && Math.abs(exactDaysUntil) <= 1.05);

      let status = null;
      if (isExactToday) {
        status = "peak";
      } else if (exactDaysUntil > 0 && exactDaysUntil <= seasonalWindowDays + 0.4) {
        status = "upcoming";
      } else if (exactDaysUntil < 0 && exactDaysUntil >= -1.25) {
        status = "active";
      }

      if (!status) continue;

      const daysUntilPeak = status === "peak"
        ? 0
        : (status === "upcoming"
            ? Math.max(1, Math.round((exactDayMs - obsDayMs) / DAY_MS))
            : Math.min(-1, Math.round((exactDayMs - obsDayMs) / DAY_MS)));
      const dateLabel = formatUtcMonthDay(exactEstDate);

      let statusLabel;
      if (status === "peak") {
        statusLabel = "Exact Today";
      } else if (status === "upcoming") {
        statusLabel = daysUntilPeak === 1 ? `${dateLabel} \u00b7 Tomorrow` : `${dateLabel} \u00b7 in ${daysUntilPeak}d`;
      } else {
        statusLabel = `${dateLabel} \u00b7 Just Passed`;
      }

      events.push({
        id: marker.id,
        category: "seasonal_marker",
        kind: marker.kind,
        name: marker.name,
        alternateName: marker.alternateName,
        status,
        statusLabel,
        dateLabel,
        peakLabel: dateLabel,
        daysUntilPeak,
        targetSunLonDeg: marker.targetSunLonDeg,
        sunLonDeg: normSunLon,
        deltaDeg,
        tropicalSign: marker.tropicalSign,
        iauCode: null,
        radiantName: null,
        source: "Ephemeris",
        summary: marker.summary,
      });
    }
  }

  // Sort: peak first, then active (seasonal/imminent peak first), then upcoming by soonest daysUntilPeak
  const statusRank = { peak: 0, active: 1, upcoming: 2 };
  events.sort((a, b) => {
    const rA = statusRank[a.status] ?? 9;
    const rB = statusRank[b.status] ?? 9;
    if (rA !== rB) return rA - rB;
    const dA = toFiniteNumberOrNull(a.daysUntilPeak) ?? 999;
    const dB = toFiniteNumberOrNull(b.daysUntilPeak) ?? 999;
    if (rA === 1) {
      // Among active showers, prioritize imminent pre-peak over post-peak, then higher ZHR
      const preA = dA >= 0 ? 0 : 1;
      const preB = dB >= 0 ? 0 : 1;
      if (preA !== preB) return preA - preB;
    }
    if (dA !== dB) return Math.abs(dA) - Math.abs(dB);
    return (toFiniteNumberOrNull(b.zhr) ?? 0) - (toFiniteNumberOrNull(a.zhr) ?? 0);
  });

  return events;
}
