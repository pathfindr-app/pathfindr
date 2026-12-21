/**
 * Map of the Heavens — Classical Primary-Source Rules Database
 * ============================================================
 * Pure browser/Node ES module (zero DOM dependencies, zero circular imports).
 *
 * Implements verified classical Hellenistic & Renaissance tables and pure
 * evaluators citing primary sources in `astro-citations.js` (Law 1), with
 * strict `toFiniteNumberOrNull` / `mod360` validation from `compass-engine.js`
 * (Law 2) and strict astronomy vs. astrology separation (Law 3).
 *
 * Imports ONLY from `../ephemeris/compass-engine.js` and `./astro-citations.js`.
 */

import {
  computeEclipticDeltaDeg,
  mod360,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { getCitationById } from "./astro-citations.js";

function deepFreeze(value) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return value;
}

const SIGN_ORDER = Object.freeze([
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
]);

const SIGN_ELEMENTS = Object.freeze({
  Aries: "Fire",
  Taurus: "Earth",
  Gemini: "Air",
  Cancer: "Water",
  Leo: "Fire",
  Virgo: "Earth",
  Libra: "Air",
  Scorpio: "Water",
  Sagittarius: "Fire",
  Capricorn: "Earth",
  Aquarius: "Air",
  Pisces: "Water",
});

export const CLASSICAL_SEVEN = Object.freeze([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
]);

const CLASSICAL_SEVEN_SET = new Set(CLASSICAL_SEVEN);
const SOLAR_CONDITION_BODIES = new Set([
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
]);

const CHALDEAN_ORDER = Object.freeze([
  "Mars",
  "Sun",
  "Venus",
  "Mercury",
  "Moon",
  "Saturn",
  "Jupiter",
]);

const CAZIMI_MAX_DEG = 17.0 / 60.0;
const COMBUST_MAX_DEG = 8.5;
const UNDER_BEAMS_MAX_DEG = 15.0;

/**
 * Egyptian Bounds (Terms) — Valens *Anthologies* I.3 / Ptolemy *Tetrabiblos* I.21.
 * Each sign holds 5 contiguous `[startDeg, endDeg, ruler]` intervals covering `[0, 30)`.
 */
export const EGYPTIAN_BOUNDS = deepFreeze({
  Aries: [
    [0, 6, "Jupiter"],
    [6, 12, "Venus"],
    [12, 20, "Mercury"],
    [20, 25, "Mars"],
    [25, 30, "Saturn"],
  ],
  Taurus: [
    [0, 8, "Venus"],
    [8, 14, "Mercury"],
    [14, 22, "Jupiter"],
    [22, 27, "Saturn"],
    [27, 30, "Mars"],
  ],
  Gemini: [
    [0, 6, "Mercury"],
    [6, 12, "Jupiter"],
    [12, 17, "Venus"],
    [17, 24, "Mars"],
    [24, 30, "Saturn"],
  ],
  Cancer: [
    [0, 7, "Mars"],
    [7, 13, "Venus"],
    [13, 19, "Mercury"],
    [19, 26, "Jupiter"],
    [26, 30, "Saturn"],
  ],
  Leo: [
    [0, 6, "Jupiter"],
    [6, 11, "Venus"],
    [11, 18, "Saturn"],
    [18, 24, "Mercury"],
    [24, 30, "Mars"],
  ],
  Virgo: [
    [0, 7, "Mercury"],
    [7, 17, "Venus"],
    [17, 21, "Jupiter"],
    [21, 28, "Mars"],
    [28, 30, "Saturn"],
  ],
  Libra: [
    [0, 6, "Saturn"],
    [6, 14, "Mercury"],
    [14, 21, "Jupiter"],
    [21, 28, "Venus"],
    [28, 30, "Mars"],
  ],
  Scorpio: [
    [0, 7, "Mars"],
    [7, 11, "Venus"],
    [11, 19, "Mercury"],
    [19, 24, "Jupiter"],
    [24, 30, "Saturn"],
  ],
  Sagittarius: [
    [0, 12, "Jupiter"],
    [12, 17, "Venus"],
    [17, 21, "Mercury"],
    [21, 26, "Saturn"],
    [26, 30, "Mars"],
  ],
  Capricorn: [
    [0, 7, "Mercury"],
    [7, 14, "Jupiter"],
    [14, 22, "Venus"],
    [22, 26, "Saturn"],
    [26, 30, "Mars"],
  ],
  Aquarius: [
    [0, 7, "Mercury"],
    [7, 13, "Venus"],
    [13, 20, "Jupiter"],
    [20, 25, "Mars"],
    [25, 30, "Saturn"],
  ],
  Pisces: [
    [0, 12, "Venus"],
    [12, 16, "Jupiter"],
    [16, 19, "Mercury"],
    [19, 28, "Mars"],
    [28, 30, "Saturn"],
  ],
});

