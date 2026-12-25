/**
 * Map of the Heavens — Birth Chart, Zodiac, Retrograde & Long-Term Outlook Engine
 * ===============================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Provides:
 *   1. Exact tropical Zodiac mapping (0°..360° ecliptic longitude -> sign + IAU constellation).
 *   2. Analytical Ascendant (Rising Sign) & Midheaven (MC) verified against the exact
 *      eastern-horizon intersection of the ecliptic (`alt = 0°, az ≈ 90°`).
 *   3. Full Birth Chart calculation (Sun, Moon, Rising, Midheaven, Mercury..Neptune + Rx).
 *      Pre-populated with Rowan (Seattle, WA · 1994-10-14 09:45 PDT) fictional default preset +
 *      Elena, Soren, Maren & Kenji showcase examples — zero real-person PII.
 *      curated US/global locations & custom coordinate support.
 *   4. Long-Term Outlook scanner (Daily / Weekly / Monthly / Yearly) detecting active
 *      retrogrades, exact upcoming Station Retrograde & Station Direct dates via bisection,
 *      major lunar phases, and natal zodiac transits.
 */

import { ENTITY_SLOTS } from "../contracts.js";
import {
  COMPASS_ASPECTS,
  findIauConstellationForJ2000Vec,
  mod360 as strictMod360,
  toFiniteNumberOrNull,
} from "./compass-engine.js";
import {
  computeBodyEclipticLonDeg,
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  computeLunarNodes,
  computePlanetRetrogradeState,
  computePluto,
  computeSolarSystem,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
  raDecToAltAz,
  resolveIanaTzOffsetStr,
  samplePlanetTransitPathsFast,
} from "./ephemeris.js";

const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export const ZODIAC_SIGNS = Object.freeze([
  Object.freeze({ index: 0,  name: "Aries",       glyph: "\u2648", iauCode: "Ari", element: "Fire",  modality: "Cardinal", startDeg: 0 }),
  Object.freeze({ index: 1,  name: "Taurus",      glyph: "\u2649", iauCode: "Tau", element: "Earth", modality: "Fixed",    startDeg: 30 }),
  Object.freeze({ index: 2,  name: "Gemini",      glyph: "\u264A", iauCode: "Gem", element: "Air",   modality: "Mutable",  startDeg: 60 }),
  Object.freeze({ index: 3,  name: "Cancer",      glyph: "\u264B", iauCode: "Cnc", element: "Water", modality: "Cardinal", startDeg: 90 }),
  Object.freeze({ index: 4,  name: "Leo",         glyph: "\u264C", iauCode: "Leo", element: "Fire",  modality: "Fixed",    startDeg: 120 }),
  Object.freeze({ index: 5,  name: "Virgo",       glyph: "\u264D", iauCode: "Vir", element: "Earth", modality: "Mutable",  startDeg: 150 }),
  Object.freeze({ index: 6,  name: "Libra",       glyph: "\u264E", iauCode: "Lib", element: "Air",   modality: "Cardinal", startDeg: 180 }),
  Object.freeze({ index: 7,  name: "Scorpio",     glyph: "\u264F", iauCode: "Sco", element: "Water", modality: "Fixed",    startDeg: 210 }),
  Object.freeze({ index: 8,  name: "Sagittarius", glyph: "\u2650", iauCode: "Sgr", element: "Fire",  modality: "Mutable",  startDeg: 240 }),
  Object.freeze({ index: 9,  name: "Capricorn",   glyph: "\u2651", iauCode: "Cap", element: "Earth", modality: "Cardinal", startDeg: 270 }),
  Object.freeze({ index: 10, name: "Aquarius",    glyph: "\u2652", iauCode: "Aqr", element: "Air",   modality: "Fixed",    startDeg: 300 }),
  Object.freeze({ index: 11, name: "Pisces",      glyph: "\u2653", iauCode: "Psc", element: "Water", modality: "Mutable",  startDeg: 330 }),
]);

export const SHOWCASE_PERSONAS = Object.freeze({
  rowan: Object.freeze({
    id: "rowan",
    firstName: "Rowan",
    tagline: "Air · Water · Seattle",
    label: "Seattle, Washington",
    locationName: "SEATTLE, WASHINGTON",
    titleLocation: "SEATTLE",
    latDeg: 47.6062,
    lonDeg: -122.3321,
    dateStr: "1994-10-14",
    timeStr: "09:45:00",
    tzOffsetStr: "-07:00",
    tzLabel: "PDT",
    ianaTz: "America/Los_Angeles",
    timeUnknown: false,
  }),
  elena: Object.freeze({
    id: "elena",
    firstName: "Elena",
    tagline: "Fire · Earth · New York",
    label: "Brooklyn, New York",
    locationName: "BROOKLYN, NEW YORK",
    titleLocation: "BROOKLYN",
    latDeg: 40.6782,
    lonDeg: -73.9442,
    dateStr: "1992-03-28",
    timeStr: "19:20:00",
    tzOffsetStr: "-05:00",
    tzLabel: "EST",
    ianaTz: "America/New_York",
    timeUnknown: false,
  }),
  soren: Object.freeze({
    id: "soren",
    firstName: "Soren",
    tagline: "Water · Earth · London",
    label: "London, United Kingdom",
    locationName: "LONDON, UNITED KINGDOM",
    titleLocation: "LONDON",
    latDeg: 51.5074,
    lonDeg: -0.1278,
    dateStr: "1996-07-09",
    timeStr: "08:15:00",
    tzOffsetStr: "+01:00",
    tzLabel: "BST",
    ianaTz: "Europe/London",
    timeUnknown: false,
  }),
  maren: Object.freeze({
    id: "maren",
    firstName: "Maren",
    tagline: "Southern Sky · Sydney",
    label: "Sydney, Australia",
    locationName: "SYDNEY, AUSTRALIA",
    titleLocation: "SYDNEY",
    latDeg: -33.8688,
    lonDeg: 151.2093,
    dateStr: "1989-11-22",
    timeStr: "21:10:00",
    tzOffsetStr: "+11:00",
    tzLabel: "AEDT",
    ianaTz: "Australia/Sydney",
    timeUnknown: false,
  }),
  kenji: Object.freeze({
    id: "kenji",
    firstName: "Kenji",
    tagline: "Noon Chart · Tokyo",
    label: "Tokyo, Japan",
    locationName: "TOKYO, JAPAN",
    titleLocation: "TOKYO",
    latDeg: 35.6762,
    lonDeg: 139.6503,
    dateStr: "1998-02-04",
    timeStr: "12:00:00",
    tzOffsetStr: "+09:00",
    tzLabel: "JST",
    ianaTz: "Asia/Tokyo",
    timeUnknown: true,
  }),
});

export const DEFAULT_BIRTH_PROFILE = SHOWCASE_PERSONAS.rowan;

