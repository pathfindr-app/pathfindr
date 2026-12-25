/**
 * Map of the Heavens — 5-Tier Deterministic Truth Engine & Precession Reconciler
 * ==============================================================================
 * Pure browser/Node ES module (zero DOM dependencies).
 *
 * Implements the 5-Tier Truth Pipeline strictly obeying `heavens/AGENTS.md`
 * and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md` (Laws 1–4):
 *
 *   - Tier 1 (Ephemeris): Verified JPL/Meeus analytical positions for natal & live
 *     sky via `computeBirthChart`, `computeSkyState`, `computePluto`, `computeLunarNodes`.
 *   - Tier 2 (Precession Reconciler & Horizon Projection): `reconcileTropicalAndIau`
 *     cleanly separates the 30° seasonal Tropical zodiac wedge from the true J2000
 *     IAU star constellation boundary (`findIauConstellationForJ2000Vec`), and
 *     projects live bodies into observer Alt/Az & stereographic disc `(u, v, r)`.
 *   - Tier 3 (Canonical Consensus): Attaches canonical body/sign/aspect/house/element/
 *     retrograde meanings & Applying/Separating directionality from
 *     `heavens/src/data/astro-consensus-matrix.js`.
 *   - Tier 4 (Claim Auditor): `auditTruthClaims` validates structured claims and copy
 *     against the verified `truthSnapshot` (sign/degree accuracy, Noon Chart honesty,
 *     precession honesty, Law 3 separation, PII leakage, null-to-zero artifacts).
 *   - Tier 5 (Fail-Closed Veto): `enforceTruthVeto` issues a hard `VETO` on any
 *     blocking factual defect.
 */