/**
 * Dorothean Triplicity rulers by element (day, night, participating).
 */
export const DOROTHEAN_TRIPLICITY = deepFreeze({
  Fire: { day: "Sun", night: "Jupiter", participating: "Saturn" },
  Earth: { day: "Venus", night: "Moon", participating: "Mars" },
  Air: { day: "Saturn", night: "Mercury", participating: "Jupiter" },
  Water: { day: "Venus", night: "Mars", participating: "Moon" },
});

function buildChaldeanFaces() {
  const faces = {};
  for (let s = 0; s < SIGN_ORDER.length; s++) {
    const sign = SIGN_ORDER[s];
    const entries = [];
    for (let d = 0; d < 3; d++) {
      const ruler = CHALDEAN_ORDER[(s * 3 + d) % CHALDEAN_ORDER.length];
      entries.push([d * 10, (d + 1) * 10, ruler]);
    }
    faces[sign] = entries;
  }
  return faces;
}

/**
 * Chaldean Decans / Faces — 12 signs x 3 ten-degree faces cycling in
 * descending Chaldean planetary order starting with Mars at 0° Aries.
 */
export const CHALDEAN_FACES = deepFreeze(buildChaldeanFaces());

/**
 * Classical Domicile rulerships (7 visible planets).
 */
export const CLASSICAL_DOMICILE = deepFreeze({
  Aries: "Mars",
  Taurus: "Venus",
  Gemini: "Mercury",
  Cancer: "Moon",
  Leo: "Sun",
  Virgo: "Mercury",
  Libra: "Venus",
  Scorpio: "Mars",
  Sagittarius: "Jupiter",
  Capricorn: "Saturn",
  Aquarius: "Saturn",
  Pisces: "Jupiter",
});

/**
 * Classical Exaltation signs and traditional exaltation degrees.
 */
export const CLASSICAL_EXALTATION = deepFreeze({
  Aries: { ruler: "Sun", degree: 19 },
  Taurus: { ruler: "Moon", degree: 3 },
  Cancer: { ruler: "Jupiter", degree: 15 },
  Virgo: { ruler: "Mercury", degree: 15 },
  Libra: { ruler: "Saturn", degree: 21 },
  Capricorn: { ruler: "Mars", degree: 28 },
  Pisces: { ruler: "Venus", degree: 27 },
});

function buildOppositeSignMap(map) {
  const out = {};
  for (const sign of Object.keys(map)) {
    const oppIdx = (SIGN_ORDER.indexOf(sign) + 6) % 12;
    const oppSign = SIGN_ORDER[oppIdx];
    const val = map[sign];
    out[oppSign] =
      val && typeof val === "object" ? { ruler: val.ruler, degree: val.degree } : val;
  }
  return out;
}

/**
 * Classical Detriment signs (exact opposite of `CLASSICAL_DOMICILE`).
 */
export const CLASSICAL_DETRIMENT = deepFreeze(
  buildOppositeSignMap(CLASSICAL_DOMICILE)
);

/**
 * Classical Fall signs and opposite degrees (exact opposite of `CLASSICAL_EXALTATION`).
 */
export const CLASSICAL_FALL = deepFreeze(
  buildOppositeSignMap(CLASSICAL_EXALTATION)
);

/**
 * Classical Whole-Sign House Joys of the seven visible planets.
 */
export const PLANETARY_JOYS = deepFreeze({
  Mercury: 1,
  Moon: 3,
  Venus: 5,
  Mars: 6,
  Sun: 9,
  Jupiter: 11,
  Saturn: 12,
});

function makePassage(id, citationId, source, passage, ruleSummary) {
  return {
    id,
    citationId,
    source,
    passage,
    ruleSummary,
    openAccessUrl: getCitationById(citationId)?.openAccessUrl ?? null,
  };
}