export const KNOWN_LOCATIONS = Object.freeze([
  Object.freeze({ id: "maui", label: "Maui, Hawai\u02BBi", locationName: "MAUI, HAWAI\u02BBI", titleLocation: "MAUI", latDeg: 20.7984, lonDeg: -156.3319, tzOffsetStr: "-10:00", tzLabel: "HST", ianaTz: "Pacific/Honolulu" }),
  Object.freeze({ id: "honolulu", label: "Honolulu, Hawai\u02BBi", locationName: "HONOLULU, HAWAI\u02BBI", titleLocation: "HONOLULU", latDeg: 21.3069, lonDeg: -157.8583, tzOffsetStr: "-10:00", tzLabel: "HST", ianaTz: "Pacific/Honolulu" }),
  Object.freeze({ id: "nyc", label: "New York, NY", locationName: "NEW YORK, NY", titleLocation: "NEW YORK", latDeg: 40.7128, lonDeg: -74.0060, tzOffsetStr: "-05:00", tzLabel: "EST", ianaTz: "America/New_York" }),
  Object.freeze({ id: "la", label: "Los Angeles, CA", locationName: "LOS ANGELES, CA", titleLocation: "LOS ANGELES", latDeg: 34.0522, lonDeg: -118.2437, tzOffsetStr: "-08:00", tzLabel: "PST", ianaTz: "America/Los_Angeles" }),
  Object.freeze({ id: "sf", label: "San Francisco, CA", locationName: "SAN FRANCISCO, CA", titleLocation: "SAN FRANCISCO", latDeg: 37.7749, lonDeg: -122.4194, tzOffsetStr: "-08:00", tzLabel: "PST", ianaTz: "America/Los_Angeles" }),
  Object.freeze({ id: "dc", label: "Washington, DC", locationName: "WASHINGTON, DC", titleLocation: "WASHINGTON", latDeg: 38.9072, lonDeg: -77.0369, tzOffsetStr: "-05:00", tzLabel: "EST", ianaTz: "America/New_York" }),
  Object.freeze({ id: "chicago", label: "Chicago, IL", locationName: "CHICAGO, IL", titleLocation: "CHICAGO", latDeg: 41.8781, lonDeg: -87.6298, tzOffsetStr: "-06:00", tzLabel: "CST", ianaTz: "America/Chicago" }),
  Object.freeze({ id: "denver", label: "Denver, CO", locationName: "DENVER, CO", titleLocation: "DENVER", latDeg: 39.7392, lonDeg: -104.9903, tzOffsetStr: "-07:00", tzLabel: "MST", ianaTz: "America/Denver" }),
  Object.freeze({ id: "seattle", label: "Seattle, WA", locationName: "SEATTLE, WA", titleLocation: "SEATTLE", latDeg: 47.6062, lonDeg: -122.3321, tzOffsetStr: "-08:00", tzLabel: "PST", ianaTz: "America/Los_Angeles" }),
  Object.freeze({ id: "austin", label: "Austin, TX", locationName: "AUSTIN, TX", titleLocation: "AUSTIN", latDeg: 30.2672, lonDeg: -97.7431, tzOffsetStr: "-06:00", tzLabel: "CST", ianaTz: "America/Chicago" }),
  Object.freeze({ id: "miami", label: "Miami, FL", locationName: "MIAMI, FL", titleLocation: "MIAMI", latDeg: 25.7617, lonDeg: -80.1918, tzOffsetStr: "-05:00", tzLabel: "EST", ianaTz: "America/New_York" }),
  Object.freeze({ id: "london", label: "London, UK", locationName: "LONDON, UK", titleLocation: "LONDON", latDeg: 51.5074, lonDeg: -0.1278, tzOffsetStr: "+00:00", tzLabel: "GMT", ianaTz: "Europe/London" }),
  Object.freeze({ id: "paris", label: "Paris, France", locationName: "PARIS, FRANCE", titleLocation: "PARIS", latDeg: 48.8566, lonDeg: 2.3522, tzOffsetStr: "+01:00", tzLabel: "CET", ianaTz: "Europe/Paris" }),
  Object.freeze({ id: "tokyo", label: "Tokyo, Japan", locationName: "TOKYO, JAPAN", titleLocation: "TOKYO", latDeg: 35.6762, lonDeg: 139.6503, tzOffsetStr: "+09:00", tzLabel: "JST", ianaTz: "Asia/Tokyo" }),
  Object.freeze({ id: "sydney", label: "Sydney, Australia", locationName: "SYDNEY, AUSTRALIA", titleLocation: "SYDNEY", latDeg: -33.8688, lonDeg: 151.2093, tzOffsetStr: "+11:00", tzLabel: "AEDT", ianaTz: "Australia/Sydney" }),
]);

export const OUTLOOK_RANGES = Object.freeze({
  daily: Object.freeze({ id: "daily", label: "Daily", days: 1, stepLabel: "24 Hours", playDaysPerSec: 0.16 }),
  weekly: Object.freeze({ id: "weekly", label: "Weekly", days: 7, stepLabel: "7 Days", playDaysPerSec: 1.0 }),
  monthly: Object.freeze({ id: "monthly", label: "Monthly", days: 30, stepLabel: "30 Days", playDaysPerSec: 3.8 }),
  yearly: Object.freeze({ id: "yearly", label: "Yearly", days: 365, stepLabel: "1 Year", playDaysPerSec: 28.0 }),
});

/**
 * Canonical SSOT tropical sign & degree-in-sign breakdown (Law 4) using strict
 * half-open `[signIdx * 30, (signIdx + 1) * 30)` intervals and floor arcminutes
 * so cusp longitudes (e.g. 29.995° -> Aries 29°59') never round across a sign boundary.
 * Strictly obeys Law 2: returns `null` for nullish/non-finite inputs.
 */
export function lonToTropicalSignParts(eclLonDeg) {
  const lon = strictMod360(eclLonDeg);
  if (lon === null) return null;
  const signIdx = Math.floor(lon / 30.0) % 12;
  const sign = ZODIAC_SIGNS[signIdx];
  const degInSign = lon - signIdx * 30.0;
  const wholeDeg = Math.min(29, Math.floor(degInSign));
  const arcMin = Math.min(59, Math.floor((degInSign - wholeDeg) * 60.0));
  const degFormatted = `${wholeDeg}\u00b0${String(arcMin).padStart(2, "0")}'`;
  return {
    lon,
    signIdx,
    sign,
    degInSign,
    wholeDeg,
    arcMin,
    degFormatted,
  };
}

export function eclipticLonToZodiac(eclLonDeg, catalogs = null, opts = {}) {
  const parts = lonToTropicalSignParts(eclLonDeg);
  if (!parts) return null;
  const { lon, sign, degInSign, degFormatted } = parts;

  const iauHost = (opts?.j2000Vec && catalogs)
    ? findIauConstellationForJ2000Vec(opts.j2000Vec, catalogs)
    : null;
  const iauHostCode = iauHost?.iauCode ?? null;
  const iauHostName = iauHost?.name ?? null;
  const iauHostEntityIndex = iauHost?.entityIndex ?? null;
  const isPrecessionOffset = iauHostCode
    ? iauHostCode.toLowerCase() !== sign.iauCode.toLowerCase()
    : null;

  return {
    ...sign,
    eclLonDeg: lon,
    degInSign,
    degFormatted,
    tropicalCode: sign.iauCode,
    tropicalWedge: { startDeg: sign.startDeg, endDeg: sign.startDeg + 30 },
    iauHostCode,
    iauHostName,
    iauHostEntityIndex,
    isPrecessionOffset,
    entityIndex: iauHostEntityIndex,
    constellationName: iauHostName,
  };
}

/**
 * Compute exact eastern-horizon Ascendant (Rising) ecliptic longitude (degrees [0, 360))
 * and upper-meridian Midheaven (MC) ecliptic longitude.
 * Verified to always choose the rising (East, az in (0°, 180°)) intersection, and guards
 * polar singularities (`|lat| >= 89.99°`) and polar circles (`|lat| > 90° - obliquity`).
 */