import { ENTITY_SLOTS } from "../contracts.js";
import {
  DEFAULT_BIRTH_PROFILE,
  ZODIAC_SIGNS,
  computeBirthChart,
  lonToTropicalSignParts,
} from "./astrology.js";
import {
  ASTROLOGICAL_BODY_NAMES,
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  evaluateCompassMeasurement,
  findCompassAspectForDelta,
  findIauConstellationForJ2000Vec,
  j2000VecToEquatorial,
  mod360 as strictMod360,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "./compass-engine.js";
import {
  altAzToDisc,
  computeLunarNodes,
  computePluto,
  computeSkyState,
  computeSolarSystem,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
} from "./ephemeris.js";
import {
  CONSENSUS_ASPECTS,
  CONSENSUS_BODIES,
  CONSENSUS_ELEMENTS,
  CONSENSUS_HOUSES,
  CONSENSUS_RETROGRADE,
  CONSENSUS_SIGNS,
  buildSkyFormulaBreakdown,
  computeAspectDirectionality,
  getPlanetaryFluency,
} from "../data/astro-consensus-matrix.js";

export const TRUTH_ENGINE_VERSION = "1.0.0";

const J2000_JD = 2451545.0;
const INNER_RX_SET = new Set(CONSENSUS_RETROGRADE.innerPlanets.planets);
const OUTER_RX_SET = new Set(CONSENSUS_RETROGRADE.outerPlanets.planets);

const TIME_DEPENDENT_ANGLES = new Set([
  "Ascendant",
  "Descendant",
  "Midheaven",
  "IC",
]);

const BODY_ALIAS_MAP = Object.freeze({
  sun: "Sun",
  moon: "Moon",
  mercury: "Mercury",
  venus: "Venus",
  mars: "Mars",
  jupiter: "Jupiter",
  saturn: "Saturn",
  uranus: "Uranus",
  neptune: "Neptune",
  pluto: "Pluto",
  ascendant: "Ascendant",
  asc: "Ascendant",
  rising: "Ascendant",
  descendant: "Descendant",
  dsc: "Descendant",
  midheaven: "Midheaven",
  mc: "Midheaven",
  ic: "IC",
  "imum coeli": "IC",
  imumcoeli: "IC",
  "north node": "North Node",
  northnode: "North Node",
  "true node": "North Node",
  "south node": "South Node",
  southnode: "South Node",
});

const SIGN_BY_LOWER = Object.freeze(
  Object.fromEntries(ZODIAC_SIGNS.map((s) => [s.name.toLowerCase(), s]))
);

const SIGN_NAMES_PATTERN = ZODIAC_SIGNS.map((s) => s.name).join("|");
const DEG_OPT_PATTERN = "(?:\\d{1,2}(?:\\.\\d+)?\\u00b0?(?:\\s*\\d{1,2}')?\\s*)?";
const RISING_ASSERTION_RE = new RegExp(
  `(?:\\b(?:${SIGN_NAMES_PATTERN})\\s+(?:Rising|Ascendant|Midheaven|Descendant)\\b` +
    `|\\b(?:Rising|Ascendant|Midheaven|Descendant)\\s*(?:[:\\-\\u2013\\u2014]|(?:sign\\s+(?:is|in)|is\\s+in|is|in|at))\\s*${DEG_OPT_PATTERN}(?:${SIGN_NAMES_PATTERN})\\b` +
    `|\\b(?:ASC|MC|DSC|IC)\\s*(?:[:\\-\\u2013\\u2014]|(?:in|at))?\\s+${DEG_OPT_PATTERN}(?:${SIGN_NAMES_PATTERN})\\b` +
    `|\\b(?:ASC|MC|DSC|IC)\\s*[:\\-\\u2013\\u2014]\\s*${DEG_OPT_PATTERN}(?:${SIGN_NAMES_PATTERN})\\b)`,
  "i"
);
const HOUSE_ASSERTION_RE =
  /\b(?:House\s+(?:1[0-2]|[1-9])\b|(?:1st|2nd|3rd|[4-9]th|1[0-2]th)\s+House\b)/i;

// All 76 non-zodiac IAU constellations from heavens/data/sky_meta.json (plus ASCII Bootes)
// and 31 major bright fixed stars/asterisms (Law 1 & Law 3).
const NON_ZODIAC_IAU_AND_STARS = Object.freeze([
  // 76 non-zodiac IAU constellations from sky_meta.json
  "Andromeda", "Antlia", "Apus", "Aquila", "Ara", "Auriga", "Boötes", "Bootes",
  "Caelum", "Camelopardalis", "Canes Venatici", "Canis Major", "Canis Minor",
  "Carina", "Cassiopeia", "Centaurus", "Cepheus", "Cetus", "Chamaeleon",
  "Circinus", "Columba", "Coma Berenices", "Corona Australis", "Corona Borealis",
  "Corvus", "Crater", "Crux", "Cygnus", "Delphinus", "Dorado", "Draco",
  "Equuleus", "Eridanus", "Fornax", "Grus", "Hercules", "Horologium", "Hydra",
  "Hydrus", "Indus", "Lacerta", "Leo Minor", "Lepus", "Lupus", "Lynx", "Lyra",
  "Mensa", "Microscopium", "Monoceros", "Musca", "Norma", "Octans", "Ophiuchus",
  "Orion", "Pavo", "Pegasus", "Perseus", "Phoenix", "Pictor", "Piscis Austrinus",
  "Puppis", "Pyxis", "Reticulum", "Sagitta", "Sculptor", "Scutum", "Serpens",
  "Sextans", "Telescopium", "Triangulum", "Triangulum Australe", "Tucana",
  "Ursa Major", "Ursa Minor", "Vela", "Volans", "Vulpecula",
  // 31 major bright fixed stars & asterisms
  "Sirius", "Betelgeuse", "Rigel", "Polaris", "Antares", "Vega", "Regulus",
  "Aldebaran", "Spica", "Arcturus", "Procyon", "Canopus", "Altair", "Fomalhaut",
  "Capella", "Pollux", "Castor", "Deneb", "Achernar", "Hadar", "Acrux",
  "Mimosa", "Bellatrix", "Elnath", "Alnilam", "Alnitak", "Mintaka", "Alpheratz",
  "Mirach", "Algol", "Pleiades",
]);

const NON_ZODIAC_CONSTELLATION_NAMES_RE = new RegExp(
  `\\b(${[...NON_ZODIAC_IAU_AND_STARS]
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/\s+/g, "\\s+"))
    .join("|")})\\b`,
  "i"
);

const ASPECT_WORDS_RE =
  /\b(Conjunction|Sextile|Square|Trine|Opposition|Semi-Sextile|Semi-Square|Quintile|Sesquiquadrate|Quincunx)\b/i;

const NON_ZODIAC_CONSTELLATION_NAMES_GLOBAL_RE = new RegExp(
  `\\b(${[...NON_ZODIAC_IAU_AND_STARS]
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/\s+/g, "\\s+"))
    .join("|")})\\b`,
  "gi"
);

const ASPECT_WORDS_GLOBAL_RE =
  /\b(Conjunction|Sextile|Square|Trine|Opposition|Semi-Sextile|Semi-Square|Quintile|Sesquiquadrate|Quincunx)\b/gi;

const ASTRO_BODY_WORD_RE =
  /\b(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Ascendant|Rising|Midheaven|MC|Descendant|DSC|IC|North\s+Node|South\s+Node)\b/i;

const CLAUSE_SPLIT_RE = /[.!?;]|\b(?:while|whereas|meanwhile|although|though)\b/i;

const SLOW_OUTER_BODIES = new Set(["Saturn", "Uranus", "Neptune", "Pluto"]);

const COPY_SCOPED_NATAL_SIGN_RE = new RegExp(
  `\\b(?:your|my|natal|birth)\\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Ascendant|Rising|Midheaven|MC|Descendant|IC|North\\s+Node|South\\s+Node)\\s+(?:is\\s+|sits\\s+)?in\\s+(${SIGN_NAMES_PATTERN})\\b`,
  "gi"
);

const COPY_SCOPED_LIVE_SIGN_RE = new RegExp(
  `\\b(?:live|transiting|transit|tonight'?s|current)\\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|North\\s+Node|South\\s+Node)\\s+(?:is\\s+|sits\\s+)?in\\s+(${SIGN_NAMES_PATTERN})\\b`,
  "gi"
);

const COPY_BARE_SIGN_RE = new RegExp(
  `\\b(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|North\\s+Node|South\\s+Node)\\s+(?:is\\s+)?in\\s+(${SIGN_NAMES_PATTERN})\\b`,
  "gi"
);

const COPY_SCOPED_NATAL_SIGN_FIRST_RE = new RegExp(
  `\\b(?:your|my|natal|birth)\\s+(${SIGN_NAMES_PATTERN})\\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Ascendant|Rising|Midheaven|MC|Descendant|IC|North\\s+Node|South\\s+Node)\\b`,
  "gi"
);

const COPY_SCOPED_LIVE_SIGN_FIRST_RE = new RegExp(
  `\\b(?:live|transiting|transit|tonight'?s|current)\\s+(${SIGN_NAMES_PATTERN})\\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|North\\s+Node|South\\s+Node)\\b`,
  "gi"
);

const COPY_BARE_SIGN_FIRST_RE = new RegExp(
  `\\b(${SIGN_NAMES_PATTERN})\\s+(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|North\\s+Node|South\\s+Node)\\b`,
  "gi"
);

const COPY_SIGN_EXEMPT_PREFIX_RE =
  /\b(?:your|my|natal|birth|live|transiting|transit|tonight'?s|current|new|full|crescent|gibbous|quarter|eclipse|super|blood|blue|harvest|compare|contrast|versus|vs\.?|same|hypothetically|example|e\.g\.|such\s+as|like|imagine|suppose|if|when|whether|next|upcoming|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|until|through|by|between|around|becomes?|turns?|in\s+\d{4})[\s\u00b7:\-\u2013\u2014]*$/i;

const COPY_SIGN_EXEMPT_SUFFIX_RE = /^\s+(?:would|could|might)\b/i;

const MONTH_NAME_INDEX = Object.freeze({
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
});

const CITED_CALENDAR_DATE_RE =
  /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:(?:st|nd|rd|th)?,?\s*(\d{4}))?\b/gi;

function resolveBirthDateBounds(truthSnapshot) {
  const rawDateStr =
    truthSnapshot?.profile?.dateStr ||
    truthSnapshot?.birthProfile?.dateStr ||
    truthSnapshot?.natalChart?.profile?.dateStr ||
    null;
  if (typeof rawDateStr === "string") {
    const bm = rawDateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (bm) {
      const y = parseInt(bm[1], 10);
      const mo = parseInt(bm[2], 10) - 1;
      const d = parseInt(bm[3], 10);
      if (Number.isFinite(y) && mo >= 0 && mo <= 11 && d >= 1 && d <= 31) {
        return {
          year: y,
          month: mo,
          day: d,
          ms: Date.UTC(y, mo, d, 12, 0, 0),
        };
      }
    }
  }
  const birthJd = toFiniteNumberOrNull(truthSnapshot?.natalChart?.timeState?.jdUtc);
  if (birthJd !== null) {
    const bd = new Date(Math.round((birthJd - 2440587.5) * 86400000.0));
    return {
      year: bd.getUTCFullYear(),
      month: bd.getUTCMonth(),
      day: bd.getUTCDate(),
      ms: bd.getTime(),
    };
  }
  return null;
}

function findDifferentObservationDateSpans(text, truthSnapshot) {
  const spans = [];
  const obsJd = toFiniteNumberOrNull(truthSnapshot?.observation?.jdUtc);
  if (obsJd === null || typeof text !== "string" || !text) return spans;
  const obsDate = new Date(Math.round((obsJd - 2440587.5) * 86400000.0));
  const obsYear = obsDate.getUTCFullYear();
  const obsMs = obsDate.getTime();
  const birthInfo = resolveBirthDateBounds(truthSnapshot);
  for (const m of text.matchAll(CITED_CALENDAR_DATE_RE)) {
    const monIdx = MONTH_NAME_INDEX[m[1].toLowerCase()];
    const dayNum = parseInt(m[2], 10);
    const hasYear = Boolean(m[3]);
    const yrNum = hasYear ? parseInt(m[3], 10) : obsYear;
    if (monIdx === undefined || !Number.isFinite(dayNum) || dayNum < 1 || dayNum > 31) continue;
    const citedMs = Date.UTC(yrNum, monIdx, dayNum, 12, 0, 0);
    const diffObsDays = Math.abs(citedMs - obsMs) / 86400000.0;
    if (diffObsDays <= 2.0) continue;
    // Do not treat the user's own birth date as an external future/past observation date
    if (birthInfo) {
      const diffBirthDays = Math.abs(citedMs - birthInfo.ms) / 86400000.0;
      if (diffBirthDays <= 2.0) continue;
      if (!hasYear && monIdx === birthInfo.month && dayNum === birthInfo.day) {
        const prefix = text.slice(Math.max(0, m.index - 24), m.index);
        if (/\b(?:born|birth(?:day|date)?|natal)\b/i.test(prefix)) continue;
      }
    }
    spans.push({ start: m.index, end: m.index + m[0].length });
  }
  return spans;
}

function textCitesDifferentObservationDate(text, truthSnapshot) {
  return findDifferentObservationDateSpans(text, truthSnapshot).length > 0;
}

/**
 * Determine whether prose copy grammatically attaches an astrological aspect term
 * to a fixed non-zodiac IAU constellation or fixed star (Law 3 violation), while
 * allowing honest compound sentences that mention a sky landmark alongside a real
 * planetary aspect (e.g. "Orion rises in the east while Live Venus forms a Trine to your Natal Sun").
 */
function hasLaw3ConstellationAspectCopy(text) {
  if (typeof text !== "string" || !text) return false;
  if (!NON_ZODIAC_CONSTELLATION_NAMES_RE.test(text) || !ASPECT_WORDS_RE.test(text)) {
    return false;
  }

  const conMatches = [];
  for (const m of text.matchAll(NON_ZODIAC_CONSTELLATION_NAMES_GLOBAL_RE)) {
    conMatches.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }
  const aspMatches = [];
  for (const m of text.matchAll(ASPECT_WORDS_GLOBAL_RE)) {
    aspMatches.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  }

  for (const cm of conMatches) {
    for (const am of aspMatches) {
      if (am.end <= cm.start) {
        // Aspect precedes constellation: e.g. "Square with Puppis", "Conjunction to Sirius"
        const between = text.slice(am.end, cm.start);
        if (CLAUSE_SPLIT_RE.test(between)) continue;
        if (between.length > 40) continue;
        // Direct prepositional link from aspect to constellation/star
        if (
          /^\s*(?:aspect\s+)?(?:to|with|of|against|from|across|into|on|by|involving|linking|connecting)\s+(?:the\s+)?(?:constellation\s+|bright\s+|fixed\s+|star\s+)*$/i.test(
            between
          )
        ) {
          return true;
        }
        // "Trine between Venus and Orion"
        if (/^\s*between\b[^.!?;,]{0,28}\band\s+(?:the\s+)?(?:constellation\s+|star\s+)?$/i.test(between)) {
          return true;
        }
        // Short proximity without an intervening astrological body completing the aspect
        if (between.length <= 28 && !/[,.!?;]/.test(between) && !ASTRO_BODY_WORD_RE.test(between)) {
          return true;
        }
      } else if (cm.end <= am.start) {
        // Constellation precedes aspect: e.g. "Orion forms a Trine", "Orion Square Mars", "Orion and Mars form a Square"
        const between = text.slice(cm.end, am.start);
        if (CLAUSE_SPLIT_RE.test(between)) continue;
        if (between.length > 40) continue;
        if (/[,.!?;]/.test(between)) continue;
        // Direct compound subject: "Orion and Mars form a Square"
        if (
          /^\s*(?:and|with|\u2194|to)\s+(?:live\s+|natal\s+|your\s+)?(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)\b/i.test(
            between
          )
        ) {
          return true;
        }
        // No intervening astrological body taking over as subject of the aspect
        if (!ASTRO_BODY_WORD_RE.test(between)) {
          return true;
        }
      }
    }
  }
  return false;
}

const PRESENT_TIME_ANCHOR_RE =
  /\b(?:tonight(?:'s)?|today(?:'s)?|right\s+now|currently|at\s+this\s+moment|this\s+evening|this\s+morning)\b/i;

const PRESENT_TIME_ANCHOR_GLOBAL_RE =
  /\b(?:tonight(?:'s)?|today(?:'s)?|right\s+now|currently|at\s+this\s+moment|this\s+evening|this\s+morning)\b/gi;

const CLAUSE_BOUNDARY_GLOBAL_RE =
  /[.!?;]|(?:\r?\n)+|,?\s*\b(?:while|whereas|meanwhile|although|though|but)\b/gi;

function extractClauseWindow(text, matchIdx) {
  if (typeof text !== "string" || !text) return { curClause: "", curStart: 0, prevClause: "" };
  const clauses = [];
  let cursor = 0;
  for (const m of text.matchAll(CLAUSE_BOUNDARY_GLOBAL_RE)) {
    const segStart = cursor;
    const segEnd = m.index;
    if (segEnd > segStart && text.slice(segStart, segEnd).trim().length > 0) {
      clauses.push({ start: segStart, end: segEnd, text: text.slice(segStart, segEnd) });
    }
    cursor = m.index + m[0].length;
  }
  if (cursor < text.length && text.slice(cursor).trim().length > 0) {
    clauses.push({ start: cursor, end: text.length, text: text.slice(cursor) });
  }
  if (clauses.length === 0) {
    return { curClause: text, curStart: 0, prevClause: "" };
  }
  let curIdx = clauses.length - 1;
  for (let i = 0; i < clauses.length; i++) {
    if (matchIdx < clauses[i].end) {
      curIdx = i;
      break;
    }
  }
  const cur = clauses[curIdx];
  const prev = curIdx > 0 ? clauses[curIdx - 1] : null;
  return {
    curClause: cur.text,
    curStart: cur.start,
    prevClause: prev ? prev.text : "",
  };
}

function localClauseCitesDifferentDate(text, matchIdx, truthSnapshot) {
  const { curClause, prevClause } = extractClauseWindow(text, matchIdx);
  const diffDateSpans = findDifferentObservationDateSpans(curClause, truthSnapshot);
  const anchorMatches = [...curClause.matchAll(PRESENT_TIME_ANCHOR_GLOBAL_RE)];

  if (diffDateSpans.length > 0) {
    // If an explicit present-tense anchor appears AFTER all cited different dates in this
    // local sub-clause, it overrides the earlier date reference for the governed live claim.
    if (anchorMatches.length > 0) {
      const lastDiffDateEnd = diffDateSpans[diffDateSpans.length - 1].end;
      const lastAnchorStart = anchorMatches[anchorMatches.length - 1].index;
      if (lastAnchorStart >= lastDiffDateEnd) {
        return false;
      }
    }
    return true;
  }

  // Never exempt a local sub-clause governed by an explicit present-tense anchor
  if (anchorMatches.length > 0 || PRESENT_TIME_ANCHOR_RE.test(curClause)) {
    return false;
  }

  if (prevClause && textCitesDifferentObservationDate(prevClause, truthSnapshot)) {
    return true;
  }
  return false;
}

/**
 * Audit explicit planetary sign assertions in prose copy against `truthSnapshot`
 * (`natalByName` / `liveByName`), returning an array of mismatch objects.
 * Supports both `<Body> in <Sign>` and `<Sign> <Body>` orderings, with
 * date-exclusion scoped strictly to the local clause/sentence (and immediate
 * date-introducing lead-in when not overridden by a present-tense anchor)!
 */
function findCopySignMismatches(text, truthSnapshot) {
  const mismatches = [];
  if (typeof text !== "string" || !text || !truthSnapshot) return mismatches;
  const seenSpans = new Set();

  const checkMatch = (rawBody, claimedSign, scope, spanKey, matchIdx) => {
    if (seenSpans.has(spanKey)) return;
    seenSpans.add(spanKey);
    const bodyKey = canonicalBodyName(rawBody);
    if (!bodyKey) return;
    const claimedLower = claimedSign.trim().toLowerCase();

    if (scope === "natal") {
      const actual = truthSnapshot.natalByName?.[bodyKey];
      if (!actual?.tropical?.signName) return;
      if (actual.tropical.signName.toLowerCase() !== claimedLower) {
        mismatches.push({
          scope: "natal",
          body: bodyKey,
          claimedSign,
          expectedSign: actual.tropical.signName,
          degFormatted: actual.tropical.degFormatted,
        });
      }
      return;
    }

    const localCitesOtherDate = localClauseCitesDifferentDate(text, matchIdx, truthSnapshot);

    if (scope === "live") {
      if (localCitesOtherDate) return;
      const actual = truthSnapshot.liveByName?.[bodyKey];
      if (!actual?.tropical?.signName) return;
      if (actual.tropical.signName.toLowerCase() !== claimedLower) {
        mismatches.push({
          scope: "live",
          body: bodyKey,
          claimedSign,
          expectedSign: actual.tropical.signName,
          degFormatted: actual.tropical.degFormatted,
        });
      }
      return;
    }

    // Bare `<Body> (is )?in <Sign>` or `<Sign> <Body>`: passes if it matches EITHER natal OR live snapshot
    if (localCitesOtherDate) return;
    const natalActual = truthSnapshot.natalByName?.[bodyKey];
    const liveActual = truthSnapshot.liveByName?.[bodyKey];
    if (!natalActual && !liveActual) return;
    const matchesNatal = natalActual?.tropical?.signName?.toLowerCase() === claimedLower;
    const matchesLive = liveActual?.tropical?.signName?.toLowerCase() === claimedLower;
    if (!matchesNatal && !matchesLive) {
      const expectedParts = [];
      if (natalActual?.tropical?.signName) expectedParts.push(`Natal ${natalActual.tropical.signName}`);
      if (liveActual?.tropical?.signName) expectedParts.push(`Live ${liveActual.tropical.signName}`);
      mismatches.push({
        scope: "any",
        body: bodyKey,
        claimedSign,
        expectedSign: expectedParts.join(" / "),
        degFormatted: natalActual?.tropical?.degFormatted ?? liveActual?.tropical?.degFormatted ?? "",
      });
    }
  };

  for (const m of text.matchAll(COPY_SCOPED_NATAL_SIGN_RE)) {
    const bodyStart = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    checkMatch(m[1], m[2], "natal", `${bodyStart}:${m[1].toLowerCase()}:${m[2].toLowerCase()}`, m.index);
  }
  for (const m of text.matchAll(COPY_SCOPED_LIVE_SIGN_RE)) {
    const bodyStart = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    checkMatch(m[1], m[2], "live", `${bodyStart}:${m[1].toLowerCase()}:${m[2].toLowerCase()}`, m.index);
  }
  for (const m of text.matchAll(COPY_SCOPED_NATAL_SIGN_FIRST_RE)) {
    const signStart = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    checkMatch(m[2], m[1], "natal", `sf:${signStart}:${m[2].toLowerCase()}:${m[1].toLowerCase()}`, m.index);
  }
  for (const m of text.matchAll(COPY_SCOPED_LIVE_SIGN_FIRST_RE)) {
    const signStart = m.index + m[0].toLowerCase().indexOf(m[1].toLowerCase());
    checkMatch(m[2], m[1], "live", `sf:${signStart}:${m[2].toLowerCase()}:${m[1].toLowerCase()}`, m.index);
  }
  for (const m of text.matchAll(COPY_BARE_SIGN_RE)) {
    const spanKey = `${m.index}:${m[1].toLowerCase()}:${m[2].toLowerCase()}`;
    if (seenSpans.has(spanKey)) continue;
    const prefix = text.slice(Math.max(0, m.index - 45), m.index);
    const suffix = text.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (COPY_SIGN_EXEMPT_PREFIX_RE.test(prefix) || COPY_SIGN_EXEMPT_SUFFIX_RE.test(suffix)) continue;
    checkMatch(m[1], m[2], "any", spanKey, m.index);
  }
  for (const m of text.matchAll(COPY_BARE_SIGN_FIRST_RE)) {
    const spanKey = `sf:${m.index}:${m[2].toLowerCase()}:${m[1].toLowerCase()}`;
    if (seenSpans.has(spanKey)) continue;
    const prefix = text.slice(Math.max(0, m.index - 45), m.index);
    const suffix = text.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (COPY_SIGN_EXEMPT_PREFIX_RE.test(prefix) || COPY_SIGN_EXEMPT_SUFFIX_RE.test(suffix)) continue;
    checkMatch(m[2], m[1], "any", spanKey, m.index);
  }

  return mismatches;
}

export const LEGACY_PII_PATTERNS = Object.freeze([
  /\bKyle\b/i,
  /1991-06-20/i,
  /June\s+20(?:th)?,?\s*1991/i,
  /Jun\s+20,?\s*1991/i,
  /\bWinchester\b/i,
]);

function canonicalBodyName(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/^(Live|Birth|Natal|Transit)\s+/i, "")
    .replace(/\s*\(Rx\)\s*$/i, "")
    .replace(/\s+Rx\s*$/i, "")
    .replace(/\s*\u211E\s*$/i, "")
    .trim()
    .toLowerCase();
  if (!cleaned) return null;
  return Object.prototype.hasOwnProperty.call(BODY_ALIAS_MAP, cleaned)
    ? BODY_ALIAS_MAP[cleaned]
    : null;
}