/**
 * Verifiable Book/Chapter primary-source passage citations backing Pathfindr's
 * astronomical benchmarks and classical interpretive rules.
 * `openAccessUrl` resolves directly from `astro-citations.js`.
 */
export const PRIMARY_SOURCE_PASSAGES = deepFreeze({
  profections: makePassage(
    "profections",
    "valens_anthologies",
    "Vettius Valens, Anthologies",
    "Book IV, Ch. 11",
    "Annual profections advance one Whole-Sign house per completed year of life from the Ascendant sign (age mod 12 + 1), activating that sign's classical domicile ruler as the Year Lord."
  ),
  mutual_reception: makePassage(
    "mutual_reception",
    "lilly_christian_astrology",
    "William Lilly, Christian Astrology (1647)",
    "Book I, Ch. 19",
    "Reception occurs when one planet occupies a sign of another's essential dignity; mutual reception arises when two classical planets occupy each other's domicile or exaltation signs simultaneously."
  ),
  cazimi_combust: makePassage(
    "cazimi_combust",
    "lilly_christian_astrology",
    "William Lilly, Christian Astrology (1647)",
    "Book I, Ch. 18",
    "Classical solar-proximity thresholds for the five non-luminary visible planets: Cazimi within 17 arcminutes (<= 17'/60°), Combust within 8°30', and Under the Beams within 15° of the Sun."
  ),
  essential_dignity: makePassage(
    "essential_dignity",
    "lilly_christian_astrology",
    "Claudius Ptolemy, Tetrabiblos I.17–21 & William Lilly, Christian Astrology (1647)",
    "Tetrabiblos I.17–21; Christian Astrology Book I, Ch. 19",
    "Weighted essential dignity scoring across the five positive dignities (domicile +5, exaltation +4, sect-appropriate triplicity +3, Egyptian bound +2, Chaldean face +1) and two debilities (detriment -5, fall -4)."
  ),
  planetary_joys: makePassage(
    "planetary_joys",
    "valens_anthologies",
    "Vettius Valens, Anthologies",
    "Book I–II",
    "Each of the seven classical planets rejoices in one designated Whole-Sign house counted from the Ascendant: Mercury 1st, Moon 3rd, Venus 5th, Mars 6th, Sun 9th, Jupiter 11th, and Saturn 12th."
  ),
  eclipse_nodal_limit: makePassage(
    "eclipse_nodal_limit",
    "meeus_aa",
    "Jean Meeus, Astronomical Algorithms (2nd ed., 1998)",
    "Ch. 54",
    "Solar and lunar eclipses occur only when a New or Full Moon falls within the Sun–Node ecliptic latitude/longitude limit windows around the lunar nodes."
  ),
  lunar_perigee_apogee: makePassage(
    "lunar_perigee_apogee",
    "meeus_aa",
    "Jean Meeus, Astronomical Algorithms (2nd ed., 1998)",
    "Ch. 47 & Ch. 50",
    "ELP-2000/82 periodic distance terms determine lunar geocentric distance, identifying close orbital passages (perigee) and distant passages (apogee) across the anomalistic month."
  ),
  tropical_aspects: makePassage(
    "tropical_aspects",
    "ptolemy_tetrabiblos",
    "Claudius Ptolemy, Tetrabiblos",
    "Book I, Ch. 13",
    "Defines the five classical aspect configurations along the tropical ecliptic circle (conjunction 0°, sextile 60°, square 90°, trine 120°, opposition 180°) valid between planetary bodies and chart angles."
  ),
  whole_sign_houses: makePassage(
    "whole_sign_houses",
    "valens_anthologies",
    "Vettius Valens, Anthologies",
    "Book I–II",
    "Assigns the entire rising zodiac sign to the 1st house, with each subsequent sign in zodiacal order forming Houses 2 through 12; requires a verified birth time and Ascendant."
  ),
  sect: makePassage(
    "sect",
    "dorotheus_carmen",
    "Dorotheus of Sidon, Carmen Astrologicum & Vettius Valens, Anthologies",
    "Carmen I.1; Anthologies Book III",
    "Distinguishes diurnal charts (Sun above the horizon) from nocturnal charts (Sun below the horizon), assigning primary triplicity rulership and planetary sect alignment."
  ),
  retrograde_station: makePassage(
    "retrograde_station",
    "jpl_standish",
    "JPL Standish Keplerian Elements & Claudius Ptolemy, Tetrabiblos",
    "Standish (1992/2006) Table 1; Tetrabiblos I",
    "Apparent retrograde loops and stations occur geometrically from relative Earth–planet orbital motion (Standish Keplerian solver) and are classically interpreted as periods of turning or review."
  ),
  meteor_showers: makePassage(
    "meteor_showers",
    "imo_meteor_showers",
    "International Meteor Organization (IMO), Meteor Shower Calendar",
    "Annual Working List of Visual Meteor Showers",
    "Indexes annual atmospheric meteoroid-stream peaks by Earth's solar longitude, J2000 radiant coordinates, zenithal hourly rates (ZHR), entry speeds, and parent bodies — pure astronomy, not astrology."
  ),
});