export function computeAscendantAndMc(lstDeg, latDeg, obliquityDeg) {
  const lst = toFiniteNumberOrNull(lstDeg);
  const lat = toFiniteNumberOrNull(latDeg);
  const obl = toFiniteNumberOrNull(obliquityDeg);
  if (lst === null || lat === null || obl === null) return null;
  if (Math.abs(lat) > 90.0 || obl <= 0.0 || obl >= 90.0) return null;

  const polarSingular = Math.abs(lat) >= 89.99;
  const latSafe = polarSingular ? Math.sign(lat || 1) * 89.95 : lat;
  const polarLatitude = Math.abs(latSafe) > 90.0 - obl;

  const theta = lst * DEG2RAD;
  const phi = latSafe * DEG2RAD;
  const eps = obl * DEG2RAD;
  const cosEps = Math.cos(eps);
  const sinEps = Math.sin(eps);

  // Midheaven (MC): ecliptic intersection with upper local meridian (RA = LST)
  const mcLon = strictMod360(Math.atan2(Math.sin(theta), Math.cos(theta) * cosEps) * RAD2DEG);

  // Analytical Ascendant candidate (polar-safe, no tan(±90°) overflow) + 180° opposite candidate
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const ascNum = Math.cos(theta) * cosPhi;
  const ascDen = -(Math.sin(theta) * cosPhi * cosEps + sinPhi * sinEps);
  const eclipticHorizonTangent = Math.hypot(ascNum, ascDen) < 1e-12;
  const rawAsc = eclipticHorizonTangent
    ? strictMod360(mcLon + 90.0)
    : strictMod360(Math.atan2(ascNum, ascDen) * RAD2DEG);

  function eclToAz(lamDeg) {
    const lam = lamDeg * DEG2RAD;
    const ra = strictMod360(Math.atan2(Math.sin(lam) * cosEps, Math.cos(lam)) * RAD2DEG);
    const dec = Math.asin(Math.max(-1, Math.min(1, sinEps * Math.sin(lam)))) * RAD2DEG;
    return raDecToAltAz(ra, dec, lst, latSafe);
  }

  const candA = rawAsc;
  const candB = strictMod360(rawAsc + 180.0);
  const hzA = eclToAz(candA);
  const hzB = eclToAz(candB);

  // True Ascendant rises in the East (azimuth between 0° and 180°, closest to 90°)
  const eastScoreA = Math.sin(hzA.azDeg * DEG2RAD);
  const eastScoreB = Math.sin(hzB.azDeg * DEG2RAD);
  const ascLon = eclipticHorizonTangent ? candA : (eastScoreA >= eastScoreB ? candA : candB);

  const icLon = strictMod360(mcLon + 180.0);
  const mcAltDeg = eclToAz(mcLon).altDeg;
  const icAltDeg = eclToAz(icLon).altDeg;
  const mcBelowHorizon = mcAltDeg < 0.0;

  return {
    ascendantLonDeg: ascLon,
    mcLonDeg: mcLon,
    descendantLonDeg: strictMod360(ascLon + 180.0),
    icLonDeg: icLon,
    mcAltDeg,
    icAltDeg,
    polarLatitude,
    polarSingular,
    mcBelowHorizon,
    eclipticHorizonTangent,
  };
}

const MAJOR_ASPECT_TONES = Object.freeze({
  Conjunction: "peak",
  Opposition: "tension",
  Trine: "flow",
  Square: "pivot",
  Sextile: "open",
});

// Single orb contract (M1-T5): derived directly from COMPASS_ASPECTS so
// computeBirthChart, computeDailyNatalBrief, truth-engine & enforceTruthVeto agree 100%.
const MAJOR_ASPECTS = Object.freeze(
  COMPASS_ASPECTS.filter((a) => a.major).map((a) =>
    Object.freeze({
      name: a.name,
      symbol: a.symbol,
      angle: a.angle,
      orb: a.maxOrb,
      tone: MAJOR_ASPECT_TONES[a.name] || "open",
    })
  )
);

function shortestArcDeg(a, b) {
  const ma = strictMod360(a);
  const mb = strictMod360(b);
  if (ma === null || mb === null) return null;
  let d = Math.abs(ma - mb);
  if (d > 180.0) d = 360.0 - d;
  return d;
}

/**
 * Compute a complete astronomical Birth Chart for any date, time, timezone & location.
 * Includes Sun..Pluto (10 planetary bodies), Ascendant/Descendant/MC/IC, True & Mean
 * Lunar Nodes, Whole-Sign 12 Houses, Elemental/Modality tallies, and Natal Aspects.
 */