function normalizeValidVec3(vec) {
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

function getRetrogradeContext(bodyName, isRetrograde) {
  if (!isRetrograde) return null;
  if (INNER_RX_SET.has(bodyName)) {
    return {
      group: "inner",
      ...CONSENSUS_RETROGRADE.innerPlanets,
    };
  }
  if (OUTER_RX_SET.has(bodyName)) {
    return {
      group: "outer",
      ...CONSENSUS_RETROGRADE.outerPlanets,
    };
  }
  return null;
}

function resolveObservationParams(observationDate, latDeg, lonDeg, tzOffsetStr) {
  const fallbackTz = typeof tzOffsetStr === "string" && tzOffsetStr.trim() ? tzOffsetStr.trim() : "+00:00";

  if (observationDate && typeof observationDate === "object" && !(observationDate instanceof Date)) {
    const jd = toFiniteNumberOrNull(observationDate.jdUtc);
    const tz = typeof observationDate.tzOffsetStr === "string" && observationDate.tzOffsetStr.trim()
      ? observationDate.tzOffsetStr.trim()
      : fallbackTz;
    if (jd !== null) {
      return { latDeg, lonDeg, jdUtc: jd, tzOffsetStr: tz, skipStarCounts: true };
    }
    if (typeof observationDate.dateStr === "string" && observationDate.dateStr.trim()) {
      return {
        latDeg,
        lonDeg,
        dateStr: observationDate.dateStr.trim(),
        timeStr: observationDate.timeStr || "21:00:00",
        tzOffsetStr: tz,
        skipStarCounts: true,
      };
    }
  }

  if (observationDate instanceof Date) {
    const ms = toFiniteNumberOrNull(observationDate.getTime());
    if (ms !== null) {
      return {
        latDeg,
        lonDeg,
        jdUtc: ms / 86400000.0 + 2440587.5,
        tzOffsetStr: fallbackTz,
        skipStarCounts: true,
      };
    }
  }

  if (typeof observationDate === "string" && observationDate.trim()) {
    const trimmed = observationDate.trim();
    const dateOnlyMatch = trimmed.match(/^(-?\d{1,4}-\d{1,2}-\d{1,2})$/);
    if (dateOnlyMatch) {
      return {
        latDeg,
        lonDeg,
        dateStr: dateOnlyMatch[1],
        timeStr: "21:00:00",
        tzOffsetStr: fallbackTz,
        skipStarCounts: true,
      };
    }
    const localDateTimeMatch = trimmed.match(
      /^(-?\d{1,4}-\d{1,2}-\d{1,2})[T ](\d{1,2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?$/
    );
    if (localDateTimeMatch) {
      const secPart = localDateTimeMatch[3] || "00";
      const fracPart = localDateTimeMatch[4] ? `.${localDateTimeMatch[4]}` : "";
      return {
        latDeg,
        lonDeg,
        dateStr: localDateTimeMatch[1],
        timeStr: `${localDateTimeMatch[2]}:${secPart}${fracPart}`,
        tzOffsetStr: fallbackTz,
        skipStarCounts: true,
      };
    }
    const zonedIsoMatch = trimmed.match(
      /^(-?\d{1,4}-\d{1,2}-\d{1,2})[T ](\d{1,2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})$/i
    );
    if (zonedIsoMatch) {
      const secPart = zonedIsoMatch[3] || "00";
      const fracPart = zonedIsoMatch[4] ? `.${zonedIsoMatch[4]}` : "";
      const explicitTz = zonedIsoMatch[5].toUpperCase() === "Z" ? "+00:00" : zonedIsoMatch[5];
      return {
        latDeg,
        lonDeg,
        dateStr: zonedIsoMatch[1],
        timeStr: `${zonedIsoMatch[2]}:${secPart}${fracPart}`,
        tzOffsetStr: explicitTz,
        skipStarCounts: true,
      };
    }
    const parsedMs = toFiniteNumberOrNull(Date.parse(trimmed));
    if (parsedMs !== null) {
      const tzMatch = trimmed.match(/([+-]\d{2}:\d{2}|Z)$/i);
      const inferredTz =
        typeof tzOffsetStr === "string" && tzOffsetStr.trim()
          ? tzOffsetStr.trim()
          : (tzMatch ? (tzMatch[1].toUpperCase() === "Z" ? "+00:00" : tzMatch[1]) : fallbackTz);
      return {
        latDeg,
        lonDeg,
        jdUtc: parsedMs / 86400000.0 + 2440587.5,
        tzOffsetStr: inferredTz,
        skipStarCounts: true,
      };
    }
  }

  const nowMs = Date.now();
  return {
    latDeg,
    lonDeg,
    jdUtc: nowMs / 86400000.0 + 2440587.5,
    tzOffsetStr: fallbackTz,
    skipStarCounts: true,
  };
}

// =============================================================================
// TIER 2 — PRECESSION RECONCILER (TROPICAL WEDGE vs. TRUE IAU CONSTELLATION)
// =============================================================================

/**
 * Reconcile a tropical ecliptic longitude (`0°..360°`) against the true J2000
 * IAU star constellation boundary containing `j2000Vec` (computed via inverse
 * precession from `(eclLonDeg, 0°)` if `j2000Vec` is omitted).
 *
 * Strictly obeys Law 2: returns `null` if `eclLonDeg` is null/non-finite/blank/boolean/object.
 */
export function reconcileTropicalAndIau({
  eclLonDeg,
  j2000Vec = null,
  jdUtc = J2000_JD,
  obliquityDeg = null,
  catalogs = null,
} = {}) {
  const parts = lonToTropicalSignParts(eclLonDeg);
  if (!parts) return null;
  const { lon, sign, degInSign, degFormatted } = parts;

  const tropical = {
    signName: sign.name,
    signIndex: sign.index,
    glyph: sign.glyph,
    iauCode: sign.iauCode,
    element: sign.element,
    modality: sign.modality,
    startDeg: sign.startDeg,
    endDeg: sign.startDeg + 30,
    eclLonDeg: lon,
    degInSign,
    degFormatted,
  };

  const effectiveJdUtc = toFiniteNumberOrNull(jdUtc) ?? J2000_JD;
  const effectiveObliquityDeg = toFiniteNumberOrNull(obliquityDeg);

  const resolvedVec =
    normalizeValidVec3(j2000Vec) ||
    eclipticLonLatToJ2000Vec(lon, 0.0, effectiveJdUtc, effectiveObliquityDeg);

  const iauHost = catalogs ? findIauConstellationForJ2000Vec(resolvedVec, catalogs) : null;
  const equatorial = j2000VecToEquatorial(resolvedVec);

  const astronomical = {
    iauCode: iauHost?.iauCode ?? null,
    iauName: iauHost?.name ?? null,
    entityIndex: iauHost?.entityIndex ?? null,
    j2000Vec: resolvedVec,
    equatorial,
  };

  // Approximate cumulative axial precession relative to classical antiquity reference (~130 BCE..290 CE)
  const tCenturies = (effectiveJdUtc - J2000_JD) / 36525.0;
  const rawOffsetDeg = 23.853 + 1.396971 * tCenturies;
  const offsetDegApprox = Number(rawOffsetDeg.toFixed(2));
  const absOffsetDeg = Math.abs(offsetDegApprox);
  const precPhrase = offsetDegApprox >= 0
    ? `~${absOffsetDeg.toFixed(1)}\u00b0 of axial precession since antiquity`
    : `~${absOffsetDeg.toFixed(1)}\u00b0 of axial precession prior to the classical antiquity reference epoch (signed ${offsetDegApprox.toFixed(1)}\u00b0)`;

  const isOffset =
    astronomical.iauCode !== null
      ? astronomical.iauCode.toLowerCase() !== sign.iauCode.toLowerCase()
      : null;

  let explanation;
  if (isOffset === true) {
    explanation = `Tropical ${sign.name} (${degFormatted}, seasonal ecliptic wedge ${tropical.startDeg}\u00b0\u2013${tropical.endDeg}\u00b0) currently sits against the background IAU star constellation ${astronomical.iauName} (${astronomical.iauCode}) due to ${precPhrase}.`;
  } else if (isOffset === false) {
    explanation = `Tropical ${sign.name} (${degFormatted}, seasonal ecliptic wedge ${tropical.startDeg}\u00b0\u2013${tropical.endDeg}\u00b0) currently overlaps the background IAU star constellation ${astronomical.iauName} (${astronomical.iauCode}) within the ~${absOffsetDeg.toFixed(1)}\u00b0 precession frame.`;
  } else {
    explanation = `Tropical ${sign.name} (${degFormatted}, seasonal ecliptic wedge ${tropical.startDeg}\u00b0\u2013${tropical.endDeg}\u00b0); supply IAU boundary catalog to verify background star constellation.`;
  }

  return {
    tropical,
    astronomical,
    precessionReconciliation: {
      isOffset,
      offsetDegApprox,
      explanation,
    },
  };
}

// =============================================================================
// TIER 1 + TIER 2 + TIER 3 — VERIFIED TRUTH SNAPSHOT COMPILER
// =============================================================================

/**
 * Compile a complete, deterministic, multi-tier Truth Snapshot for a birth profile
 * and live observation instant:
 *   - Tier 1: Verified analytical ephemeris (`natalChart` + live `skyState` + Pluto + Nodes)
 *   - Tier 2: Precession reconciliation (`reconcileTropicalAndIau`) + live horizon
 *             Alt/Az (`projectJ2000ToLiveAltAz`) & stereographic disc (`altAzToDisc`)
 *   - Tier 3: Canonical consensus meanings, planetary fluency, retrograde mechanics,
 *             and live-to-natal aspects evaluated strictly via `evaluateCompassMeasurement`
 *             + `computeAspectDirectionality` + `buildSkyFormulaBreakdown`.
 */
export function computeVerifiedTruthSnapshot({
  birthProfile = DEFAULT_BIRTH_PROFILE,
  observationDate = null,
  latDeg = null,
  lonDeg = null,
  tzOffsetStr = null,
  catalogs = null,
  majorOnly = true,
} = {}) {
  const safeProfile =
    birthProfile && typeof birthProfile === "object" ? birthProfile : DEFAULT_BIRTH_PROFILE;
  const natalChart = computeBirthChart(safeProfile, catalogs);
  const timeUnknown = Boolean(natalChart.timeUnknown);

  const obsLatDeg =
    toFiniteNumberOrNull(latDeg) ??
    toFiniteNumberOrNull(safeProfile.latDeg) ??
    DEFAULT_BIRTH_PROFILE.latDeg;
  const obsLonDeg =
    toFiniteNumberOrNull(lonDeg) ??
    toFiniteNumberOrNull(safeProfile.lonDeg) ??
    DEFAULT_BIRTH_PROFILE.lonDeg;
  const obsTzOffsetStr =
    (typeof tzOffsetStr === "string" && tzOffsetStr.trim()) ||
    (typeof safeProfile.tzOffsetStr === "string" && safeProfile.tzOffsetStr.trim()) ||
    "+00:00";

  const skyParams = resolveObservationParams(observationDate, obsLatDeg, obsLonDeg, obsTzOffsetStr);
  const skyState = computeSkyState(skyParams, catalogs);

  const hasPluto = skyState.planets.some((p) => p.name === "Pluto");
  const liveRawBodies = hasPluto
    ? [...skyState.planets]
    : [...skyState.planets, computePluto(skyState.timeState, obsLatDeg)];

  const nodeDt = 0.05;
  const liveNodesRaw = computeLunarNodes(skyState.timeState.jdTt);
  const liveNodesPrev = computeLunarNodes(skyState.timeState.jdTt - nodeDt);
  const liveNodesNext = computeLunarNodes(skyState.timeState.jdTt + nodeDt);
  const liveNodeDlon = (((liveNodesNext.trueNorthLonDeg - liveNodesPrev.trueNorthLonDeg + 540.0) % 360.0) - 180.0) / (2.0 * nodeDt);
  const liveNodeIsRx = liveNodeDlon < 0.0;
  const liveNodes = {
    ...liveNodesRaw,
    isRetrograde: liveNodeIsRx,
    dLonDegPerDay: liveNodeDlon,
  };

  // Dynamic True Lunar Node velocity at birth epoch (matches astrology.js)
  const natalNodesPrev = computeLunarNodes(natalChart.timeState.jdTt - nodeDt);
  const natalNodesNext = computeLunarNodes(natalChart.timeState.jdTt + nodeDt);
  const natalNodeDlon = (((natalNodesNext.trueNorthLonDeg - natalNodesPrev.trueNorthLonDeg + 540.0) % 360.0) - 180.0) / (2.0 * nodeDt);
  const natalNodeIsRx = natalNodeDlon < 0.0;

  // Reconcile Natal placements (10 planets + Lunar Nodes + Angles ONLY when !timeUnknown)
  const natalPlacements = [];
  const natalByName = Object.create(null);

  const addNatalRecord = ({
    name,
    symbol,
    category,
    entityIndex = null,
    eclLonDeg,
    j2000Vec = null,
    house = null,
    isRetrograde = false,
    dLonDegPerDay = null,
  }) => {
    const rec = reconcileTropicalAndIau({
      eclLonDeg,
      j2000Vec,
      jdUtc: natalChart.timeState.jdUtc,
      obliquityDeg: natalChart.timeState.obliquityDeg,
      catalogs,
    });
    if (!rec) return;
    const effectiveHouse = timeUnknown ? null : toFiniteNumberOrNull(house);
    const entry = {
      name,
      symbol,
      category,
      isNatal: true,
      entityIndex,
      house: effectiveHouse,
      isRetrograde: Boolean(isRetrograde),
      dLonDegPerDay: toFiniteNumberOrNull(dLonDegPerDay),
      ...rec,
      consensusBody: CONSENSUS_BODIES[name] || null,
      consensusSign: CONSENSUS_SIGNS[rec.tropical.signName] || null,
      consensusHouse: effectiveHouse !== null ? (CONSENSUS_HOUSES[effectiveHouse] || null) : null,
      fluency: getPlanetaryFluency(name, rec.tropical.signName),
      retrogradeContext: getRetrogradeContext(name, Boolean(isRetrograde)),
    };
    natalPlacements.push(entry);
    natalByName[name] = entry;
  };

  for (const p of natalChart.placements) {
    addNatalRecord({
      name: p.name,
      symbol: p.symbol,
      category: "planet",
      entityIndex: p.entityIndex,
      eclLonDeg: p.eclLonDeg,
      j2000Vec: p.j2000Vec,
      house: p.house,
      isRetrograde: p.isRetrograde,
      dLonDegPerDay: p.dLonDegPerDay,
    });
  }

  if (natalChart.northNodeSign) {
    addNatalRecord({
      name: "North Node",
      symbol: "\u260A",
      category: "node",
      entityIndex: natalChart.northNodeSign.nodeEntityIndex ?? null,
      eclLonDeg: natalChart.northNodeSign.eclLonDeg,
      j2000Vec: natalChart.northNodeSign.j2000Vec,
      house: natalChart.northNodeSign.house,
      isRetrograde: natalNodeIsRx,
      dLonDegPerDay: natalNodeDlon,
    });
  }
  if (natalChart.southNodeSign) {
    addNatalRecord({
      name: "South Node",
      symbol: "\u260B",
      category: "node",
      entityIndex: natalChart.southNodeSign.nodeEntityIndex ?? null,
      eclLonDeg: natalChart.southNodeSign.eclLonDeg,
      j2000Vec: natalChart.southNodeSign.j2000Vec,
      house: natalChart.southNodeSign.house,
      isRetrograde: natalNodeIsRx,
      dLonDegPerDay: natalNodeDlon,
    });
  }

  if (!timeUnknown && natalChart.risingSign) {
    addNatalRecord({
      name: "Ascendant",
      symbol: "ASC",
      category: "angle",
      eclLonDeg: natalChart.risingSign.eclLonDeg,
      j2000Vec: natalChart.risingSign.j2000Vec,
      house: 1,
    });
    if (natalChart.descendantSign) {
      addNatalRecord({
        name: "Descendant",
        symbol: "DSC",
        category: "angle",
        eclLonDeg: natalChart.descendantSign.eclLonDeg,
        j2000Vec: natalChart.descendantSign.j2000Vec,
        house: 7,
      });
    }
    if (natalChart.mcSign) {
      addNatalRecord({
        name: "Midheaven",
        symbol: "MC",
        category: "angle",
        eclLonDeg: natalChart.mcSign.eclLonDeg,
        j2000Vec: natalChart.mcSign.j2000Vec,
        house: natalChart.mcSign.house,
      });
    }
    if (natalChart.icSign) {
      addNatalRecord({
        name: "IC",
        symbol: "IC",
        category: "angle",
        eclLonDeg: natalChart.icSign.eclLonDeg,
        j2000Vec: natalChart.icSign.j2000Vec,
        house: natalChart.icSign.house,
      });
    }
  }

  // Reconcile Live placements (Sun..Pluto) + exact Alt/Az + stereographic disc (u, v, r)
  // Compute exact +1h ephemeris for fast bodies (incl. Moon) and +12h (0.5d) for slow outer
  // planets (Saturn..Pluto) so slow bodies are NOT falsely marked "Stationary" in directionality!
  const nextHourTimeState = computeTimeState({
    jdUtc: skyState.timeState.jdUtc + 1.0 / 24.0,
    tzOffsetStr: obsTzOffsetStr,
    lonDeg: obsLonDeg,
  });
  const nextHourBodies = computeSolarSystem(nextHourTimeState, obsLatDeg);
  const nextHourLonByName = new Map(
    nextHourBodies.map((nb) => [nb.name, toFiniteNumberOrNull(nb.eclLonDeg)])
  );

  const next12hTimeState = computeTimeState({
    jdUtc: skyState.timeState.jdUtc + 0.5,
    tzOffsetStr: obsTzOffsetStr,
    lonDeg: obsLonDeg,
  });
  const next12hBodies = computeSolarSystem(next12hTimeState, obsLatDeg);
  const next12hLonByName = new Map(
    next12hBodies.map((nb) => [nb.name, toFiniteNumberOrNull(nb.eclLonDeg)])
  );

  const livePlacements = [];
  const liveNodePlacements = [];
  const liveByName = Object.create(null);

  for (const b of liveRawBodies) {
    // Use canonical geocentric J2000 ICRF vector for IAU host constellation consistency,
    // and topocentric J2000 vector for exact observer horizon Alt/Az & disc projection.
    const geoVec = b.j2000GeoVec || b.j2000Vec;
    const topoVec = b.j2000TopoVec || b.j2000Vec;
    const rec = reconcileTropicalAndIau({
      eclLonDeg: b.eclLonDeg,
      j2000Vec: geoVec,
      jdUtc: skyState.timeState.jdUtc,
      obliquityDeg: skyState.timeState.obliquityDeg,
      catalogs,
    });
    if (!rec) continue;

    const horizontal = projectJ2000ToLiveAltAz(topoVec || rec.astronomical.j2000Vec, skyState.skyMatrix);
    const discProj = horizontal ? altAzToDisc(horizontal.altDeg, horizontal.azDeg) : null;
    const disc = discProj
      ? {
          discU: discProj.u,
          discV: discProj.v,
          discR: discProj.r,
          aboveHorizon: horizontal.aboveHorizon,
        }
      : null;

    const nextHourEclLonDeg = nextHourLonByName.get(b.name) ?? null;
    const isSlowOuter = SLOW_OUTER_BODIES.has(b.name);
    const directionDtDays = isSlowOuter ? 0.5 : 1.0 / 24.0;
    const nextDirectionEclLonDeg = isSlowOuter
      ? (next12hLonByName.get(b.name) ?? nextHourEclLonDeg)
      : nextHourEclLonDeg;
    const transitHouse =
      !timeUnknown && natalChart.risingSign
        ? ((rec.tropical.signIndex - natalChart.risingSign.index + 12) % 12) + 1
        : null;

    const entry = {
      name: b.name,
      symbol: b.symbol,
      category: "planet",
      isNatal: false,
      entityIndex: b.entityIndex,
      isRetrograde: Boolean(b.isRetrograde),
      dLonDegPerDay: toFiniteNumberOrNull(b.dLonDegPerDay),
      nextHourEclLonDeg,
      nextDirectionEclLonDeg,
      directionDtDays,
      transitHouse,
      horizontal,
      disc,
      ...rec,
      consensusBody: CONSENSUS_BODIES[b.name] || null,
      consensusSign: CONSENSUS_SIGNS[rec.tropical.signName] || null,
      consensusTransitHouse: transitHouse !== null ? (CONSENSUS_HOUSES[transitHouse] || null) : null,
      fluency: getPlanetaryFluency(b.name, rec.tropical.signName),
      retrogradeContext: getRetrogradeContext(b.name, Boolean(b.isRetrograde)),
    };
    livePlacements.push(entry);
    liveByName[b.name] = entry;
  }

  // Reconcile Live True Lunar Nodes into `liveByName` & `liveNodePlacements`
  // (keeping `livePlacements` strictly the 10 live bodies Sun..Pluto for backward compatibility)
  const liveNodesNextHour = computeLunarNodes(skyState.timeState.jdTt + 1.0 / 24.0);
  const liveNodesNext12h = computeLunarNodes(skyState.timeState.jdTt + 0.5);
  const liveNodeSpecs = [
    {
      name: "North Node",
      symbol: "\u260A",
      entityIndex: ENTITY_SLOTS.NORTH_NODE,
      eclLonDeg: liveNodes.trueNorthLonDeg,
      nextHourEclLonDeg: liveNodesNextHour.trueNorthLonDeg,
      nextDirectionEclLonDeg: liveNodesNext12h.trueNorthLonDeg,
    },
    {
      name: "South Node",
      symbol: "\u260B",
      entityIndex: ENTITY_SLOTS.SOUTH_NODE,
      eclLonDeg: liveNodes.trueSouthLonDeg,
      nextHourEclLonDeg: liveNodesNextHour.trueSouthLonDeg,
      nextDirectionEclLonDeg: liveNodesNext12h.trueSouthLonDeg,
    },
  ];
  for (const ns of liveNodeSpecs) {
    const rec = reconcileTropicalAndIau({
      eclLonDeg: ns.eclLonDeg,
      jdUtc: skyState.timeState.jdUtc,
      obliquityDeg: skyState.timeState.obliquityDeg,
      catalogs,
    });
    if (!rec) continue;
    const horizontal = projectJ2000ToLiveAltAz(rec.astronomical.j2000Vec, skyState.skyMatrix);
    const discProj = horizontal ? altAzToDisc(horizontal.altDeg, horizontal.azDeg) : null;
    const disc = discProj
      ? {
          discU: discProj.u,
          discV: discProj.v,
          discR: discProj.r,
          aboveHorizon: horizontal.aboveHorizon,
        }
      : null;
    const transitHouse =
      !timeUnknown && natalChart.risingSign
        ? ((rec.tropical.signIndex - natalChart.risingSign.index + 12) % 12) + 1
        : null;
    const nodeEntry = {
      name: ns.name,
      symbol: ns.symbol,
      category: "node",
      isNatal: false,
      entityIndex: ns.entityIndex,
      isRetrograde: liveNodeIsRx,
      dLonDegPerDay: liveNodeDlon,
      nextHourEclLonDeg: toFiniteNumberOrNull(ns.nextHourEclLonDeg),
      nextDirectionEclLonDeg: toFiniteNumberOrNull(ns.nextDirectionEclLonDeg),
      directionDtDays: 0.5,
      transitHouse,
      horizontal,
      disc,
      ...rec,
      consensusBody: CONSENSUS_BODIES[ns.name] || null,
      consensusSign: CONSENSUS_SIGNS[rec.tropical.signName] || null,
      consensusTransitHouse: transitHouse !== null ? (CONSENSUS_HOUSES[transitHouse] || null) : null,
      fluency: null,
      retrogradeContext: null,
    };
    liveNodePlacements.push(nodeEntry);
    liveByName[ns.name] = nodeEntry;
  }

  // Evaluate active Live-to-Natal Aspects via single Compass Engine + Directionality + Tier 3
  const activeTransits = [];
  for (const liveP of livePlacements) {
    const ptLive = {
      kind: "sky",
      name: liveP.name,
      label: `Live ${liveP.name}`,
      entityIndex: liveP.entityIndex,
      eclLonDeg: liveP.tropical.eclLonDeg,
      tropicalSign: liveP.tropical.signName,
      vec: liveP.astronomical.j2000Vec,
    };

    for (const natalP of natalPlacements) {
      const ptNatal = {
        kind: "natal",
        isNatal: true,
        name: natalP.name,
        label: `Natal ${natalP.name}`,
        eclLonDeg: natalP.tropical.eclLonDeg,
        tropicalSign: natalP.tropical.signName,
        vec: natalP.astronomical.j2000Vec,
      };

      const measurement = evaluateCompassMeasurement(ptLive, ptNatal, {
        skyMatrix: skyState.skyMatrix,
        catalogs,
      });
      if (!measurement || measurement.mode !== "astrological_aspect" || !measurement.aspectMatch) {
        continue;
      }

      const match = measurement.aspectMatch;
      if (majorOnly && !match.major) {
        continue;
      }
      const directionality = computeAspectDirectionality({
        lonA: liveP.tropical.eclLonDeg,
        lonB: natalP.tropical.eclLonDeg,
        nextLonA: liveP.nextDirectionEclLonDeg ?? liveP.nextHourEclLonDeg,
        nextLonB: natalP.tropical.eclLonDeg,
        exactAngleDeg: match.angle,
        bodyAName: liveP.name,
        bodyBName: natalP.name,
        bothNatal: false,
        fixedB: true,
        dtDays: liveP.directionDtDays ?? (1.0 / 24.0),
      });

      const consensusAspect = CONSENSUS_ASPECTS[match.name] || null;
      let formulaBreakdown = buildSkyFormulaBreakdown({
        domain: "astrology",
        bodyAName: liveP.name,
        signAName: liveP.tropical.signName,
        isRetrogradeA: liveP.isRetrograde,
        bodyBName: natalP.name,
        signBName: natalP.tropical.signName,
        isNatalB: true,
        aspectName: match.name,
        aspectAngleDeg: match.angle,
        orbDeg: match.orb,
        directionality,
        greatCircleDeg: measurement.sepDeg,
      });

      // When `majorOnly: false` includes a verified minor aspect (e.g. Quincunx, Quintile),
      // replace the major-aspect fallback copy with the verified minor-aspect definition.
      if (!consensusAspect && formulaBreakdown && Array.isArray(formulaBreakdown.steps)) {
        const steps = formulaBreakdown.steps.map((st, idx) =>
          idx === 2
            ? {
                num: "3 · ANGLE",
                label: `${match.angle}\u00b0 ${match.name} (${match.orb.toFixed(1)}\u00b0 orb)`,
                detail: `${match.tone} — ${match.expect}`,
              }
            : st
        );
        formulaBreakdown = {
          ...formulaBreakdown,
          steps,
          synthesis: `${liveP.name}${liveP.isRetrograde ? " \u211E" : ""} in ${liveP.tropical.signName} forms a ${match.angle}\u00b0 ${match.name} (${match.orb.toFixed(1)}\u00b0 orb) to Natal ${natalP.name} (${natalP.tropical.signName}) — ${match.tone.toLowerCase()}: ${match.expect}`,
        };
      }

      activeTransits.push({
        liveBody: liveP.name,
        liveSign: liveP.tropical.signName,
        liveDegFormatted: liveP.tropical.degFormatted,
        liveIsRetrograde: liveP.isRetrograde,
        liveHouse: liveP.transitHouse,
        natalBody: natalP.name,
        natalSign: natalP.tropical.signName,
        natalDegFormatted: natalP.tropical.degFormatted,
        natalHouse: natalP.house,
        aspectName: match.name,
        aspectSymbol: match.symbol,
        angleDeg: match.angle,
        major: Boolean(match.major),
        orbDeg: match.orb,
        eclDeltaDeg: measurement.eclDelta,
        greatCircleDeg: measurement.sepDeg,
        directionality,
        consensusAspect,
        formulaBreakdown,
        measurement,
      });
    }
  }

  activeTransits.sort((a, b) => {
    if (a.major !== b.major) return a.major ? -1 : 1;
    return a.orbDeg - b.orbDeg;
  });

  // Enrich Natal Aspects with Tier 3 consensus & Natal Fixed directionality
  const natalAspects = (natalChart.natalAspects || []).map((asp) => {
    const ptA = natalByName[asp.bodyA];
    const ptB = natalByName[asp.bodyB];
    const directionality =
      ptA && ptB
        ? computeAspectDirectionality({
            lonA: ptA.tropical.eclLonDeg,
            lonB: ptB.tropical.eclLonDeg,
            nextLonA: ptA.tropical.eclLonDeg,
            nextLonB: ptB.tropical.eclLonDeg,
            exactAngleDeg: asp.angleDeg,
            bodyAName: asp.bodyA,
            bodyBName: asp.bodyB,
            bothNatal: true,
          })
        : null;
    return {
      ...asp,
      consensusAspect: CONSENSUS_ASPECTS[asp.aspectName] || null,
      directionality,
    };
  });

  // Dominant element summary
  const tally = natalChart.elementTally || { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  let dominantElement = "Fire";
  let dominantCount = -1;
  for (const elem of ["Fire", "Earth", "Air", "Water"]) {
    const c = toFiniteNumberOrNull(tally[elem]) ?? 0;
    if (c > dominantCount) {
      dominantCount = c;
      dominantElement = elem;
    }
  }

  return {
    schemaVersion: "heavens.truth-snapshot.v1",
    engineVersion: TRUTH_ENGINE_VERSION,
    profile: { ...natalChart.profile, timeUnknown },
    timeUnknown,
    observation: {
      jdUtc: skyState.timeState.jdUtc,
      jdTt: skyState.timeState.jdTt,
      lstDeg: skyState.timeState.lstDeg,
      obliquityDeg: skyState.timeState.obliquityDeg,
      latDeg: obsLatDeg,
      lonDeg: obsLonDeg,
      tzOffsetStr: obsTzOffsetStr,
      hemisphere: obsLatDeg < 0 ? "Southern" : "Northern",
    },
    natalChart,
    skyState,
    liveNodes,
    natalPlacements,
    natalByName,
    livePlacements,
    liveNodePlacements,
    liveByName,
    activeTransits,
    natalAspects,
    elementProfile: {
      tally: { ...tally },
      dominantElement,
      dominantCount,
      consensusElement: CONSENSUS_ELEMENTS[dominantElement] || null,
    },
  };
}

// =============================================================================
// TIER 4 — TRUTH CLAIM AUDITOR
// =============================================================================

function collectClaimStrings(value, out, seen, depth = 0, maxDepth = 6) {
  if (value === null || value === undefined || depth > maxDepth) return;
  if (typeof value === "string") {
    if (value.length > 0) out.push(value);
    return;
  }
  if (typeof value !== "object") return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      collectClaimStrings(value[i], out, seen, depth + 1, maxDepth);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    collectClaimStrings(value[key], out, seen, depth + 1, maxDepth);
  }
}

function checkPiiLeakage(claim, index, defects, allowHistoricalFixture) {
  if (allowHistoricalFixture) return;
  const fieldsToScan = [];
  collectClaimStrings(claim, fieldsToScan, new WeakSet(), 0, 6);
  const combined = fieldsToScan.join(" ");
  if (!combined) return;
  for (const rx of LEGACY_PII_PATTERNS) {
    if (rx.test(combined)) {
      defects.push({
        index,
        code: "PII_LEAKAGE",
        severity: "blocking",
        message: `Claim #${index} leaked legacy personal PII matching ${rx}.`,
        claim,
      });
      return;
    }
  }
}

function isNullishCoercionSource(rawValue) {
  if (rawValue === null || rawValue === undefined || typeof rawValue === "boolean") return true;
  if (typeof rawValue === "number") return !Number.isFinite(rawValue);
  if (typeof rawValue === "string") return rawValue.trim() === "";
  if (typeof rawValue === "object") return true;
  return false;
}

/**
 * Tier 4 Truth Auditor: validates structured claims (`placement`, `aspect`, `house`,
 * `constellation`, `copy`) against a compiled `truthSnapshot`.
 */
export function auditTruthClaims(claims, truthSnapshot, opts = {}) {
  const claimList = Array.isArray(claims) ? claims : (claims ? [claims] : []);
  const maxDegError = toFiniteNumberOrNull(opts.maxDegError) ?? 1.5;
  const allowHistoricalFixture = Boolean(opts.allowHistoricalFixture);
  const defects = [];

  if (!truthSnapshot || typeof truthSnapshot !== "object" || !truthSnapshot.natalByName) {
    defects.push({
      index: -1,
      code: "MISSING_TRUTH_SNAPSHOT",
      severity: "blocking",
      message: "Cannot audit claims without a verified truthSnapshot.",
      claim: null,
    });
    return { totalClaims: claimList.length, passedClaims: 0, defects, passed: false };
  }

  const timeUnknown = Boolean(truthSnapshot.timeUnknown || truthSnapshot.profile?.timeUnknown);
  const failedIndices = new Set();

  const recordDefect = (index, code, message, claim, extra = {}) => {
    failedIndices.add(index);
    defects.push({
      index,
      code,
      severity: "blocking",
      message,
      claim,
      ...extra,
    });
  };

  for (let i = 0; i < claimList.length; i++) {
    const claim = claimList[i];
    if (!claim || typeof claim !== "object") {
      recordDefect(i, "MALFORMED_CLAIM", `Claim #${i} is not an object.`, claim);
      continue;
    }

    // 1. Legacy PII Leakage Scan
    const beforePii = defects.length;
    checkPiiLeakage(claim, i, defects, allowHistoricalFixture);
    if (defects.length > beforePii) {
      failedIndices.add(i);
    }

    const kind = typeof claim.kind === "string" ? claim.kind.toLowerCase() : "copy";
    const isNatalA = claim.isNatal !== undefined ? Boolean(claim.isNatal) : (kind === "aspect" ? false : true);
    const isNatalB = claim.isNatalB !== undefined ? Boolean(claim.isNatalB) : true;
    const bodyKey = canonicalBodyName(claim.body);
    const bodyBKey = canonicalBodyName(claim.bodyB);
    const claimedDegVal = toFiniteNumberOrNull(claim.claimedDeg);
    const claimedHouseVal = toFiniteNumberOrNull(claim.claimedHouse);

    // 2. Null-to-Zero Coercion Artifacts
    if (
      Object.prototype.hasOwnProperty.call(claim, "rawValue") &&
      isNullishCoercionSource(claim.rawValue) &&
      (claimedDegVal === 0 || String(claim.claimedSign || "").toLowerCase() === "aries")
    ) {
      recordDefect(
        i,
        "NULL_TO_ZERO_COERCION",
        `Claim #${i} coerced nullish/invalid rawValue into 0° / Aries (Law 2 violation).`,
        claim
      );
    }

    if (
      typeof claim.text === "string" &&
      /\b0°(?:\s*00')?\s*(?:Aries|Conjunction)\b/i.test(claim.text) &&
      (NON_ZODIAC_CONSTELLATION_NAMES_RE.test(claim.text) ||
        (timeUnknown && /\b(Rising|Ascendant|Midheaven|MC|House)\b/i.test(claim.text)))
    ) {
      recordDefect(
        i,
        "NULL_TO_ZERO_COERCION",
        `Claim #${i} text contains a 0° Aries / 0° Conjunction artifact on a non-zodiac constellation or unknown angle.`,
        claim
      );
    }

    // 3. Noon Chart / timeUnknown Honesty Checks (gated consistently on isNatalA / isNatalB)
    if (timeUnknown) {
      if (kind === "house" || claimedHouseVal !== null) {
        recordDefect(
          i,
          "FAKE_HOUSE_TIME_UNKNOWN",
          `Claim #${i} asserts House ${claimedHouseVal ?? "(unspecified)"} on a timeUnknown Noon chart.`,
          claim
        );
      }
      if (isNatalA && bodyKey && TIME_DEPENDENT_ANGLES.has(bodyKey)) {
        recordDefect(
          i,
          "FAKE_ANGLE_TIME_UNKNOWN",
          `Claim #${i} asserts natal ${bodyKey} on a timeUnknown Noon chart (Rising/MC require birth time).`,
          claim
        );
      }
      if (isNatalB && bodyBKey && TIME_DEPENDENT_ANGLES.has(bodyBKey)) {
        recordDefect(
          i,
          "FAKE_ANGLE_TIME_UNKNOWN",
          `Claim #${i} asserts natal ${bodyBKey} on a timeUnknown Noon chart (Rising/MC require birth time).`,
          claim
        );
      }
      if (typeof claim.text === "string") {
        if (RISING_ASSERTION_RE.test(claim.text) || HOUSE_ASSERTION_RE.test(claim.text)) {
          recordDefect(
            i,
            "FAKE_RISING_OR_HOUSE_COPY_TIME_UNKNOWN",
            `Claim #${i} copy asserts a specific Rising sign or House number on a timeUnknown Noon chart.`,
            claim
          );
        }
      }
    }

    // 4. Kind-specific Verification
    if (kind === "placement") {
      if (!bodyKey) {
        recordDefect(i, "UNKNOWN_BODY", `Claim #${i} references unknown placement body "${claim.body}".`, claim);
        continue;
      }
      const hasSignClaim = typeof claim.claimedSign === "string" && claim.claimedSign.trim().length > 0;
      const hasDegClaim = claim.claimedDeg !== undefined && claim.claimedDeg !== null;
      const hasHouseClaim = claimedHouseVal !== null;
      if (!hasSignClaim && !hasDegClaim && !hasHouseClaim) {
        recordDefect(
          i,
          "MISSING_CLAIM_ASSERTION",
          `Claim #${i} placement for ${bodyKey} asserts no sign, degree, or house to verify.`,
          claim
        );
        continue;
      }
      const lookup = isNatalA ? truthSnapshot.natalByName : truthSnapshot.liveByName;
      const actual = lookup[bodyKey];
      if (!actual) {
        if (!(timeUnknown && isNatalA && TIME_DEPENDENT_ANGLES.has(bodyKey))) {
          recordDefect(
            i,
            "MISSING_BODY_IN_SNAPSHOT",
            `Claim #${i} body "${bodyKey}" (${isNatalA ? "natal" : "live"}) is not present in truthSnapshot.`,
            claim
          );
        }
        continue;
      }

      if (hasSignClaim) {
        if (claim.claimedSign.trim().toLowerCase() !== actual.tropical.signName.toLowerCase()) {
          recordDefect(
            i,
            "SIGN_MISMATCH",
            `Claim #${i} says ${isNatalA ? "Natal" : "Live"} ${bodyKey} is in ${claim.claimedSign}, but verified ephemeris is ${actual.tropical.signName} (${actual.tropical.degFormatted}).`,
            claim,
            { expected: actual.tropical.signName, actual: claim.claimedSign }
          );
        }
      }

      if (hasDegClaim) {
        if (claimedDegVal === null) {
          recordDefect(i, "INVALID_DEGREE", `Claim #${i} supplied non-finite claimedDeg.`, claim);
        } else {
          let errDeg;
          const signMeta =
            typeof claim.claimedSign === "string"
              ? SIGN_BY_LOWER[claim.claimedSign.trim().toLowerCase()] || null
              : null;
          if (signMeta && claimedDegVal >= 0 && claimedDegVal <= 30.0) {
            const claimedAbsLon = signMeta.startDeg + claimedDegVal;
            errDeg = computeEclipticDeltaDeg(claimedAbsLon, actual.tropical.eclLonDeg);
          } else {
            errDeg = computeEclipticDeltaDeg(claimedDegVal, actual.tropical.eclLonDeg);
          }
          if (errDeg === null || errDeg > maxDegError) {
            recordDefect(
              i,
              "DEGREE_MISMATCH",
              `Claim #${i} degree for ${isNatalA ? "Natal" : "Live"} ${bodyKey} differs by ${errDeg !== null ? errDeg.toFixed(2) : "?"}° (limit ${maxDegError}°; verified ${actual.tropical.signName} ${actual.tropical.degFormatted}).`,
              claim,
              { expected: actual.tropical.degInSign, actual: claimedDegVal, errorDeg: errDeg }
            );
          }
        }
      }

      if (!timeUnknown && hasHouseClaim) {
        const expectedHouse = isNatalA ? actual.house : actual.transitHouse;
        if (expectedHouse !== claimedHouseVal) {
          recordDefect(
            i,
            "HOUSE_MISMATCH",
            `Claim #${i} puts ${bodyKey} in House ${claimedHouseVal}, but verified Whole-Sign House is ${expectedHouse}.`,
            claim,
            { expected: expectedHouse, actual: claimedHouseVal }
          );
        }
      }
    } else if (kind === "house") {
      if (!timeUnknown) {
        if (claimedHouseVal === null || !Number.isInteger(claimedHouseVal) || claimedHouseVal < 1 || claimedHouseVal > 12) {
          recordDefect(i, "INVALID_HOUSE", `Claim #${i} specifies invalid house "${claim.claimedHouse}".`, claim);
          continue;
        }
        if (bodyKey) {
          const actual = (isNatalA ? truthSnapshot.natalByName : truthSnapshot.liveByName)[bodyKey];
          const expectedHouse = actual ? (isNatalA ? actual.house : actual.transitHouse) : null;
          if (expectedHouse !== claimedHouseVal) {
            recordDefect(
              i,
              "HOUSE_MISMATCH",
              `Claim #${i} puts ${bodyKey} in House ${claimedHouseVal}, but verified Whole-Sign House is ${expectedHouse}.`,
              claim,
              { expected: expectedHouse, actual: claimedHouseVal }
            );
          }
        }
        if (typeof claim.claimedSign === "string" && claim.claimedSign.trim()) {
          const houseRow = truthSnapshot.natalChart?.houses?.[claimedHouseVal - 1];
          if (houseRow && houseRow.sign.toLowerCase() !== claim.claimedSign.trim().toLowerCase()) {
            recordDefect(
              i,
              "HOUSE_SIGN_MISMATCH",
              `Claim #${i} says House ${claimedHouseVal} is ${claim.claimedSign}, but verified Whole-Sign House ${claimedHouseVal} is ${houseRow.sign}.`,
              claim,
              { expected: houseRow.sign, actual: claim.claimedSign }
            );
          }
        }
      }
    } else if (kind === "aspect") {
      // Law 3 check: constellations, stars, and non-astrological targets NEVER receive aspects!
      const badKindA = typeof claim.targetKind === "string" && ["constellation", "star", "fixed_star", "sky_point"].includes(claim.targetKind.toLowerCase());
      const badKindB = typeof claim.targetBKind === "string" && ["constellation", "star", "fixed_star", "sky_point"].includes(claim.targetBKind.toLowerCase());
      const validBodyA = bodyKey !== null && ASTROLOGICAL_BODY_NAMES.has(bodyKey);
      const validBodyB = bodyBKey !== null && ASTROLOGICAL_BODY_NAMES.has(bodyBKey);

      if (badKindA || badKindB || !validBodyA || !validBodyB) {
        recordDefect(
          i,
          "LAW3_CONSTELLATION_OR_STAR_ASPECT",
          `Claim #${i} applies astrological aspect "${claim.claimedAspect || "aspect"}" to non-astrological target (${claim.body} ↔ ${claim.bodyB}) — Law 3 violation.`,
          claim
        );
        continue;
      }

      const claimedAspName = typeof claim.claimedAspect === "string" ? claim.claimedAspect.trim() : "";
      if (!claimedAspName) {
        recordDefect(
          i,
          "MISSING_CLAIM_ASSERTION",
          `Claim #${i} aspect claim (${bodyKey} ↔ ${bodyBKey}) supplied no claimedAspect to verify.`,
          claim
        );
        continue;
      }

      const ptA = (isNatalA ? truthSnapshot.natalByName : truthSnapshot.liveByName)[bodyKey];
      const ptB = (isNatalB ? truthSnapshot.natalByName : truthSnapshot.liveByName)[bodyBKey];

      if (!ptA || !ptB) {
        if (
          !(timeUnknown && ((isNatalA && TIME_DEPENDENT_ANGLES.has(bodyKey)) || (isNatalB && TIME_DEPENDENT_ANGLES.has(bodyBKey))))
        ) {
          recordDefect(
            i,
            "MISSING_ASPECT_BODY",
            `Claim #${i} aspect target missing from truthSnapshot (${bodyKey} ↔ ${bodyBKey}).`,
            claim
          );
        }
        continue;
      }

      const delta = computeEclipticDeltaDeg(ptA.tropical.eclLonDeg, ptB.tropical.eclLonDeg);
      const aspEval = findCompassAspectForDelta(delta);

      const targetAspDef = COMPASS_ASPECTS.find(
        (a) => a.name.toLowerCase() === claimedAspName.toLowerCase()
      );
      const withinOrb =
        targetAspDef !== undefined &&
        delta !== null &&
        Math.abs(delta - targetAspDef.angle) <= targetAspDef.maxOrb;
      if (!withinOrb) {
        recordDefect(
          i,
          "ASPECT_MISMATCH",
          `Claim #${i} asserts ${bodyKey} ${claimedAspName} ${bodyBKey}, but actual Δλ is ${delta !== null ? delta.toFixed(1) : "?"}° (verified aspect: ${aspEval.match ? aspEval.match.name : "none"}).`,
          claim,
          { expected: aspEval.match ? aspEval.match.name : null, actual: claimedAspName, eclDeltaDeg: delta }
        );
      }
    } else if (kind === "constellation") {
      const claimedCode = typeof claim.claimedIauCode === "string" ? claim.claimedIauCode.trim() : "";
      const claimedName = typeof (claim.claimedIauName || claim.claimedSign) === "string"
        ? String(claim.claimedIauName || claim.claimedSign).trim()
        : "";
      if (!claimedCode && !claimedName) {
        recordDefect(
          i,
          "MISSING_CLAIM_ASSERTION",
          `Claim #${i} constellation claim supplied neither claimedIauCode nor claimedIauName.`,
          claim
        );
        continue;
      }

      let rec = null;
      if (bodyKey) {
        const lookup = isNatalA ? truthSnapshot.natalByName : truthSnapshot.liveByName;
        rec = lookup[bodyKey] || null;
      } else if (toFiniteNumberOrNull(claim.eclLonDeg) !== null) {
        rec = reconcileTropicalAndIau({
          eclLonDeg: claim.eclLonDeg,
          jdUtc: truthSnapshot.observation?.jdUtc ?? J2000_JD,
          obliquityDeg: truthSnapshot.observation?.obliquityDeg ?? null,
          catalogs: opts.catalogs || null,
        });
      }

      if (!rec) {
        recordDefect(i, "MISSING_CONSTELLATION_SUBJECT", `Claim #${i} could not resolve subject for constellation check.`, claim);
        continue;
      }

      const trueCode = rec.astronomical?.iauCode;
      const trueName = rec.astronomical?.iauName;
      if (!trueCode) {
        recordDefect(
          i,
          "UNVERIFIED_IAU_CONSTELLATION",
          `Claim #${i} cannot be verified because truthSnapshot has no IAU constellation catalog loaded.`,
          claim
        );
        continue;
      }

      const codeMatches = claimedCode ? claimedCode.toLowerCase() === trueCode.toLowerCase() : true;
      const nameMatches = claimedName
        ? claimedName.toLowerCase() === String(trueName || "").toLowerCase() ||
          claimedName.toLowerCase() === trueCode.toLowerCase()
        : true;

      if (!codeMatches || !nameMatches) {
        const claimedMatchesTropicalNamesake =
          (claimedCode && claimedCode.toLowerCase() === rec.tropical.iauCode.toLowerCase()) ||
          (claimedName && claimedName.toLowerCase() === rec.tropical.signName.toLowerCase());

        const defectCode =
          rec.precessionReconciliation?.isOffset && claimedMatchesTropicalNamesake
            ? "PRECESSION_CONFLATION"
            : "CONSTELLATION_MISMATCH";

        recordDefect(
          i,
          defectCode,
          `Claim #${i} asserts IAU constellation "${claimedName || claimedCode}" for ${bodyKey || `${rec.tropical.eclLonDeg.toFixed(1)}°`}, but true IAU star host is ${trueName} (${trueCode}) while tropical sign is ${rec.tropical.signName}.`,
          claim,
          { expectedIauCode: trueCode, expectedIauName: trueName, actualClaim: claimedName || claimedCode }
        );
      }
    } else if (kind === "copy") {
      if (typeof claim.text === "string") {
        // Law 3 copy check: applying astrological aspect words in direct grammatical association
        // with any non-zodiac IAU constellation or fixed star (without false-positiving on sky landmarks)
        if (hasLaw3ConstellationAspectCopy(claim.text)) {
          recordDefect(
            i,
            "LAW3_CONSTELLATION_OR_STAR_ASPECT",
            `Claim #${i} copy attaches an astrological aspect term to a fixed IAU constellation or star (Law 3 violation).`,
            claim
          );
        }

        // Explicit planetary sign verification in prose copy against verified truthSnapshot
        const signMismatches = findCopySignMismatches(claim.text, truthSnapshot);
        for (const mm of signMismatches) {
          recordDefect(
            i,
            "COPY_SIGN_MISMATCH",
            `Claim #${i} copy asserts ${mm.scope === "live" ? "Live " : (mm.scope === "natal" ? "Natal " : "")}${mm.body} in ${mm.claimedSign}, but verified ephemeris is ${mm.expectedSign}${mm.degFormatted ? ` (${mm.degFormatted})` : ""}.`,
            claim,
            { expected: mm.expectedSign, actual: mm.claimedSign, body: mm.body }
          );
        }
      }
    }
  }

  return {
    totalClaims: claimList.length,
    passedClaims: claimList.length - failedIndices.size,
    defects,
    passed: defects.length === 0,
  };
}

// =============================================================================
// TIER 5 — FAIL-CLOSED TRUTH VETO ENFORCER
// =============================================================================

/**
 * Tier 5 Enforcer: issues a hard `VETO` on any single blocking defect or
 * malformed Tier 4 audit result.
 */
export function enforceTruthVeto(auditResult) {
  if (!auditResult || typeof auditResult !== "object" || !Array.isArray(auditResult.defects)) {
    const blockingDefects = [
      {
        index: -1,
        code: "INVALID_AUDIT_RESULT",
        severity: "blocking",
        message: "Tier 5 VETO: auditResult is missing or malformed.",
      },
    ];
    return {
      verdict: "VETO",
      blockingDefects,
      summary: "VETO: missing or malformed Tier 4 audit result.",
    };
  }

  const blockingDefects = auditResult.defects.filter((d) => d && d.severity !== "info");
  if (blockingDefects.length > 0) {
    const codes = [...new Set(blockingDefects.map((d) => d.code))].join(", ");
    return {
      verdict: "VETO",
      blockingDefects,
      summary: `VETO: ${blockingDefects.length} blocking truth defect(s) detected [${codes}].`,
    };
  }

  return {
    verdict: "PASS",
    blockingDefects: [],
    summary: `PASS: all ${auditResult.totalClaims ?? 0} truth claim(s) verified with 0 blocking defects.`,
  };
}