function resolveSignPosition(eclLonDeg) {
  const lon = mod360(eclLonDeg);
  if (lon === null) return null;
  const signIndex = Math.floor(lon / 30.0) % 12;
  const degInSign = lon - signIndex * 30.0;
  return {
    lon,
    signIndex,
    sign: SIGN_ORDER[signIndex],
    degInSign: degInSign === 0 ? 0 : degInSign,
  };
}

function jdToCalendarDateUtc(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return null;
  // Standard Meeus Ch. 7 inverse Julian Day -> Gregorian calendar date
  const shifted = jd + 0.5;
  const z = Math.floor(shifted);
  const f = shifted - z;
  let a = z;
  if (z >= 2299161) {
    const alpha = Math.floor((z - 1867216.25) / 36524.25);
    a = z + 1 + alpha - Math.floor(alpha / 4);
  }
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const day = b - d - Math.floor(30.6001 * e) + f;
  const month = e < 14 ? e - 1 : e - 13;
  const year = month > 2 ? c - 4716 : c - 4715;
  return {
    year,
    month,
    day: Math.floor(day),
  };
}

function isProlepticGregorianLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInCalendarMonth(year, month) {
  if (month === 2) return isProlepticGregorianLeapYear(year) ? 29 : 28;
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30;
  return 31;
}

function parseIsoDateString(dateStr) {
  if (typeof dateStr !== "string") return null;
  const m = /^(-?\d{1,4})-(\d{1,2})-(\d{1,2})$/.exec(dateStr.trim());
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInCalendarMonth(year, month)
  ) {
    return null;
  }
  return { year, month, day };
}

function resolveRisingSignIndex(risingSign) {
  if (!risingSign) return null;
  if (typeof risingSign === "string") {
    const idx = SIGN_ORDER.indexOf(risingSign.trim());
    return idx >= 0 ? idx : null;
  }
  if (typeof risingSign === "object") {
    const idxNum = toFiniteNumberOrNull(risingSign.index);
    if (idxNum !== null && Number.isInteger(idxNum) && idxNum >= 0 && idxNum < 12) {
      return idxNum;
    }
    if (typeof risingSign.name === "string") {
      const idx = SIGN_ORDER.indexOf(risingSign.name.trim());
      return idx >= 0 ? idx : null;
    }
  }
  return null;
}

/**
 * Retrieve a frozen primary-source passage by ID, or `null` if unknown/invalid.
 * Safe against prototype-key collisions.
 */
export function getPrimarySourcePassage(passageId) {
  if (typeof passageId !== "string") return null;
  const key = passageId.trim();
  if (key === "") return null;
  return Object.prototype.hasOwnProperty.call(PRIMARY_SOURCE_PASSAGES, key)
    ? PRIMARY_SOURCE_PASSAGES[key]
    : null;
}

/**
 * Resolve an array of passage IDs into deduplicated frozen passage objects.
 * Never throws; drops unknown or non-string entries while preserving order.
 */
export function resolvePrimaryPassages(ids) {
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  const resolved = [];
  for (const rawId of ids) {
    const entry = getPrimarySourcePassage(rawId);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      resolved.push(entry);
    }
  }
  return resolved;
}

/**
 * Determine the Egyptian Bound (Term) ruler for a tropical ecliptic longitude.
 */
export function getBoundRuler(eclLonDeg) {
  const pos = resolveSignPosition(eclLonDeg);
  if (!pos) return null;
  const bounds = EGYPTIAN_BOUNDS[pos.sign];
  for (const [startDeg, endDeg, ruler] of bounds) {
    if (pos.degInSign >= startDeg && pos.degInSign < endDeg) {
      return {
        sign: pos.sign,
        degInSign: pos.degInSign,
        startDeg,
        endDeg,
        ruler,
      };
    }
  }
  // Floating-point edge fallback strictly at upper boundary of Pisces/sign
  const [startDeg, endDeg, ruler] = bounds[bounds.length - 1];
  return {
    sign: pos.sign,
    degInSign: pos.degInSign,
    startDeg,
    endDeg,
    ruler,
  };
}