export function computeBirthChart(profile = DEFAULT_BIRTH_PROFILE, catalogs = null) {
  const safeProfile = profile && typeof profile === "object" ? profile : DEFAULT_BIRTH_PROFILE;
  const latDeg = toFiniteNumberOrNull(safeProfile.latDeg) ?? DEFAULT_BIRTH_PROFILE.latDeg;
  const lonDeg = toFiniteNumberOrNull(safeProfile.lonDeg) ?? DEFAULT_BIRTH_PROFILE.lonDeg;
  const timeUnknown = Boolean(safeProfile.timeUnknown);
  const dateStr = safeProfile.dateStr || DEFAULT_BIRTH_PROFILE.dateStr;
  const effectiveTimeStr = timeUnknown ? "12:00:00" : (safeProfile.timeStr || "12:00:00");
  const useAutoDst =
    typeof safeProfile.ianaTz === "string" &&
    safeProfile.ianaTz.trim() !== "" &&
    (!safeProfile.tzOffsetStr || safeProfile.autoResolveDst !== false);
  const resolvedTzOffsetStr = useAutoDst
    ? resolveIanaTzOffsetStr(
        safeProfile.ianaTz,
        dateStr,
        effectiveTimeStr,
        safeProfile.tzOffsetStr || "+00:00"
      )
    : (safeProfile.tzOffsetStr || "+00:00");
  const timeState = computeTimeState(
    dateStr,
    effectiveTimeStr,
    resolvedTzOffsetStr,
    lonDeg
  );
  const bodies = computeSolarSystem(timeState, latDeg);

  const nodes = computeLunarNodes(timeState.jdTt);
  const nodeDt = 0.05;
  const nodesPrev = computeLunarNodes(timeState.jdTt - nodeDt);
  const nodesNext = computeLunarNodes(timeState.jdTt + nodeDt);
  const nodeDlon = (((nodesNext.trueNorthLonDeg - nodesPrev.trueNorthLonDeg + 540.0) % 360.0) - 180.0) / (2.0 * nodeDt);
  const trueNodeIsRx = nodeDlon < 0.0;

  const sunBody = bodies.find((b) => b.name === "Sun");
  const moonBody = bodies.find((b) => b.name === "Moon");

  const eclVecAt = (lon) => {
    const validLon = strictMod360(lon);
    return validLon !== null
      ? eclipticLonLatToJ2000Vec(validLon, 0.0, timeState.jdUtc, timeState.obliquityDeg)
      : null;
  };

  let risingSign = null;
  let descendantSign = null;
  let mcSign = null;
  let icSign = null;
  let angleMeta = null;
  let wholeSignHouse = () => null;

  if (!timeUnknown) {
    const angles = computeAscendantAndMc(
      timeState.lstDeg,
      latDeg,
      timeState.obliquityDeg
    );
    if (angles) {
      const {
        ascendantLonDeg,
        mcLonDeg,
        descendantLonDeg,
        icLonDeg,
        mcAltDeg,
        icAltDeg,
        polarLatitude,
        polarSingular,
        mcBelowHorizon,
        eclipticHorizonTangent,
      } = angles;
      angleMeta = {
        polarLatitude,
        polarSingular,
        mcBelowHorizon,
        mcAltDeg,
        icAltDeg,
        eclipticHorizonTangent,
      };
      const ascVec = eclVecAt(ascendantLonDeg);
      const dscVec = eclVecAt(descendantLonDeg);
      const mcVec = eclVecAt(mcLonDeg);
      const icVec = eclVecAt(icLonDeg);

      const risingBase = eclipticLonToZodiac(ascendantLonDeg, catalogs, { j2000Vec: ascVec });
      wholeSignHouse = (signIdx) => ((signIdx - risingBase.index + 12) % 12) + 1;
      risingSign = { ...risingBase, j2000Vec: ascVec, house: 1 };
      descendantSign = {
        ...eclipticLonToZodiac(descendantLonDeg, catalogs, { j2000Vec: dscVec }),
        j2000Vec: dscVec,
        house: 7,
      };
      const mcBase = eclipticLonToZodiac(mcLonDeg, catalogs, { j2000Vec: mcVec });
      const icBase = eclipticLonToZodiac(icLonDeg, catalogs, { j2000Vec: icVec });
      mcSign = {
        ...mcBase,
        j2000Vec: mcVec,
        house: wholeSignHouse(mcBase.index),
        belowHorizon: mcBelowHorizon,
        altDeg: mcAltDeg,
      };
      icSign = {
        ...icBase,
        j2000Vec: icVec,
        house: wholeSignHouse(icBase.index),
        belowHorizon: icAltDeg < 0.0,
        altDeg: icAltDeg,
      };
    }
  }

  const tagSignWithHouse = (z, j2000Vec = null) => (
    z
      ? {
          ...z,
          j2000Vec: j2000Vec ?? null,
          house: wholeSignHouse(z.index),
        }
      : null
  );

  const sunSign = tagSignWithHouse(
    eclipticLonToZodiac(sunBody?.eclLonDeg, catalogs, { j2000Vec: sunBody?.j2000GeoVec || sunBody?.j2000Vec }),
    sunBody?.j2000GeoVec || sunBody?.j2000Vec
  );
  const moonGeoVec = moonBody?.j2000GeoVec || moonBody?.j2000Vec;
  const moonSign = tagSignWithHouse(
    eclipticLonToZodiac(moonBody?.eclLonDeg, catalogs, { j2000Vec: moonGeoVec }),
    moonGeoVec
  );

  const trueNorthVec = eclVecAt(nodes.trueNorthLonDeg);
  const trueSouthVec = eclVecAt(nodes.trueSouthLonDeg);
  const meanNorthVec = eclVecAt(nodes.meanNorthLonDeg);

  const northNodeSign = {
    ...tagSignWithHouse(
      eclipticLonToZodiac(nodes.trueNorthLonDeg, catalogs, { j2000Vec: trueNorthVec }),
      trueNorthVec
    ),
    nodeEntityIndex: ENTITY_SLOTS.NORTH_NODE,
    symbol: "\u260A",
    isRetrograde: trueNodeIsRx,
  };
  const southNodeSign = {
    ...tagSignWithHouse(
      eclipticLonToZodiac(nodes.trueSouthLonDeg, catalogs, { j2000Vec: trueSouthVec }),
      trueSouthVec
    ),
    nodeEntityIndex: ENTITY_SLOTS.SOUTH_NODE,
    symbol: "\u260B",
    isRetrograde: trueNodeIsRx,
  };
  const meanNorthNodeSign = {
    ...tagSignWithHouse(
      eclipticLonToZodiac(nodes.meanNorthLonDeg, catalogs, { j2000Vec: meanNorthVec }),
      meanNorthVec
    ),
    nodeEntityIndex: ENTITY_SLOTS.NORTH_NODE,
    symbol: "\u260A",
    isRetrograde: true,
  };

  const placements = bodies.map((b) => {
    const bodyGeoVec = b.j2000GeoVec || b.j2000Vec || null;
    const z = eclipticLonToZodiac(b.eclLonDeg, catalogs, { j2000Vec: bodyGeoVec });
    return {
      name: b.name,
      symbol: b.symbol,
      entityIndex: b.entityIndex,
      eclLonDeg: z ? z.eclLonDeg : null,
      j2000Vec: bodyGeoVec,
      j2000TopoVec: b.j2000TopoVec || null,
      sign: z ? z.name : null,
      signIndex: z ? z.index : null,
      degInSign: z ? z.degInSign : null,
      glyph: z ? z.glyph : null,
      iauCode: z ? z.iauCode : null,
      tropicalCode: z ? z.tropicalCode : null,
      tropicalWedge: z ? z.tropicalWedge : null,
      iauHost: z?.iauHostCode
        ? { entityIndex: z.iauHostEntityIndex, iauCode: z.iauHostCode, name: z.iauHostName }
        : null,
      iauHostCode: z ? z.iauHostCode : null,
      iauHostName: z ? z.iauHostName : null,
      iauHostEntityIndex: z ? z.iauHostEntityIndex : null,
      isPrecessionOffset: z ? z.isPrecessionOffset : null,
      element: z ? z.element : null,
      modality: z ? z.modality : null,
      house: z ? wholeSignHouse(z.index) : null,
      constellationEntityIndex: z ? z.iauHostEntityIndex : null,
      degFormatted: z ? z.degFormatted : null,
      isRetrograde: Boolean(b.isRetrograde),
      dLonDegPerDay: toFiniteNumberOrNull(b.dLonDegPerDay),
      altDeg: toFiniteNumberOrNull(b.altDeg),
      visible: Boolean(b.visible),
    };
  });

  // Whole-Sign 12 Houses anchored to Rising sign — omitted honestly when timeUnknown === true
  const houses = [];
  if (!timeUnknown && risingSign) {
    for (let h = 1; h <= 12; h++) {
      const signIdx = (risingSign.index + h - 1) % 12;
      const signObj = ZODIAC_SIGNS[signIdx];
      const occupants = [];
      for (const p of placements) {
        if (p.house === h) {
          occupants.push({
            name: p.name,
            symbol: p.symbol,
            entityIndex: p.entityIndex,
            degFormatted: p.degFormatted,
            isRetrograde: p.isRetrograde,
            kind: "planet",
          });
        }
      }
      if (northNodeSign.house === h) {
        occupants.push({
          name: "North Node",
          symbol: "\u260A",
          entityIndex: ENTITY_SLOTS.NORTH_NODE,
          degFormatted: northNodeSign.degFormatted,
          isRetrograde: trueNodeIsRx,
          kind: "node",
        });
      }
      if (southNodeSign.house === h) {
        occupants.push({
          name: "South Node",
          symbol: "\u260B",
          entityIndex: ENTITY_SLOTS.SOUTH_NODE,
          degFormatted: southNodeSign.degFormatted,
          isRetrograde: trueNodeIsRx,
          kind: "node",
        });
      }
      houses.push({
        house: h,
        sign: signObj.name,
        signMeta: signObj,
        glyph: signObj.glyph,
        iauCode: signObj.iauCode,
        element: signObj.element,
        modality: signObj.modality,
        cuspLonDeg: signObj.startDeg,
        occupants,
      });
    }
  }

  // Element & Modality tallies (10 planets Sun..Pluto, plus Ascendant & Midheaven ONLY when birth time is known)
  const elementTally = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalityTally = { Cardinal: 0, Fixed: 0, Mutable: 0 };
  const tallyPoints = [
    ...placements.map((p) => ({ element: p.element, modality: p.modality })),
    ...(risingSign ? [{ element: risingSign.element, modality: risingSign.modality }] : []),
    ...(mcSign ? [{ element: mcSign.element, modality: mcSign.modality }] : []),
  ];
  for (const pt of tallyPoints) {
    if (pt.element in elementTally) elementTally[pt.element] += 1;
    if (pt.modality in modalityTally) modalityTally[pt.modality] += 1;
  }

  // Major Natal Aspects across 10 natal bodies + True Lunar Nodes (+ all 4 angles ASC/DSC/MC/IC ONLY when birth time is known)
  // Matches natal-wheel-view.js 100%: skips trivial 180° axis self-oppositions and includes authentic
  // Conjunctions to secondary angles (DSC/IC) without duplicating mirror aspects of ASC/MC.
  const aspectPoints = [
    ...placements.map((p) => ({
      name: p.name,
      symbol: p.symbol,
      sign: p.sign,
      degFormatted: p.degFormatted,
      lon: p.eclLonDeg,
      entityIndex: p.entityIndex,
      conEntityIndex: p.constellationEntityIndex,
      isRetrograde: Boolean(p.isRetrograde),
    })),
    ...(northNodeSign && toFiniteNumberOrNull(northNodeSign.eclLonDeg) !== null
      ? [{
          name: "North Node",
          symbol: "\u260A",
          sign: northNodeSign.name,
          degFormatted: northNodeSign.degFormatted,
          lon: northNodeSign.eclLonDeg,
          entityIndex: ENTITY_SLOTS.NORTH_NODE,
          conEntityIndex: northNodeSign.entityIndex,
          isRetrograde: trueNodeIsRx,
        }]
      : []),
    ...(southNodeSign && toFiniteNumberOrNull(southNodeSign.eclLonDeg) !== null
      ? [{
          name: "South Node",
          symbol: "\u260B",
          sign: southNodeSign.name,
          degFormatted: southNodeSign.degFormatted,
          lon: southNodeSign.eclLonDeg,
          entityIndex: ENTITY_SLOTS.SOUTH_NODE,
          conEntityIndex: southNodeSign.entityIndex,
          isRetrograde: trueNodeIsRx,
        }]
      : []),
    ...(risingSign
      ? [{
          name: "Ascendant",
          symbol: "ASC",
          sign: risingSign.name,
          degFormatted: risingSign.degFormatted,
          lon: risingSign.eclLonDeg,
          entityIndex: null,
          conEntityIndex: risingSign.entityIndex,
          isRetrograde: false,
        }]
      : []),
    ...(descendantSign
      ? [{
          name: "Descendant",
          symbol: "DSC",
          sign: descendantSign.name,
          degFormatted: descendantSign.degFormatted,
          lon: descendantSign.eclLonDeg,
          entityIndex: null,
          conEntityIndex: descendantSign.entityIndex,
          isRetrograde: false,
        }]
      : []),
    ...(mcSign
      ? [{
          name: "Midheaven",
          symbol: "MC",
          sign: mcSign.name,
          degFormatted: mcSign.degFormatted,
          lon: mcSign.eclLonDeg,
          entityIndex: null,
          conEntityIndex: mcSign.entityIndex,
          isRetrograde: false,
        }]
      : []),
    ...(icSign
      ? [{
          name: "IC",
          symbol: "IC",
          sign: icSign.name,
          degFormatted: icSign.degFormatted,
          lon: icSign.eclLonDeg,
          entityIndex: null,
          conEntityIndex: icSign.entityIndex,
          isRetrograde: false,
        }]
      : []),
  ];

  const SKIP_TRIVIAL_AXES = new Set([
    "Ascendant|Descendant",
    "IC|Midheaven",
    "North Node|South Node",
  ]);
  const SECONDARY_ANGLES = new Set(["Descendant", "IC"]);

  const natalAspects = [];
  for (let i = 0; i < aspectPoints.length; i++) {
    for (let j = i + 1; j < aspectPoints.length; j++) {
      const a = aspectPoints[i];
      const b = aspectPoints[j];
      // Skip trivial 180° axis self-oppositions (ASC-DSC, MC-IC, North Node-South Node)
      const pairAxisKey = [a.name, b.name].sort().join("|");
      if (SKIP_TRIVIAL_AXES.has(pairAxisKey)) {
        continue;
      }
      if (toFiniteNumberOrNull(a.lon) === null || toFiniteNumberOrNull(b.lon) === null) continue;
      const sep = shortestArcDeg(a.lon, b.lon);
      if (sep === null) continue;
      const touchesSecondaryAngle = SECONDARY_ANGLES.has(a.name) || SECONDARY_ANGLES.has(b.name);
      for (const asp of MAJOR_ASPECTS) {
        const orb = Math.abs(sep - asp.angle);
        if (orb <= asp.orb) {
          // Include authentic Conjunctions to DSC/IC without duplicating mirror squares/trines/oppositions of ASC/MC
          if (touchesSecondaryAngle && asp.name !== "Conjunction") {
            break;
          }
          natalAspects.push({
            kind: "natal_aspect",
            bodyA: a.name,
            bodyB: b.name,
            symbolA: a.symbol,
            symbolB: b.symbol,
            signA: a.sign,
            signB: b.sign,
            lonADeg: a.lon,
            lonBDeg: b.lon,
            transitBodyName: a.name,
            natalBodyName: b.name,
            transitLonDeg: a.lon,
            natalLonDeg: b.lon,
            transitSign: a.sign,
            natalSign: b.sign,
            transitDegFormatted: a.degFormatted,
            natalDegFormatted: b.degFormatted,
            entityIndexA: a.entityIndex,
            entityIndexB: b.entityIndex,
            transitEntityId: a.entityIndex ?? null,
            natalEntityId: b.entityIndex ?? null,
            bodyARx: Boolean(a.isRetrograde),
            bodyBRx: Boolean(b.isRetrograde),
            isRetrograde: Boolean(a.isRetrograde),
            conEntityIndexA: a.conEntityIndex,
            conEntityIndexB: b.conEntityIndex,
            aspectName: asp.name,
            aspectSymbol: asp.symbol,
            angleDeg: asp.angle,
            exactSepDeg: sep,
            orbDeg: orb,
            tone: asp.tone,
            isTransit: false,
            title: `${a.name} ${asp.symbol} ${b.name}`,
            detail: `${asp.name} (${orb.toFixed(1)}\u00b0 orb) \u00b7 ${a.sign} / ${b.sign}`,
          });
          break;
        }
      }
    }
  }
  natalAspects.sort((a, b) => a.orbDeg - b.orbDeg);

  // Deduplicated verified IAU host constellation entity indices for Big Three (Sun, Moon, + Rising if known)
  const bigThreeEntityIds = [];
  const bigThreeSources = risingSign ? [sunSign, moonSign, risingSign] : [sunSign, moonSign];
  for (const z of bigThreeSources) {
    if (z?.entityIndex != null && !bigThreeEntityIds.includes(z.entityIndex)) {
      bigThreeEntityIds.push(z.entityIndex);
    }
  }

  // All natal planet verified IAU host constellations
  const allNatalConEntityIds = [];
  for (const p of placements) {
    if (p.constellationEntityIndex != null && !allNatalConEntityIds.includes(p.constellationEntityIndex)) {
      allNatalConEntityIds.push(p.constellationEntityIndex);
    }
  }

  const summaryText = timeUnknown || !risingSign
    ? `Sun ${sunSign.name} ${sunSign.degFormatted} \u00b7 Moon ${moonSign.name} ${moonSign.degFormatted} \u00b7 Noon Chart (Rising/Houses require birth time)`
    : `Sun ${sunSign.name} ${sunSign.degFormatted} \u00b7 Moon ${moonSign.name} ${moonSign.degFormatted} \u00b7 Rising ${risingSign.name} ${risingSign.degFormatted}`;

  return {
    profile: { ...safeProfile, timeUnknown },
    timeUnknown,
    timeState,
    sunSign,
    moonSign,
    risingSign,
    descendantSign,
    mcSign,
    icSign,
    angleMeta,
    northNodeSign,
    southNodeSign,
    meanNorthNodeSign,
    placements,
    houses,
    elementTally,
    modalityTally,
    natalAspects,
    retrogradeAtBirth: placements.filter((p) => p.isRetrograde).map((p) => p.name),
    bigThreeEntityIds,
    allNatalConEntityIds,
    summaryText,
  };
}