/**
 * Determine the Chaldean Face (Decan) ruler for a tropical ecliptic longitude.
 */
export function getFaceRuler(eclLonDeg) {
  const pos = resolveSignPosition(eclLonDeg);
  if (!pos) return null;
  const decanIndex = Math.min(2, Math.floor(pos.degInSign / 10.0));
  const [startDeg, endDeg, ruler] = CHALDEAN_FACES[pos.sign][decanIndex];
  return {
    sign: pos.sign,
    decanIndex,
    startDeg,
    endDeg,
    ruler,
  };
}

/**
 * Retrieve Dorothean triplicity rulers for a tropical zodiac sign name.
 */
export function getTriplicityRulers(signName) {
  if (typeof signName !== "string") return null;
  const key = signName.trim();
  if (!Object.prototype.hasOwnProperty.call(SIGN_ELEMENTS, key)) {
    return null;
  }
  const element = SIGN_ELEMENTS[key];
  const rulers = DOROTHEAN_TRIPLICITY[element];
  return {
    element,
    day: rulers.day,
    night: rulers.night,
    participating: rulers.participating,
  };
}

/**
 * Evaluate classical solar-proximity condition (Cazimi, Combust, Under the Beams,
 * Free of Beams) for the five non-luminary classical planets.
 * Optional `planetLatDeg` (or `{ planetLatDeg, sepDeg }`) prevents false Cazimi
 * when a planet's ecliptic latitude places it outside the actual solar disk (>0.28°,
 * ~16.8' solar semi-diameter).
 */
export function evaluateSolarCondition(bodyName, planetLonDeg, sunLonDeg, planetLatDeg = null) {
  if (typeof bodyName !== "string" || !SOLAR_CONDITION_BODIES.has(bodyName)) {
    return null;
  }
  const sunDeltaDeg = computeEclipticDeltaDeg(planetLonDeg, sunLonDeg);
  if (sunDeltaDeg === null) return null;

  const optLat =
    planetLatDeg !== null && typeof planetLatDeg === "object"
      ? toFiniteNumberOrNull(planetLatDeg.planetLatDeg ?? planetLatDeg.eclLatDeg)
      : toFiniteNumberOrNull(planetLatDeg);
  const optSep =
    planetLatDeg !== null && typeof planetLatDeg === "object"
      ? toFiniteNumberOrNull(planetLatDeg.sepDeg)
      : null;

  let state;
  let label;
  let note;
  if (sunDeltaDeg <= CAZIMI_MAX_DEG) {
    const outOfSolarDisk =
      (optLat !== null && Math.abs(optLat) > 0.28) ||
      (optSep !== null && optSep > 0.28);
    if (outOfSolarDisk) {
      state = "Combust";
      const latSuffix = optLat !== null
        ? `, ${Math.abs(optLat).toFixed(2)}\u00b0 ecl. lat`
        : `, ${optSep.toFixed(2)}\u00b0 sep`;
      label = `${bodyName} Combust (${(sunDeltaDeg * 60.0).toFixed(1)}' lon${latSuffix} from Sun)`;
      note =
        "Within 17 arcminutes in ecliptic longitude, but ecliptic latitude (>0.28\u00b0 solar semi-diameter) places the planet outside the solar disk; classically treated as Combust rather than Cazimi.";
    } else {
      state = "Cazimi";
      label = `${bodyName} Cazimi (${(sunDeltaDeg * 60.0).toFixed(1)}' from Sun)`;
      note =
        "Classical tradition treats a planet within 17 arcminutes of the solar center as protected and strengthened in the heart of the Sun.";
    }
  } else if (sunDeltaDeg <= COMBUST_MAX_DEG) {
    state = "Combust";
    label = `${bodyName} Combust (${sunDeltaDeg.toFixed(2)}\u00b0 from Sun)`;
    note =
      "Within 8\u00b030' of the Sun; classically overwhelmed by solar glare and obscured from direct visibility.";
  } else if (sunDeltaDeg <= UNDER_BEAMS_MAX_DEG) {
    state = "Under the Beams";
    label = `${bodyName} Under the Beams (${sunDeltaDeg.toFixed(2)}\u00b0 from Sun)`;
    note =
      "Between 8\u00b030' and 15\u00b0 from the Sun; partially hidden within the solar rays during heliacal transition.";
  } else {
    state = "Free of Beams";
    label = `${bodyName} Free of Beams (${sunDeltaDeg.toFixed(2)}\u00b0 from Sun)`;
    note =
      "More than 15\u00b0 from the Sun; unobstructed by solar glare and clear of classical combustion limits.";
  }

  return {
    state,
    sunDeltaDeg,
    isNotable: state !== "Free of Beams",
    label,
    note,
    passageId: "cazimi_combust",
    citations: ["lilly_christian_astrology", "ptolemy_tetrabiblos"],
  };
}

/**
 * Evaluate Lilly's weighted essential dignity score for one of the seven classical
 * planets at a finite tropical ecliptic longitude.
 * Triplicity (+3) is awarded ONLY when `chartSect` is `"day"` or `"night"`.
 */
export function evaluateClassicalDignity(bodyName, eclLonDeg, chartSect = "unknown") {
  if (typeof bodyName !== "string" || !CLASSICAL_SEVEN_SET.has(bodyName)) {
    return null;
  }
  const pos = resolveSignPosition(eclLonDeg);
  if (!pos) return null;

  const { sign, degInSign } = pos;
  const domicileRuler = CLASSICAL_DOMICILE[sign];
  const exaltInfo = CLASSICAL_EXALTATION[sign] ?? null;
  const detrimentBody = CLASSICAL_DETRIMENT[sign];
  const fallInfo = CLASSICAL_FALL[sign] ?? null;
  const boundInfo = getBoundRuler(pos.lon);
  const faceInfo = getFaceRuler(pos.lon);
  const tripInfo = getTriplicityRulers(sign);
  const sectUsed = chartSect === "day" || chartSect === "night";

  let score = 0;
  let positiveCount = 0;
  let negativeCount = 0;
  const components = [];

  const hasDomicile = domicileRuler === bodyName;
  const hasExaltation = exaltInfo?.ruler === bodyName;
  const hasTriplicity = sectUsed && tripInfo?.[chartSect] === bodyName;
  const sectDependentTriplicity =
    !sectUsed && Boolean(tripInfo && (tripInfo.day === bodyName || tripInfo.night === bodyName));
  const hasBound = boundInfo?.ruler === bodyName;
  const hasFace = faceInfo?.ruler === bodyName;
  const hasDetriment = detrimentBody === bodyName;
  const hasFall = fallInfo?.ruler === bodyName;

  if (hasDomicile) {
    score += 5;
    positiveCount += 1;
    components.push({ kind: "domicile", label: "Domicile", points: 5 });
  }
  if (hasExaltation) {
    score += 4;
    positiveCount += 1;
    components.push({ kind: "exaltation", label: "Exaltation", points: 4 });
  }
  if (hasTriplicity) {
    score += 3;
    positiveCount += 1;
    components.push({
      kind: "triplicity",
      label: `Triplicity (${chartSect})`,
      points: 3,
    });
  }
  if (hasBound) {
    score += 2;
    positiveCount += 1;
    components.push({ kind: "bound", label: "Egyptian Bound", points: 2 });
  }
  if (hasFace) {
    score += 1;
    positiveCount += 1;
    components.push({ kind: "face", label: "Chaldean Face", points: 1 });
  }
  if (hasDetriment) {
    score -= 5;
    negativeCount += 1;
    components.push({ kind: "detriment", label: "Detriment", points: -5 });
  }
  if (hasFall) {
    score -= 4;
    negativeCount += 1;
    components.push({ kind: "fall", label: "Fall", points: -4 });
  }

  let primaryStatus;
  if (hasDomicile && hasExaltation) {
    primaryStatus = "Domicile & Exaltation";
  } else if (hasDomicile) {
    primaryStatus = "Domicile";
  } else if (hasExaltation) {
    primaryStatus = "Exaltation";
  } else if (hasDetriment && hasFall) {
    primaryStatus = "Detriment & Fall";
  } else if (hasDetriment) {
    primaryStatus = "Detriment";
  } else if (hasFall) {
    primaryStatus = "Fall";
  } else if (hasTriplicity) {
    primaryStatus = "Triplicity";
  } else if (hasBound) {
    primaryStatus = "Bound";
  } else if (hasFace) {
    primaryStatus = "Face";
  } else if (sectDependentTriplicity) {
    primaryStatus = "Triplicity (Sect Unknown)";
  } else {
    primaryStatus = "Peregrine";
  }

  return {
    system: "classical_hellenistic",
    body: bodyName,
    sign,
    degInSign,
    domicileRuler,
    boundRuler: boundInfo.ruler,
    faceRuler: faceInfo.ruler,
    score,
    components,
    primaryStatus,
    isPeregrine: positiveCount === 0 && !sectDependentTriplicity,
    sectDependentTriplicity,
    sectUsed,
    passageId: "essential_dignity",
    citations: [
      "lilly_christian_astrology",
      "ptolemy_tetrabiblos",
      "valens_anthologies",
      "george_ancient_astrology",
    ],
  };
}