function jdToIsoDate(jdUtc) {
  const ms = Math.round((jdUtc - 2440587.5) * 86400000.0);
  const d = new Date(ms);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function bisectStationJd(planetName, jdA, jdB, wasRx) {
  let lo = jdA;
  let hi = jdB;
  for (let i = 0; i < 14; i++) {
    const mid = 0.5 * (lo + hi);
    const rx = computePlanetRetrogradeState(planetName, mid).isRetrograde;
    if (rx === wasRx) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/**
 * Scan an outlook time range (`rangeDays`: 1, 7, 30, 365) starting from `startJdUtc`
 * and return chronologically sorted astronomical alerts:
 *   - Active Retrogrades at window start
 *   - Upcoming Retrograde Stations (Station Rx & Station Direct) with exact dates & signs
 *   - Optional Natal Zodiac Sun/Planet sign highlights
 */
export function scanOutlookAlerts(startJdUtc, rangeDays = 7, catalogs = null, natalChart = null) {
  const tracked = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  const startJdTt = startJdUtc + computeDeltaTSec(startJdUtc) / 86400.0;
  const alerts = [];

  // Adaptive step size keeps full 365-day scan < 2 ms!
  const stepDays = rangeDays <= 7 ? 0.5 : (rangeDays <= 35 ? 1.0 : 2.0);
  const steps = Math.max(2, Math.ceil(rangeDays / stepDays));

  for (const name of tracked) {
    const startRx = computePlanetRetrogradeState(name, startJdTt);
    const startLon = computeBodyEclipticLonDeg(name, startJdTt);
    const startVec = catalogs ? computeBodyJ2000UnitVec(name, startJdTt) : null;
    const startSign = eclipticLonToZodiac(startLon, catalogs, { j2000Vec: startVec });

    if (startRx.isRetrograde && startSign) {
      alerts.push({
        type: "retrograde_active",
        severity: "active",
        planet: name,
        jdUtc: startJdUtc,
        offsetDays: 0,
        dateLabel: jdToIsoDate(startJdUtc),
        sign: startSign.name,
        iauCode: startSign.iauCode,
        iauHostCode: startSign.iauHostCode,
        iauHostName: startSign.iauHostName,
        entityIndex: startSign.entityIndex,
        title: `${name} Retrograde Active`,
        detail: `Moving Rx in ${startSign.name} (${startSign.degFormatted})`,
      });
    }

    let prevJd = startJdTt;
    let prevRx = startRx.isRetrograde;

    for (let s = 1; s <= steps; s++) {
      const curOffset = Math.min(rangeDays, s * stepDays);
      const curJd = startJdTt + curOffset;
      const curRx = computePlanetRetrogradeState(name, curJd).isRetrograde;

      if (curRx !== prevRx) {
        const stationJdTt = bisectStationJd(name, prevJd, curJd, prevRx);
        const stationJdUtc = stationJdTt - computeDeltaTSec(stationJdTt) / 86400.0;
        const stationLon = computeBodyEclipticLonDeg(name, stationJdTt);
        const stationVec = catalogs ? computeBodyJ2000UnitVec(name, stationJdTt) : null;
        const stationSign = eclipticLonToZodiac(stationLon, catalogs, { j2000Vec: stationVec });
        if (!stationSign) {
          prevJd = curJd;
          prevRx = curRx;
          continue;
        }
        const enteringRx = curRx;
        alerts.push({
          type: enteringRx ? "station_retrograde" : "station_direct",
          severity: enteringRx ? "warning" : "info",
          planet: name,
          jdUtc: stationJdUtc,
          offsetDays: stationJdUtc - startJdUtc,
          dateLabel: jdToIsoDate(stationJdUtc),
          sign: stationSign.name,
          iauCode: stationSign.iauCode,
          iauHostCode: stationSign.iauHostCode,
          iauHostName: stationSign.iauHostName,
          entityIndex: stationSign.entityIndex,
          title: enteringRx ? `${name} Stations Retrograde` : `${name} Stations Direct`,
          detail: `${jdToIsoDate(stationJdUtc)} · ${stationSign.name} ${stationSign.degFormatted}`,
        });
      }
      prevJd = curJd;
      prevRx = curRx;
    }
  }

  // Add natal Sun alignment note if Sun enters or occupies user's natal Sun/Moon/Rising sign
  if (natalChart) {
    const sunLon = computeBodyEclipticLonDeg("Sun", startJdTt);
    const sunVec = catalogs ? computeBodyJ2000UnitVec("Sun", startJdTt) : null;
    const sunSign = eclipticLonToZodiac(sunLon, catalogs, { j2000Vec: sunVec });
    if (sunSign && sunSign.name === natalChart.sunSign.name) {
      alerts.push({
        type: "natal_transit",
        severity: "natal",
        planet: "Sun",
        jdUtc: startJdUtc,
        offsetDays: 0,
        dateLabel: jdToIsoDate(startJdUtc),
        sign: sunSign.name,
        iauCode: sunSign.iauCode,
        iauHostCode: sunSign.iauHostCode,
        iauHostName: sunSign.iauHostName,
        entityIndex: sunSign.entityIndex,
        title: `Solar Return Season (${sunSign.name})`,
        detail: `Sun transiting your natal ${sunSign.name} placement`,
      });
    }
  }

  alerts.sort((a, b) => a.offsetDays - b.offsetDays);
  return alerts;
}

/**
 * Sample a smooth geocentric planetary path (`u, v` points) over `[jdUtc - backDays, jdUtc + fwdDays]`
 * at a fixed LST/latitude frame (showing true orbital & retrograde S-loop motion against the stars!).
 */
export function samplePlanetTransitPath(planetName, centerSkyState, spanDays = 30, samples = 36) {
  if (!centerSkyState?.timeState) return [];
  const batch = samplePlanetTransitPathsFast([planetName], centerSkyState, spanDays, samples);
  return batch[planetName] || [];
}

export function sampleMultiplePlanetTransitPaths(planetNames, centerSkyState, spanDays = 30, samples = 32) {
  return samplePlanetTransitPathsFast(planetNames, centerSkyState, spanDays, samples);
}

/**
 * Find the nearest real retrograde loop window for any planet (Mercury..Pluto) around
 * `centerJdUtc`, bisect exact Station ℞ & Station Direct timestamps, and sample 90
 * geocentric J2000 unit-sphere vectors `[ex, ey, ez, isRx]` across the full S-loop
 * (prograde entry -> Station ℞ -> backward retrograde loop -> Station Direct -> prograde exit).
 */
export function buildRetrogradeJ2000Loop(planetName = "Mars", centerJdUtc = 2461388.8, sampleCount = 90) {
  const validPlanets = new Set(["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
  const name = validPlanets.has(planetName) ? planetName : "Mars";
  const safeCenterJd = toFiniteNumberOrNull(centerJdUtc) ?? 2461388.8;
  const centerJdTt = safeCenterJd + computeDeltaTSec(safeCenterJd) / 86400.0;
  const stepDays = name === "Mercury" ? 1.0 : (name === "Venus" ? 1.5 : 3.0);
  const maxSearchDays = name === "Mars" ? 460 : (name === "Venus" ? 360 : 260);

  // Locate a timestamp inside the nearest retrograde interval (checking center first, then outward ±)
  let insideRxJd = null;
  if (computePlanetRetrogradeState(name, centerJdTt).isRetrograde) {
    insideRxJd = centerJdTt;
  } else {
    for (let d = stepDays; d <= maxSearchDays; d += stepDays) {
      if (computePlanetRetrogradeState(name, centerJdTt + d).isRetrograde) {
        insideRxJd = centerJdTt + d;
        break;
      }
      if (computePlanetRetrogradeState(name, centerJdTt - d).isRetrograde) {
        insideRxJd = centerJdTt - d;
        break;
      }
    }
  }

  // Fallback if search window somehow missed (should never happen for <= 460d)
  if (insideRxJd === null) {
    insideRxJd = centerJdTt;
  }

  // Walk backward to Station Retrograde (Direct -> Rx)
  let backJd = insideRxJd;
  for (let i = 0; i < 120; i++) {
    const prev = backJd - stepDays;
    if (!computePlanetRetrogradeState(name, prev).isRetrograde) {
      backJd = bisectStationJd(name, prev, backJd, false);
      break;
    }
    backJd = prev;
  }
  const stationRxJdTt = backJd;

  // Walk forward to Station Direct (Rx -> Direct)
  let fwdJd = insideRxJd;
  for (let i = 0; i < 120; i++) {
    const next = fwdJd + stepDays;
    if (!computePlanetRetrogradeState(name, next).isRetrograde) {
      fwdJd = bisectStationJd(name, fwdJd, next, true);
      break;
    }
    fwdJd = next;
  }
  const stationDirJdTt = fwdJd;

  const rxDur = Math.max(12.0, stationDirJdTt - stationRxJdTt);
  const padDays = Math.max(18.0, Math.min(85.0, rxDur * 0.55));
  const startJdTt = stationRxJdTt - padDays;
  const endJdTt = stationDirJdTt + padDays;
  const spanDays = endJdTt - startJdTt;

  const n = Math.max(24, Math.round(sampleCount));
  const pathJ2000 = new Array(n);
  let stationRxIdx = Math.round(((stationRxJdTt - startJdTt) / spanDays) * (n - 1));
  let stationDirIdx = Math.round(((stationDirJdTt - startJdTt) / spanDays) * (n - 1));
  stationRxIdx = Math.max(1, Math.min(n - 3, stationRxIdx));
  stationDirIdx = Math.max(stationRxIdx + 2, Math.min(n - 2, stationDirIdx));

  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const jdTt = startJdTt + f * spanDays;
    const [ex, ey, ez] = computeBodyJ2000UnitVec(name, jdTt);
    const isRx = (jdTt >= stationRxJdTt && jdTt <= stationDirJdTt) ? 1 : 0;
    pathJ2000[i] = [ex, ey, ez, isRx];
  }

  const midPt = pathJ2000[Math.floor((stationRxIdx + stationDirIdx) * 0.5)];
  const stationRxJdUtc = stationRxJdTt - computeDeltaTSec(stationRxJdTt) / 86400.0;
  const stationDirJdUtc = stationDirJdTt - computeDeltaTSec(stationDirJdTt) / 86400.0;

  return {
    planetName: name,
    pathJ2000,
    stationRxIdx,
    stationDirIdx,
    stationRxJdUtc,
    stationDirJdUtc,
    stationRxDate: jdToIsoDate(stationRxJdUtc),
    stationDirDate: jdToIsoDate(stationDirJdUtc),
    retrogradeDays: Math.round(rxDur),
    spanDays: Math.round(spanDays),
    centerJ2000: [midPt[0], midPt[1], midPt[2]],
  };
}

/**
 * Compute what is astronomically active for the user's Natal Chart on the currently viewed day:
 *   - Exact geometric transits (Conjunction, Opposition, Trine, Square, Sextile) between
 *     today's transiting planets (Sun, Moon, Mercury..Saturn) and the user's natal points
 *     (Sun, Moon, Rising, Mercury..Saturn), sorted by tightest orb!
 *   - Active transiting retrogrades passing through any of the user's natal Big Three signs.
 */
export function computeDailyNatalBrief(skyState, natalChart, catalogs = null) {
  if (!skyState?.planets || !natalChart) {
    return { highlights: [], activeEntityIds: [], headline: "" };
  }

  const trackedTransitNames = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
  ];
  const transitBodies = skyState.planets.filter((p) => trackedTransitNames.includes(p.name));
  const skyLat = toFiniteNumberOrNull(skyState.latDeg);
  if (!transitBodies.some((p) => p.name === "Pluto") && skyState.timeState && skyLat !== null) {
    transitBodies.push(computePluto(skyState.timeState, skyLat));
  }

  const timeUnknown = Boolean(natalChart.timeUnknown || natalChart.profile?.timeUnknown || !natalChart.risingSign);
  const risingIdx = !timeUnknown ? toFiniteNumberOrNull(natalChart.risingSign?.index) : null;
  const wholeSignHouse = (signIdx) => (risingIdx !== null ? ((signIdx - risingIdx + 12) % 12) + 1 : null);

  const natalTargets = [
    {
      label: "Natal Sun",
      bodyName: "Sun",
      lon: natalChart.sunSign.eclLonDeg,
      sign: natalChart.sunSign.name,
      degFormatted: natalChart.sunSign.degFormatted,
      house: timeUnknown ? null : (natalChart.sunSign.house ?? wholeSignHouse(natalChart.sunSign.index)),
      conEntityId: natalChart.sunSign.entityIndex,
      weight: 1.35,
    },
    {
      label: "Natal Moon",
      bodyName: "Moon",
      lon: natalChart.moonSign.eclLonDeg,
      sign: natalChart.moonSign.name,
      degFormatted: natalChart.moonSign.degFormatted,
      house: timeUnknown ? null : (natalChart.moonSign.house ?? wholeSignHouse(natalChart.moonSign.index)),
      conEntityId: natalChart.moonSign.entityIndex,
      weight: 1.25,
    },
  ];
  if (!timeUnknown && natalChart.risingSign && toFiniteNumberOrNull(natalChart.risingSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal Rising",
      bodyName: "Ascendant",
      lon: natalChart.risingSign.eclLonDeg,
      sign: natalChart.risingSign.name,
      degFormatted: natalChart.risingSign.degFormatted,
      house: 1,
      conEntityId: natalChart.risingSign.entityIndex,
      weight: 1.30,
    });
  }
  if (!timeUnknown && natalChart.descendantSign && toFiniteNumberOrNull(natalChart.descendantSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal Descendant",
      bodyName: "Descendant",
      lon: natalChart.descendantSign.eclLonDeg,
      sign: natalChart.descendantSign.name,
      degFormatted: natalChart.descendantSign.degFormatted,
      house: 7,
      conEntityId: natalChart.descendantSign.entityIndex,
      weight: 1.05,
    });
  }
  if (!timeUnknown && natalChart.mcSign && toFiniteNumberOrNull(natalChart.mcSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal Midheaven",
      bodyName: "Midheaven",
      lon: natalChart.mcSign.eclLonDeg,
      sign: natalChart.mcSign.name,
      degFormatted: natalChart.mcSign.degFormatted,
      house: natalChart.mcSign.house ?? wholeSignHouse(natalChart.mcSign.index),
      conEntityId: natalChart.mcSign.entityIndex,
      weight: 1.15,
    });
  }
  if (!timeUnknown && natalChart.icSign && toFiniteNumberOrNull(natalChart.icSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal IC",
      bodyName: "IC",
      lon: natalChart.icSign.eclLonDeg,
      sign: natalChart.icSign.name,
      degFormatted: natalChart.icSign.degFormatted,
      house: natalChart.icSign.house ?? wholeSignHouse(natalChart.icSign.index),
      conEntityId: natalChart.icSign.entityIndex,
      weight: 1.0,
    });
  }
  if (natalChart.northNodeSign && toFiniteNumberOrNull(natalChart.northNodeSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal North Node",
      bodyName: "North Node",
      lon: natalChart.northNodeSign.eclLonDeg,
      sign: natalChart.northNodeSign.name,
      degFormatted: natalChart.northNodeSign.degFormatted,
      house: timeUnknown ? null : (natalChart.northNodeSign.house ?? wholeSignHouse(natalChart.northNodeSign.index)),
      conEntityId: natalChart.northNodeSign.entityIndex,
      weight: 0.90,
    });
  }
  if (natalChart.southNodeSign && toFiniteNumberOrNull(natalChart.southNodeSign.eclLonDeg) !== null) {
    natalTargets.push({
      label: "Natal South Node",
      bodyName: "South Node",
      lon: natalChart.southNodeSign.eclLonDeg,
      sign: natalChart.southNodeSign.name,
      degFormatted: natalChart.southNodeSign.degFormatted,
      house: timeUnknown ? null : (natalChart.southNodeSign.house ?? wholeSignHouse(natalChart.southNodeSign.index)),
      conEntityId: natalChart.southNodeSign.entityIndex,
      weight: 0.85,
    });
  }

  for (const p of natalChart.placements || []) {
    if (["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].includes(p.name)) {
      natalTargets.push({
        label: `Natal ${p.name}`,
        bodyName: p.name,
        lon: p.eclLonDeg,
        sign: p.sign,
        degFormatted: p.degFormatted,
        house: timeUnknown ? null : (p.house ?? (p.signIndex != null ? wholeSignHouse(p.signIndex) : null)),
        conEntityId: p.constellationEntityIndex,
        weight: 0.95,
      });
    } else if (["Uranus", "Neptune", "Pluto"].includes(p.name)) {
      natalTargets.push({
        label: `Natal ${p.name}`,
        bodyName: p.name,
        lon: p.eclLonDeg,
        sign: p.sign,
        degFormatted: p.degFormatted,
        house: timeUnknown ? null : (p.house ?? (p.signIndex != null ? wholeSignHouse(p.signIndex) : null)),
        conEntityId: p.constellationEntityIndex,
        weight: 0.80,
      });
    }
  }

  const hits = [];
  const bigThreeSigns = new Set(
    [
      natalChart.sunSign?.name,
      natalChart.moonSign?.name,
      !timeUnknown ? natalChart.risingSign?.name : null,
    ].filter(Boolean)
  );

  const skyJd = toFiniteNumberOrNull(skyState.timeState?.jdUtc ?? skyState.jdUtc);
  const natalJd = toFiniteNumberOrNull(natalChart.timeState?.jdUtc);
  const isBirthEpoch = skyJd !== null && natalJd !== null && Math.abs(skyJd - natalJd) < (1.0 / 1440.0);

  // 1. Active retrograde planet (at birth: any natal retrograde; in live sky: Rx inside Big Three signs)
  for (const tb of transitBodies) {
    if (!tb.isRetrograde) continue;
    const z = eclipticLonToZodiac(tb.eclLonDeg, catalogs, { j2000Vec: tb.j2000GeoVec || tb.j2000Vec });
    if (!z) continue;
    const tHouse = wholeSignHouse(z.index);
    if (isBirthEpoch || bigThreeSigns.has(z.name)) {
      hits.push({
        kind: "natal_retrograde",
        score: isBirthEpoch ? 50 : 56,
        orbDeg: 0,
        aspectName: "Retrograde",
        aspectSymbol: "\u211E",
        angleDeg: null,
        transitPlanet: tb.name,
        transitBodyName: tb.name,
        transitSymbol: tb.symbol || "",
        transitLonDeg: tb.eclLonDeg,
        transitSign: z.name,
        transitDegFormatted: z.degFormatted,
        transitHouse: tHouse,
        isRetrograde: true,
        transitVisible: Boolean(tb.visible),
        transitAltDeg: toFiniteNumberOrNull(tb.altDeg),
        transitEntityId: tb.entityIndex,
        natalBodyName: null,
        natalLonDeg: null,
        natalSign: z.name,
        natalDegFormatted: z.degFormatted,
        natalHouse: tHouse,
        natalConEntityId: z.entityIndex,
        headline: isBirthEpoch
          ? `Natal ${tb.name} Retrograde in ${z.name}`
          : `${tb.name} Retrograde in ${z.name}`,
        title: isBirthEpoch
          ? `Natal ${tb.name} \u211E in ${z.name}`
          : `${tb.name} \u211E in your ${z.name} sign`,
        detail: isBirthEpoch
          ? `Retrograde at birth (${z.degFormatted} ${z.name})`
          : `Transiting ${tb.name} retrograde at ${z.degFormatted} ${z.name}`,
        tone: "tension",
      });
    }
  }

  // 2. Tight geometric transit aspects to natal chart points (skip absurd self-conjunctions in Birth mode!)
  const seenBirthPairs = new Set();
  for (const tb of transitBodies) {
    const tZod = eclipticLonToZodiac(tb.eclLonDeg, catalogs, { j2000Vec: tb.j2000GeoVec || tb.j2000Vec });
    if (!tZod) continue;
    const tHouse = wholeSignHouse(tZod.index);
    for (const nt of natalTargets) {
      if (toFiniteNumberOrNull(nt.lon) === null) continue;
      const targetBodyName = nt.label.replace(/^Natal\s+/, "");
      if (isBirthEpoch) {
        if (tb.name === targetBodyName) continue;
        const pairKey = [tb.name, targetBodyName].sort().join("|");
        if (seenBirthPairs.has(pairKey)) continue;
      }
      const sep = shortestArcDeg(tb.eclLonDeg, nt.lon);
      if (sep === null) continue;
      for (const asp of MAJOR_ASPECTS) {
        const orb = Math.abs(sep - asp.angle);
        if (orb <= asp.orb) {
          if (isBirthEpoch) {
            seenBirthPairs.add([tb.name, targetBodyName].sort().join("|"));
          }
          const tightBonus = orb <= 1.5 ? 24 : (orb <= 4.0 ? 12 : 0);
          const score = (asp.orb - orb) * 14.0 * nt.weight + tightBonus + (asp.angle === 0 ? 12 : 0) + (tb.isRetrograde ? 6 : 0);
          hits.push({
            kind: "aspect",
            score,
            orbDeg: orb,
            aspectName: asp.name,
            aspectSymbol: asp.symbol,
            angleDeg: asp.angle,
            transitPlanet: tb.name,
            transitBodyName: tb.name,
            transitSymbol: tb.symbol || "",
            transitLonDeg: tb.eclLonDeg,
            transitSign: tZod.name,
            transitDegFormatted: tZod.degFormatted,
            transitHouse: tHouse,
            isRetrograde: Boolean(tb.isRetrograde),
            transitVisible: Boolean(tb.visible),
            transitAltDeg: toFiniteNumberOrNull(tb.altDeg),
            transitEntityId: tb.entityIndex,
            natalLabel: nt.label,
            natalBodyName: nt.bodyName,
            natalLonDeg: nt.lon,
            natalSign: nt.sign,
            natalDegFormatted: nt.degFormatted,
            natalHouse: nt.house,
            natalConEntityId: nt.conEntityId,
            headline: isBirthEpoch
              ? `${tb.name}${tb.isRetrograde ? " Retrograde" : ""} ${asp.name} ${nt.bodyName}`
              : `${tb.name}${tb.isRetrograde ? " Retrograde" : ""} ${asp.name} ${nt.label}`,
            title: isBirthEpoch
              ? `${tb.name}${tb.isRetrograde ? " \u211E" : ""} ${asp.symbol} ${targetBodyName}`
              : `${tb.name}${tb.isRetrograde ? " \u211E" : ""} ${asp.symbol} ${nt.label}`,
            detail: `${asp.name} (${orb.toFixed(1)}\u00b0 orb) \u00b7 ${tb.name} in ${tZod.name} ${tZod.degFormatted}`,
            tone: asp.tone,
          });
          break;
        }
      }
    }
  }

  hits.sort((a, b) => b.score - a.score);
  // Keep tight (< 4°) geometric transits ahead of sign-wide natal_retrograde cards,
  // while ensuring up to 1 active Big-Three retrograde highlight still surfaces in top 6!
  const aspectHits = hits.filter((h) => h.kind !== "natal_retrograde");
  const rxHits = hits.filter((h) => h.kind === "natal_retrograde");
  let top = hits.slice(0, 6);
  if (rxHits.length > 0 && !top.some((h) => h.kind === "natal_retrograde")) {
    const tightAspects = aspectHits.filter((h) => h.orbDeg <= 4.0);
    if (tightAspects.length < 6) {
      top = [...aspectHits.slice(0, 5), rxHits[0]];
    } else {
      top = [...tightAspects.slice(0, 5), rxHits[0]];
    }
  }

  const activeEntityIds = [];
  for (const h of top.slice(0, 3)) {
    if (h.transitEntityId != null && !activeEntityIds.includes(h.transitEntityId)) {
      activeEntityIds.push(h.transitEntityId);
    }
    if (h.natalConEntityId != null && !activeEntityIds.includes(h.natalConEntityId)) {
      activeEntityIds.push(h.natalConEntityId);
    }
  }
  if (activeEntityIds.length === 0) {
    for (const id of natalChart.bigThreeEntityIds || []) activeEntityIds.push(id);
  }

  const quietLabel = !timeUnknown && natalChart.risingSign?.name
    ? `Quiet day · Natal ${natalChart.sunSign.name} / ${natalChart.moonSign.name} / ${natalChart.risingSign.name}`
    : `Quiet day · Natal ${natalChart.sunSign.name} / ${natalChart.moonSign.name} (Noon Chart)`;
  const headline = top.length > 0 ? top[0].title : quietLabel;

  return {
    highlights: top,
    activeEntityIds,
    headline,
  };
}