/**
 * Detect classical Domicile or Exaltation Mutual Reception between two distinct
 * planets of the classical seven.
 */
export function detectMutualReception(bodyA, lonA, bodyB, lonB) {
  const citations = ["lilly_christian_astrology", "george_ancient_astrology"];
  const posA = resolveSignPosition(lonA);
  const posB = resolveSignPosition(lonB);
  const validBodies =
    typeof bodyA === "string" &&
    typeof bodyB === "string" &&
    CLASSICAL_SEVEN_SET.has(bodyA) &&
    CLASSICAL_SEVEN_SET.has(bodyB) &&
    bodyA !== bodyB;

  if (!validBodies || !posA || !posB) {
    return {
      active: false,
      kind: null,
      bodyA: typeof bodyA === "string" ? bodyA : null,
      signA: posA?.sign ?? null,
      bodyB: typeof bodyB === "string" ? bodyB : null,
      signB: posB?.sign ?? null,
      label: null,
      note: null,
      passageId: "mutual_reception",
      citations,
    };
  }

  const domicileSwap =
    CLASSICAL_DOMICILE[posA.sign] === bodyB &&
    CLASSICAL_DOMICILE[posB.sign] === bodyA;
  const exaltSwap =
    CLASSICAL_EXALTATION[posA.sign]?.ruler === bodyB &&
    CLASSICAL_EXALTATION[posB.sign]?.ruler === bodyA;

  if (domicileSwap) {
    return {
      active: true,
      kind: "domicile",
      bodyA,
      signA: posA.sign,
      bodyB,
      signB: posB.sign,
      label: `Domicile Mutual Reception (${bodyA} in ${posA.sign} \u2194 ${bodyB} in ${posB.sign})`,
      note: `${bodyA} and ${bodyB} occupy each other's classical domicile signs, traditionally enabling mutual support and cooperation across both placements.`,
      passageId: "mutual_reception",
      citations,
    };
  }

  if (exaltSwap) {
    return {
      active: true,
      kind: "exaltation",
      bodyA,
      signA: posA.sign,
      bodyB,
      signB: posB.sign,
      label: `Exaltation Mutual Reception (${bodyA} in ${posA.sign} \u2194 ${bodyB} in ${posB.sign})`,
      note: `${bodyA} and ${bodyB} occupy each other's classical exaltation signs, traditionally signifying elevated mutual aid and recognition.`,
      passageId: "mutual_reception",
      citations,
    };
  }

  return {
    active: false,
    kind: null,
    bodyA,
    signA: posA.sign,
    bodyB,
    signB: posB.sign,
    label: null,
    note: null,
    passageId: "mutual_reception",
    citations,
  };
}

/**
 * Check whether a classical planet sits in its traditional Whole-Sign House of Joy.
 * Returns `null` when birth time is unknown or inputs fail strict validation.
 */
export function checkPlanetaryJoy(bodyName, houseNum, timeUnknown = false) {
  if (timeUnknown === true) return null;
  if (
    typeof bodyName !== "string" ||
    !Object.prototype.hasOwnProperty.call(PLANETARY_JOYS, bodyName)
  ) {
    return null;
  }
  const n = toFiniteNumberOrNull(houseNum);
  if (n === null || !Number.isInteger(n) || n < 1 || n > 12) {
    return null;
  }
  const joyHouse = PLANETARY_JOYS[bodyName];
  const inJoy = n === joyHouse;
  return {
    inJoy,
    body: bodyName,
    house: n,
    joyHouse,
    note: inJoy
      ? `${bodyName} occupies House ${n}, its classical Hellenistic House of Joy.`
      : `${bodyName} is in House ${n}; its classical House of Joy is House ${joyHouse}.`,
    passageId: "planetary_joys",
    citations: ["valens_anthologies", "brennan_hellenistic"],
  };
}

/**
 * Compute Hellenistic Annual Profection (Whole-Sign house & Year Lord) for a
 * verified timed natal chart and target UTC Julian Day (or optional local date /
 * timezone offset so birthday rollovers follow local civil dates).
 * Never fabricates Rising/house profections when birth time is unknown.
 */
export function computeAnnualProfection(natalChart, targetJdUtc, options = null) {
  const unavailableCitations = ["valens_anthologies", "brennan_hellenistic"];
  const isTimeUnknown =
    !natalChart ||
    natalChart.timeUnknown === true ||
    natalChart.profile?.timeUnknown === true ||
    !natalChart.risingSign;

  if (isTimeUnknown) {
    return {
      available: false,
      reason: "Annual Profections require a verified Rising sign (birth time unknown).",
      age: null,
      profectedHouse: null,
      profectedSign: null,
      yearLord: null,
      passageId: "profections",
      citations: unavailableCitations,
    };
  }

  const risingIdx = resolveRisingSignIndex(natalChart.risingSign);
  if (risingIdx === null) {
    return {
      available: false,
      reason: "Annual Profections require a valid tropical Rising sign.",
      age: null,
      profectedHouse: null,
      profectedSign: null,
      yearLord: null,
      passageId: "profections",
      citations: unavailableCitations,
    };
  }

  const optObj = options !== null && typeof options === "object" ? options : null;
  const optLocalDateStr = optObj && typeof optObj.targetLocalDateStr === "string"
    ? optObj.targetLocalDateStr
    : null;
  const optTzOffsetMin = optObj
    ? toFiniteNumberOrNull(optObj.tzOffsetMin)
    : toFiniteNumberOrNull(options);
  const safeTargetJdUtc = toFiniteNumberOrNull(targetJdUtc);

  let targetDate = optLocalDateStr ? parseIsoDateString(optLocalDateStr) : null;
  if (!targetDate && safeTargetJdUtc !== null) {
    const shiftedJd = optTzOffsetMin !== null
      ? safeTargetJdUtc + optTzOffsetMin / 1440.0
      : safeTargetJdUtc;
    targetDate = jdToCalendarDateUtc(shiftedJd);
  }
  if (!targetDate) {
    return {
      available: false,
      reason: "Annual Profections require a finite target Julian Date.",
      age: null,
      profectedHouse: null,
      profectedSign: null,
      yearLord: null,
      passageId: "profections",
      citations: unavailableCitations,
    };
  }

  const birthDate =
    parseIsoDateString(natalChart.profile?.dateStr) ??
    jdToCalendarDateUtc(natalChart.timeState?.jdUtc);
  if (!birthDate) {
    return {
      available: false,
      reason: "Annual Profections require a valid birth calendar date.",
      age: null,
      profectedHouse: null,
      profectedSign: null,
      yearLord: null,
      passageId: "profections",
      citations: unavailableCitations,
    };
  }

  const beforeBirthday =
    targetDate.month < birthDate.month ||
    (targetDate.month === birthDate.month && targetDate.day < birthDate.day);
  const age = targetDate.year - birthDate.year - (beforeBirthday ? 1 : 0);

  if (age < 0) {
    return {
      available: false,
      reason: "Target date precedes the natal birth date.",
      age: null,
      profectedHouse: null,
      profectedSign: null,
      yearLord: null,
      passageId: "profections",
      citations: unavailableCitations,
    };
  }

  const profectedHouse = (age % 12) + 1;
  const profectedSignIndex = (risingIdx + (age % 12)) % 12;
  const profectedSign = SIGN_ORDER[profectedSignIndex];
  const yearLord = CLASSICAL_DOMICILE[profectedSign];

  return {
    available: true,
    age,
    profectedHouse,
    profectedSign,
    profectedSignIndex,
    yearLord,
    summary: `Age ${age} activates Whole-Sign House ${profectedHouse} (${profectedSign}), making ${yearLord} the classical Year Lord.`,
    passageId: "profections",
    citations: ["valens_anthologies", "dorotheus_carmen", "brennan_hellenistic"],
  };
}
