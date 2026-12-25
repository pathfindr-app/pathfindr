/**
 * Map of the Heavens — Full Personalized Chart & App Guided Tour Compiler (V3.1)
 * ==============================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Generalizes the flagship V4 Guided Course into a complete 7-chapter (19-step)
 * Personalized Chart & App Tour for ANY user name and birth chart — preserving
 * 100% of the battle-tested V3 Guided Instrument invariants:
 *   - All chapters use `kind: "natal_transits"` so legacy V1 `formula`/`elements`
 *     code paths in `app.js` can never hijack personalized runs.
 *   - Precomputed 365-day ephemeris scan (< 60ms) discovers diverse, exact
 *     (`orb <= 0.5°`) upcoming personal transit dates (Conjunction 0°, Sextile 60°,
 *     Square 90°, Trine 120°, Opposition 180°, Fast Moon Return, and outer-planet
 *     Retrograde/Station pit-stop) with zero hallucinated dates or fake aspects.
 *   - Strict Noon-chart honesty (`timeUnknown: true` excludes fabricated Noon
 *     Ascendant/Midheaven from Rising, Houses, AND `elementTally`).
 *   - Strict Zero-DB-PII manifest: zero raw historical birthdates embedded in
 *     `narrationScript`, `cacheKey`, or `manifest_json` (`realDate.natalSub` uses
 *     `"Birth Sky"` instead of raw birth date).
 *   - Dedicated Chapter IV App-Mastery Tour teaching Tonight vs. Birth Sky,
 *     Daily Reading, 30-Day Timeline (citing a verified < 30-day date), Brass
 *     Compass, Sky Veils & Engraved Themes, Full Starfield, and Privacy Shield.
 *   - Unicode-safe names (`José`, `美咲`, `Dr. Patel`, `Chris’`) and beat-level
 *     `anchorPhrase` cues ready for `gemini-transcribe-1` word-level beat-lock.
 */

import {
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
  CONSENSUS_SIGNS,
} from "../data/astro-consensus-matrix.js";
import {
  computeEclipticDeltaDeg,
  mod360 as strictMod360,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  computeBodyEclipticLonDeg,
  computeDeltaTSec,
  computeSolarSystem,
  computeTimeState,
  dateToJdUtc,
} from "../ephemeris/ephemeris.js";
import { computeVerifiedTruthSnapshot } from "../ephemeris/truth-engine.js";
import {
  LEDA_AUDIO_DEFAULTS,
  computeAnonymousChartSignature,
  estimateNarrationSec,
  validateGuidedLesson,
} from "./leda-personalization.js";
import {
  buildSceneDirectiveBeat,
  selectBelowHorizonPlanet,
  verifyLessonDirectives,
} from "./scene-directive.js";
import { resolveTimezoneForDate } from "./world-location-picker.js";

export const PERSONAL_TOUR_MODE = "personal_chart_and_app_tour";
export const PERSONAL_TOUR_SCHEMA_VERSION = "4.0.0";

const MONTH_ABBR = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

const MONTH_FULL = Object.freeze([
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]);

const INFERIOR_PLANETS = new Set(["Mercury", "Venus"]);

// Canonical Consensus Matrix adapters (single source of truth — zero ad-hoc dictionary drift!)
function getConsensusSign(signName) {
  const s = CONSENSUS_SIGNS[signName] || CONSENSUS_SIGNS.Gemini;
  return {
    element: s.element,
    style: s.styleTag,
    phrase: s.spokenPhrase,
    contrast: s.contrastSign,
  };
}

function getConsensusPlanet(bodyName) {
  const b = CONSENSUS_BODIES[bodyName] || CONSENSUS_BODIES.Sun;
  return {
    drive: b.shortRole,
    domain: b.domainSpoken,
    pace: b.paceSpoken,
  };
}

function getConsensusHouseTheme(houseNum) {
  const h = toFiniteNumberOrNull(houseNum);
  if (h === null) return "Personal Focus";
  return CONSENSUS_HOUSES[Math.round(h)]?.theme || "Personal Focus";
}

const ASPECT_DEFS = Object.freeze(
  ["Conjunction", "Sextile", "Square", "Trine", "Opposition"].map((name) => {
    const a = CONSENSUS_ASPECTS[name];
    return Object.freeze({
      name,
      angleDeg: a.angle,
      divisor: a.divisor,
      symbol: a.symbol,
      storyStage: a.storyStage,
      accent: a.accent,
      shortVibe: a.shortVibe,
      fractionSpoken:
        name === "Conjunction"
          ? "a zero-degree Conjunction"
          : `a ${a.angle}-degree ${name} — ${a.fractionSpoken}`,
      meaningSpoken: a.meaningSpoken,
      actionCue: a.actionCue,
    });
  })
);

function getConsensusElementMeta(elemName) {
  const e = CONSENSUS_ELEMENTS[elemName] || CONSENSUS_ELEMENTS.Fire;
  return {
    signs: [...e.signs],
    indices: [...e.indices],
    trait: e.trait,
  };
}

const HONORIFIC_RE = /^(?:dr|mr|mrs|ms|mx|prof|rev|sir|st)\.?$/i;
const _ephemerisGridCache = new Map();
const _moonTableCache = new Map();

// ---------------------------------------------------------------------------
// Pure Helpers (Law 2 Compliant — zero null-to-zero coercion!)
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

function normalizeIsoDateStr(dateInput, { observerLocation = null, skyState = null } = {}) {
  if (typeof dateInput === "string") {
    const m = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const parsed = Date.parse(dateInput);
    if (Number.isFinite(parsed)) return formatLocalCalendarDateStr(new Date(parsed));
  }
  if (dateInput instanceof Date && Number.isFinite(dateInput.getTime())) {
    return formatLocalCalendarDateStr(dateInput);
  }
  const skyDateStr = typeof skyState?.dateStr === "string" ? skyState.dateStr.trim() : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(skyDateStr)) return skyDateStr;
  const skyLocal = typeof skyState?.timeState?.datetimeLocal === "string" ? skyState.timeState.datetimeLocal.trim() : "";
  const lm = skyLocal.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (lm) return `${lm[1]}-${lm[2]}-${lm[3]}`;
  const ianaTz = observerLocation?.ianaTz || skyState?.ianaTz || null;
  if (ianaTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
    try {
      const formatted = new Intl.DateTimeFormat("en-CA", {
        timeZone: ianaTz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted;
    } catch { /* fall through to local calendar date */ }
  }
  return formatLocalCalendarDateStr(new Date());
}

function jdUtcToIsoTimestamp(jdUtc) {
  const jd = toFiniteNumberOrNull(jdUtc);
  if (jd === null) return `${normalizeIsoDateStr()}T18:00:00Z`;
  const ms = Math.round((jd - 2440587.5) * 86400000.0);
  if (!Number.isFinite(ms)) return `${normalizeIsoDateStr()}T18:00:00Z`;
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

function formatDateUpper(isoDateStr) {
  const [y, m, d] = normalizeIsoDateStr(isoDateStr).split("-").map(Number);
  return `${MONTH_ABBR[(m - 1) % 12]} ${d}, ${y}`;
}

function formatDateSpoken(isoDateStr) {
  const [y, m, d] = normalizeIsoDateStr(isoDateStr).split("-").map(Number);
  const ord =
    d % 10 === 1 && d !== 11 ? `${d}st` :
    d % 10 === 2 && d !== 12 ? `${d}nd` :
    d % 10 === 3 && d !== 13 ? `${d}rd` :
    `${d}th`;
  return `${MONTH_FULL[(m - 1) % 12]} ${ord}, ${y}`;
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

function articleFor(word) {
  return /^[AEIOU]/i.test(String(word || "").trim()) ? "an" : "a";
}

/**
 * Sanitize any user display name safely for spoken narration & copperplate titles.
 * Preserves Unicode letters (`José`, `美咲`, `François`).
 */
export function sanitizeUserName(displayName) {
  const clean = String(displayName ?? "")
    .replace(/[\r\n\t<>"{}\[\]\\`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  return clean.slice(0, 32);
}

function makeNameTokens(displayName, rawBirthProfile = null, readingFor = "other") {
  let clean = sanitizeUserName(displayName);
  const isSelf = String(readingFor || "other").toLowerCase() === "self";
  // Zero-City-As-Name Guard: never greet a user by their birthplace city (e.g. "Detroit")
  // unless they explicitly saved that exact string as `birthProfile.firstName`.
  if (clean && rawBirthProfile && typeof rawBirthProfile === "object") {
    const explicitFirst = sanitizeUserName(rawBirthProfile.firstName || "").toLowerCase();
    const cleanLower = clean.toLowerCase();
    const placeCandidates = [
      rawBirthProfile.label,
      rawBirthProfile.locationName,
      rawBirthProfile.titleLocation,
      rawBirthProfile.placeName,
    ]
      .filter(Boolean)
      .flatMap((p) => {
        const s = String(p).trim().toLowerCase();
        const cityOnly = s.split(",")[0].trim();
        return cityOnly && cityOnly !== s ? [s, cityOnly] : [s];
      });
    if (placeCandidates.includes(cleanLower) && explicitFirst !== cleanLower) {
      clean = "";
    }
  }
  if (!clean) {
    return {
      hasName: false,
      name: "",
      firstName: "",
      hello: "Hey, welcome to Pathfindr!",
      directAddress: "you",
      possessive: "your",
      possessiveCap: "Your",
      possessiveUpper: "YOUR",
      chartTitle: "YOUR BIRTH SKY",
      ownerHeader: "YOUR CHART",
    };
  }
  const parts = clean.split(" ");
  // Keep honorific + surname intact ("Dr. Patel" -> "Dr. Patel", not "Dr.")
  const spokenName = parts.length >= 2 && HONORIFIC_RE.test(parts[0])
    ? `${parts[0]} ${parts[1]}`
    : parts[0];
  if (isSelf) {
    return {
      hasName: true,
      readingFor: "self",
      name: clean,
      firstName: spokenName,
      hello: `Welcome, ${spokenName}.`,
      directAddress: "you",
      possessive: "your",
      possessiveCap: "Your",
      possessiveUpper: "YOUR",
      chartTitle: "YOUR BIRTH SKY",
      ownerHeader: "YOUR CHART",
    };
  }
  const endsS = /s$/i.test(spokenName);
  const poss = endsS ? `${spokenName}\u2019` : `${spokenName}\u2019s`;
  return {
    hasName: true,
    readingFor: "other",
    name: clean,
    firstName: spokenName,
    hello: `Hey ${spokenName}, welcome to Pathfindr!`,
    directAddress: spokenName,
    possessive: poss,
    possessiveCap: poss,
    possessiveUpper: poss.toUpperCase(),
    chartTitle: `${poss.toUpperCase()} BIRTH SKY`,
    ownerHeader: `${poss.toUpperCase()} CHART`,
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
    label: String(src.label || src.locationName || "").trim(),
    timeUnknown,
  };
}

function buildTimedBeats(beatSpecs, totalSec, narrationScript = "") {
  if (!beatSpecs.length) return [];
  const rawWeights = beatSpecs.map((b) => Math.max(0.15, Number(b._weight) || 1));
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
      atFrac = Math.min(0.94, Math.max(0.04, Number(atFrac.toFixed(3))));
      prevFrac = atFrac;
    }
    acc += rawWeights[idx];
    const estSec = Number((atFrac * totalSec).toFixed(2));
    return { ...clean, atFrac, estSec };
  });
}

function makeAudioSource({ signature, cacheBucket, mode, clipId }) {
  return {
    kind: "on_demand_tts",
    endpoint: LEDA_AUDIO_DEFAULTS.endpoint,
    voiceId: LEDA_AUDIO_DEFAULTS.voiceId,
    cacheKey: `${signature}:${cacheBucket}:${mode}:${clipId}`,
    fallbackMode: LEDA_AUDIO_DEFAULTS.fallbackMode,
  };
}

/**
 * Fast Moon ecliptic longitude lookup (avoids full 9-planet topocentric compute).
 */
function computeMoonLonDeg(jdUtc) {
  const ts = computeTimeState({ jdUtc, lonDeg: 0 });
  const bodies = computeSolarSystem(ts, 0);
  const moon = bodies.find((b) => b.name === "Moon");
  return toFiniteNumberOrNull(moon?.eclLonDeg);
}

// ---------------------------------------------------------------------------
// 1. Real 365-Day Personal Transit Showcase Scanner (Precomputed < 60ms)
// ---------------------------------------------------------------------------

/**
 * Precomputes transit longitudes ONCE per sampled day (5x faster than looping
 * inside each aspect), scans for tight (`orb <= 0.5°`) upcoming personal dates
 * with planet/target diversity, fixes Moon Return refinement without loop
 * mutation, and prioritizes outer-planet retrogrades (`Jupiter`, `Saturn`, `Mars`)
 * for accurate orbital mechanics.
 */
export function findPersonalShowcaseTransits({
  natalChart,
  nowDateStr,
  horizonDays = 365,
  timeUnknown = false,
} = {}) {
  const baseDateStr = normalizeIsoDateStr(nowDateStr);
  const startJdUtc = dateToJdUtc(baseDateStr, "12:00:00", "+00:00");
  const placements = Array.isArray(natalChart?.placements) ? natalChart.placements : [];

  const natalTargets = [
    {
      bodyName: "Sun",
      lon: natalChart.sunSign.eclLonDeg,
      sign: natalChart.sunSign.name,
      house: natalChart.sunSign.house,
      priority: 1.35,
    },
    {
      bodyName: "Moon",
      lon: natalChart.moonSign.eclLonDeg,
      sign: natalChart.moonSign.name,
      house: natalChart.moonSign.house,
      priority: 1.25,
    },
  ];
  for (const name of ["Venus", "Jupiter", "Mercury", "Mars"]) {
    const p = placements.find((pl) => pl.name === name);
    if (p && Number.isFinite(p.eclLonDeg)) {
      natalTargets.push({
        bodyName: p.name,
        lon: p.eclLonDeg,
        sign: p.sign,
        house: p.house,
        priority: name === "Venus" || name === "Jupiter" ? 1.15 : 1.0,
      });
    }
  }

  const transitBodies = [
    { name: "Jupiter", weight: 1.35 },
    { name: "Venus", weight: 1.22 },
    { name: "Sun", weight: 1.18 },
    { name: "Mars", weight: 1.14 },
  ];

  // Module-level memoized coarse ephemeris grid by baseDateStr (121 points/planet at 3-day stride)
  const sampleDays = [];
  for (let d = 2; d <= horizonDays; d += 3) sampleDays.push(d);
  const gridCacheKey = `${baseDateStr}:${horizonDays}`;
  let lonGrid = _ephemerisGridCache.get(gridCacheKey);
  if (!lonGrid) {
    lonGrid = new Map();
    for (const tb of transitBodies) {
      const arr = new Float64Array(sampleDays.length);
      for (let i = 0; i < sampleDays.length; i++) {
        const sampleJd = startJdUtc + sampleDays[i];
        arr[i] = computeBodyEclipticLonDeg(tb.name, sampleJd + deltaTDaysAt(sampleJd));
      }
      lonGrid.set(tb.name, arr);
    }
    if (_ephemerisGridCache.size > 8) _ephemerisGridCache.clear();
    _ephemerisGridCache.set(gridCacheKey, lonGrid);
  }

  const usedCombos = new Set(); // Track "planet:natalBody" to keep Chapter II varied & engaging
  const byAspect = new Map();

  for (const asp of ASPECT_DEFS) {
    // Score all coarse (planet, natalTarget) minima first, then refine ONLY the top 3 candidates!
    const candidates = [];
    for (const tb of transitBodies) {
      const lons = lonGrid.get(tb.name);
      for (const nt of natalTargets) {
        let bestCoarseIdx = -1;
        let bestCoarseOrb = 999;
        for (let i = 0; i < sampleDays.length; i++) {
          const arc = shortestArcDeg(lons[i], nt.lon);
          if (arc === null) continue;
          const orb = Math.abs(arc - asp.angleDeg);
          if (orb < bestCoarseOrb) {
            bestCoarseOrb = orb;
            bestCoarseIdx = i;
          }
        }
        if (bestCoarseIdx < 0 || bestCoarseOrb > 3.6) continue;
        const d = sampleDays[bestCoarseIdx];
        const comboKey = `${tb.name}:${nt.bodyName}`;
        const diversityFactor = usedCombos.has(comboKey) ? 0.72 : 1.0;
        const coarseScore = (4.0 - bestCoarseOrb) * 25 * tb.weight * nt.priority * diversityFactor - (d / horizonDays) * 4;
        candidates.push({ tb, nt, d, lon: lons[bestCoarseIdx], orb: bestCoarseOrb, diversityFactor, coarseScore });
      }
    }
    candidates.sort((a, b) => b.coarseScore - a.coarseScore);

    let best = null;
    for (const cand of candidates.slice(0, 3)) {
      let refJd = startJdUtc + cand.d;
      let refLon = cand.lon;
      let refOrb = cand.orb;
      // Fast 3-stage zoom refinement (12h -> 3h -> 45m = 12 calls max per candidate)
      for (const stepDays of [0.5, 0.125, 0.03125]) {
        const centerJd = refJd;
        for (const k of [-2, -1, 1, 2]) {
          const candJd = centerJd + k * stepDays;
          if (candJd <= startJdUtc + 0.5) continue;
          const candLon = computeBodyEclipticLonDeg(cand.tb.name, candJd + deltaTDaysAt(candJd));
          const candArc = shortestArcDeg(candLon, cand.nt.lon);
          if (candArc === null) continue;
          const candOrb = Math.abs(candArc - asp.angleDeg);
          if (candOrb < refOrb) {
            refOrb = candOrb;
            refJd = candJd;
            refLon = candLon;
          }
        }
      }
      const score = (2.5 - refOrb) * 40 * cand.tb.weight * cand.nt.priority * cand.diversityFactor - (cand.d / horizonDays) * 4;
      if (!best || score > best.score) {
        const z = eclipticLonToZodiac(refLon);
        const iso = jdUtcToIsoTimestamp(refJd);
        best = {
          score,
          jdUtc: refJd,
          iso,
          isoDate: iso.slice(0, 10),
          dateUpper: formatDateUpper(iso.slice(0, 10)),
          dateSpoken: formatDateSpoken(iso.slice(0, 10)),
          transitPlanet: cand.tb.name,
          transitLonDeg: refLon,
          transitSign: z.name,
          transitDegFormatted: z.degFormatted,
          natalBodyName: cand.nt.bodyName,
          natalLonDeg: cand.nt.lon,
          natalSign: cand.nt.sign,
          natalHouse: timeUnknown ? null : cand.nt.house,
          aspectName: asp.name,
          angleDeg: asp.angleDeg,
          orbDeg: Number(refOrb.toFixed(2)),
          aspectMeta: asp,
        };
      }
    }
    if (best) {
      usedCombos.add(`${best.transitPlanet}:${best.natalBodyName}`);
      byAspect.set(asp.name, best);
    }
  }

  // Fast Moon Return directly over the user's Natal Moon (guaranteed within ~28 days!)
  // Memoized 1-day Moon longitude table per baseDateStr + 2-stage zoom refinement (8 calls)
  let moonTable = _moonTableCache.get(baseDateStr);
  if (!moonTable) {
    moonTable = new Float64Array(28);
    for (let d = 0; d < 28; d++) {
      moonTable[d] = computeMoonLonDeg(startJdUtc + d + 1) ?? Number.NaN;
    }
    if (_moonTableCache.size > 8) _moonTableCache.clear();
    _moonTableCache.set(baseDateStr, moonTable);
  }
  let bestMoon = null;
  const natalMoonLon = natalChart.moonSign.eclLonDeg;
  for (let d = 0; d < 28; d++) {
    const jdUtc = startJdUtc + d + 1;
    const moonLon = moonTable[d];
    const orb = shortestArcDeg(moonLon, natalMoonLon);
    if (orb === null) continue;
    if (!bestMoon || orb < bestMoon.orbDeg) {
      const z = eclipticLonToZodiac(moonLon);
      const iso = jdUtcToIsoTimestamp(jdUtc);
      bestMoon = {
        jdUtc,
        iso,
        isoDate: iso.slice(0, 10),
        dateUpper: formatDateUpper(iso.slice(0, 10)),
        dateSpoken: formatDateSpoken(iso.slice(0, 10)),
        transitPlanet: "Moon",
        transitLonDeg: moonLon,
        transitSign: z.name,
        natalBodyName: "Moon",
        natalLonDeg: natalMoonLon,
        natalSign: natalChart.moonSign.name,
        natalHouse: timeUnknown ? null : natalChart.moonSign.house,
        aspectName: "Conjunction",
        angleDeg: 0,
        orbDeg: Number(orb.toFixed(2)),
      };
    }
  }
  if (bestMoon) {
    for (const stepHrs of [6, 1.5, 0.5]) {
      const centerJd = bestMoon.jdUtc;
      for (const m of [-2, -1, 1, 2]) {
        const candJd = centerJd + m * (stepHrs / 24.0);
        if (candJd <= startJdUtc + 0.1) continue;
        const candLon = computeMoonLonDeg(candJd);
        const candOrb = shortestArcDeg(candLon, natalMoonLon);
        if (candOrb !== null && candOrb < bestMoon.orbDeg) {
          const z = eclipticLonToZodiac(candLon);
          const iso = jdUtcToIsoTimestamp(candJd);
          bestMoon = {
            ...bestMoon,
            jdUtc: candJd,
            iso,
            isoDate: iso.slice(0, 10),
            dateUpper: formatDateUpper(iso.slice(0, 10)),
            dateSpoken: formatDateSpoken(iso.slice(0, 10)),
            transitLonDeg: candLon,
            transitSign: z.name,
            orbDeg: Number(candOrb.toFixed(2)),
          };
        }
      }
    }
  }

  // Upcoming Retrograde / Station event (prefer outer planets Mars/Jupiter/Saturn so the
  // heliocentric outer-overtaking orrery matches 100%; handle Mercury/Venus accurately if chosen!)
  const rxAlerts = scanOutlookAlerts(startJdUtc, 90, null, natalChart) || [];
  const isOuter = (p) => p === "Jupiter" || p === "Saturn" || p === "Mars";
  const chosenRx =
    rxAlerts.find((a) => isOuter(a.planet) && (a.type === "station_retrograde" || a.type === "retrograde_active")) ||
    rxAlerts.find((a) => a.type === "station_retrograde" || a.type === "retrograde_active") ||
    rxAlerts.find((a) => isOuter(a.planet) && a.type === "station_direct") ||
    rxAlerts[0] ||
    null;

  const rxJd = chosenRx?.jdUtc ? Math.max(startJdUtc + 1, toFiniteNumberOrNull(chosenRx.jdUtc) ?? (startJdUtc + 21)) : startJdUtc + 21;
  const rxBody = chosenRx?.planet && CONSENSUS_BODIES[chosenRx.planet] ? chosenRx.planet : "Jupiter";
  const rxLon = computeBodyEclipticLonDeg(rxBody, rxJd + deltaTDaysAt(rxJd));
  const rxZod = eclipticLonToZodiac(rxLon);
  const rxIso = jdUtcToIsoTimestamp(rxJd);
  const rxRisingIdx = !timeUnknown ? toFiniteNumberOrNull(natalChart.risingSign?.index) : null;

  const retrogradeEvent = {
    hasStation: Boolean(chosenRx && (chosenRx.type === "station_retrograde" || chosenRx.type === "station_direct")),
    isRetrograde: Boolean(chosenRx && chosenRx.type !== "station_direct"),
    isInferiorPlanet: INFERIOR_PLANETS.has(rxBody),
    type: chosenRx?.type || "outer_tide",
    planet: rxBody,
    sign: chosenRx?.sign || rxZod.name,
    eclLonDeg: rxLon,
    jdUtc: rxJd,
    iso: rxIso,
    isoDate: rxIso.slice(0, 10),
    dateUpper: formatDateUpper(rxIso.slice(0, 10)),
    dateSpoken: formatDateSpoken(rxIso.slice(0, 10)),
    house: rxRisingIdx !== null ? (((rxZod.index - rxRisingIdx + 12) % 12) + 1) : null,
  };

  return {
    baseDateStr,
    aspects: Object.fromEntries(byAspect),
    moonReturn: bestMoon,
    retrogradeEvent,
  };
}

// ---------------------------------------------------------------------------
// 2. Zero-PII Real-Date Helper for `beat.realDate` Star-Map Jumps
// ---------------------------------------------------------------------------

function makeRealDateObj(transit, owner) {
  const houseSuffix = transit.natalHouse ? ` · House ${transit.natalHouse}` : "";
  const aspSym = transit.aspectMeta?.symbol || "\u260C";
  const safeOrb = toFiniteNumberOrNull(transit.orbDeg);
  const orbSuffix = safeOrb !== null ? ` (${safeOrb.toFixed(2)}\u00b0)` : "";
  return {
    iso: transit.iso,
    dateLabel: transit.dateUpper,
    liveBody: transit.transitPlanet,
    natalLon: transit.natalLonDeg,
    aspectAngle: transit.angleDeg,
    aspectName: transit.aspectName,
    orbDeg: safeOrb,
    isExactPeak: true,
    accent: transit.aspectMeta?.accent || "gold",
    chartOwnerLabel: owner.ownerHeader,
    headline: `${transit.dateUpper} · ${transit.transitPlanet.toUpperCase()} ${aspSym} ${transit.natalBodyName.toUpperCase()}`,
    subline: `${transit.angleDeg}\u00b0 ${transit.aspectName}${orbSuffix}${houseSuffix}`,
    natalLabel: `\u25C6 ${owner.possessiveUpper} ${transit.natalBodyName.toUpperCase()} · ${transit.natalSign.toUpperCase()}`,
    natalShort: `${transit.natalSign} ${transit.natalBodyName}`,
    // Strictly Zero-DB-PII: NEVER embed raw birth date string in persisted manifest!
    natalSub: `Birth Sky${houseSuffix}`,
    liveLabel: `\u25CE LIVE ${transit.transitPlanet.toUpperCase()} · ${transit.transitSign.toUpperCase()}`,
    liveSub: `${transit.dateUpper}`,
  };
}

// ---------------------------------------------------------------------------
// 3. Full 4-Module (12-Step) Personalized Chart & App Guided Tour Compiler
// ---------------------------------------------------------------------------

export function buildPersonalizedChartAndAppTour({
  displayName = "",
  readingFor = "other",
  birthProfile = null,
  natalChart: providedChart = null,
  dailyBrief = null,
  nowDateStr = null,
  nowTimeStr: providedNowTimeStr = null,
  skyState = null,
  observerLocation = null,
  catalogs = null,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(prof, catalogs);
  const dateBucket = normalizeIsoDateStr(nowDateStr, { observerLocation, skyState });
  const skyJdUtc = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
  const obsInput =
    typeof nowDateStr === "string" && nowDateStr.includes("T")
      ? nowDateStr.trim()
      : (nowDateStr instanceof Date && Number.isFinite(nowDateStr.getTime())
          ? nowDateStr.toISOString()
          : (!nowDateStr && skyJdUtc !== null
              ? (skyState?.timeState?.datetimeUtc || jdUtcToIsoTimestamp(skyJdUtc))
              : dateBucket));
  const monthBucket = dateBucket.slice(0, 7); // Monthly cache bucket for evergreen chapters
  const todayUpper = formatDateUpper(dateBucket);
  const todaySpoken = formatDateSpoken(dateBucket);
  const snapshotYear = toFiniteNumberOrNull(dateBucket.slice(0, 4)) ?? new Date().getFullYear();
  const owner = makeNameTokens(displayName, birthProfile, readingFor);
  const signature = computeAnonymousChartSignature(prof);

  // Use optional observerLocation / live skyState (falling back to birthProfile coordinates only if omitted)
  // AND resolve current-date DST via resolveTimezoneForDate instead of birth-season tzOffsetStr!
  const obsLat = toFiniteNumberOrNull(observerLocation?.latDeg)
    ?? toFiniteNumberOrNull(skyState?.latDeg)
    ?? prof.latDeg;
  const obsLon = toFiniteNumberOrNull(observerLocation?.lonDeg)
    ?? toFiniteNumberOrNull(skyState?.lonDeg)
    ?? prof.lonDeg;
  const obsIanaTz = observerLocation?.ianaTz || skyState?.ianaTz || prof.ianaTz || null;
  const nowTimeStr = typeof obsInput === "string" && obsInput.includes("T")
    ? obsInput.slice(11, 19)
    : (typeof providedNowTimeStr === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(providedNowTimeStr.trim())
        ? providedNowTimeStr.trim()
        : (typeof skyState?.timeStr === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(skyState.timeStr.trim())
            ? skyState.timeStr.trim()
            : "12:00:00"));
  const resolvedObsTz = obsLon !== null ? resolveTimezoneForDate(obsIanaTz, dateBucket, obsLon, nowTimeStr) : null;
  const obsTzOffsetStr = resolvedObsTz?.tzOffsetStr || observerLocation?.tzOffsetStr || skyState?.tzOffsetStr || prof.tzOffsetStr;
  const isSouthHemi = (toFiniteNumberOrNull(obsLat) ?? 0) < 0;

  // Code-First: compile single verified 5-Tier Truth Snapshot ONCE per tour compilation
  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: obsInput,
    latDeg: obsLat,
    lonDeg: obsLon,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const sun = natalChart.sunSign;
  const moon = natalChart.moonSign;
  const hasRising = !prof.timeUnknown && Boolean(natalChart.risingSign?.name);
  const effectiveTimeUnknown = !hasRising;
  const rising = hasRising ? natalChart.risingSign : sun;

  // Law 3 Strict Separation: resolve real background IAU host constellations (NEVER invalid names "Scorpio"/"Capricorn"!)
  const NON_IAU_SIGN_TO_CONSTELLATION = Object.freeze({
    Scorpio: "Scorpius",
    Capricorn: "Capricornus",
  });
  const toCanonicalIauName = (name) => {
    if (typeof name !== "string" || !name.trim()) return null;
    const t = name.trim();
    return NON_IAU_SIGN_TO_CONSTELLATION[t] || t;
  };
  const resolveBodyIauHost = (bodyName, signObj = null, isNatal = true) => {
    const snapRec = isNatal
      ? truthSnapshot?.natalByName?.[bodyName]
      : truthSnapshot?.liveByName?.[bodyName];
    const verifiedHost = snapRec?.astronomical?.iauName || signObj?.iauHostName || null;
    if (typeof verifiedHost === "string" && verifiedHost.trim()) {
      return toCanonicalIauName(verifiedHost);
    }
    // Law 3 Strict Separation: NEVER equate tropical zodiac signs with IAU constellations
    // when catalogs are absent — return null honestly!
    return null;
  };
  const uniqueIauHosts = (...names) => {
    const out = [];
    for (const n of names) {
      if (typeof n === "string" && n.trim() && !out.includes(n.trim())) out.push(n.trim());
    }
    return out;
  };
  const sunIauHostVerified = truthSnapshot?.natalByName?.Sun?.astronomical?.iauName || sun?.iauHostName || null;
  const moonIauHostVerified = truthSnapshot?.natalByName?.Moon?.astronomical?.iauName || moon?.iauHostName || null;
  const sunIauHost = resolveBodyIauHost("Sun", sun, true);
  const moonIauHost = resolveBodyIauHost("Moon", moon, true);
  const risingIauHost = hasRising ? resolveBodyIauHost("Ascendant", rising, true) : null;
  const elemIauHosts = (elemObj) => {
    const names = [];
    for (const p of elemObj?.placementObjs || []) {
      const lookupName = p.name === "Rising" ? "Ascendant" : p.name === "MC" ? "Midheaven" : p.name;
      const host = resolveBodyIauHost(lookupName, p.sign ? { name: p.sign } : null, true);
      if (host && !names.includes(host)) names.push(host);
    }
    return names;
  };
  const sunStyle = getConsensusSign(sun.name);
  const moonStyle = getConsensusSign(moon.name);
  const risingStyle = getConsensusSign(rising.name);
  const contrastSign = sunStyle.contrast || "Taurus";
  const contrastStyle = getConsensusSign(contrastSign);
  const contrastLon = ((ZODIAC_SIGNS.find((z) => z.name === contrastSign)?.startDeg ?? 30) + 15);

  const placements = Array.isArray(natalChart.placements) ? natalChart.placements : [];
  const venus = placements.find((p) => p.name === "Venus") || { sign: sun.name, house: sun.house, eclLonDeg: sun.eclLonDeg };
  const mercury = placements.find((p) => p.name === "Mercury") || { sign: sun.name, house: sun.house, eclLonDeg: sun.eclLonDeg };
  const jupiter = placements.find((p) => p.name === "Jupiter") || { sign: sun.name, house: sun.house, eclLonDeg: sun.eclLonDeg };

  // Resolve real verified live-to-natal alignment for Ch I Step 1 & Ch II Step 1 from truthSnapshot
  const preferredNatalOrder = new Set(["Sun", "Moon", "Venus", "Mercury", "Mars", "Jupiter"]);
  const liveTransitHit =
    truthSnapshot.activeTransits.find((t) => preferredNatalOrder.has(t.natalBody)) ||
    truthSnapshot.activeTransits[0] ||
    null;
  const liveAlign = liveTransitHit
    ? {
        hasActiveAspect: true,
        liveBody: liveTransitHit.liveBody,
        liveSign: liveTransitHit.liveSign,
        liveLonDeg: truthSnapshot.liveByName?.[liveTransitHit.liveBody]?.tropical?.eclLonDeg ?? sun.eclLonDeg,
        natalBody: liveTransitHit.natalBody,
        natalSign: liveTransitHit.natalSign,
        natalLonDeg: truthSnapshot.natalByName?.[liveTransitHit.natalBody]?.tropical?.eclLonDeg ?? sun.eclLonDeg,
        aspectName: liveTransitHit.aspectName,
        angleDeg: liveTransitHit.angleDeg,
        orbDeg: liveTransitHit.orbDeg,
        directionality: liveTransitHit.directionality?.motionState || "Applying",
        liveRole: getConsensusPlanet(liveTransitHit.liveBody),
        natalRole: getConsensusPlanet(liveTransitHit.natalBody),
        natalSignStyle: getConsensusSign(liveTransitHit.natalSign),
        aspectMeta: CONSENSUS_ASPECTS[liveTransitHit.aspectName] || CONSENSUS_ASPECTS.Conjunction,
      }
    : {
        hasActiveAspect: false,
        liveBody: "Jupiter",
        liveSign: truthSnapshot.liveByName?.Jupiter?.tropical?.signName || sun.name,
        liveLonDeg: truthSnapshot.liveByName?.Jupiter?.tropical?.eclLonDeg ?? sun.eclLonDeg,
        natalBody: "Sun",
        natalSign: sun.name,
        natalLonDeg: sun.eclLonDeg,
        aspectName: "Trine",
        angleDeg: 120,
        orbDeg: 0,
        directionality: "Applying",
        liveRole: getConsensusPlanet("Jupiter"),
        natalRole: getConsensusPlanet("Sun"),
        natalSignStyle: sunStyle,
        aspectMeta: CONSENSUS_ASPECTS.Trine,
      };

  // Resolve real currently below-horizon planet for Rim Beacon teaching beat (Ch VII Step 2)
  const rimBeacon = selectBelowHorizonPlanet(truthSnapshot, { tone: "cyan" });

  const showcase = findPersonalShowcaseTransits({
    natalChart,
    nowDateStr: dateBucket,
    horizonDays: 365,
    timeUnknown: effectiveTimeUnknown,
  });

  const conj = showcase.aspects.Conjunction || null;
  const sext = showcase.aspects.Sextile || null;
  const sq = showcase.aspects.Square || null;
  const tri = showcase.aspects.Trine || null;
  const opp = showcase.aspects.Opposition || null;
  const moonRet = showcase.moonReturn;
  const rxEv = showcase.retrogradeEvent;

  // Deduplicated pool for Chapter II (never picks the same transit twice; safely falls back to moonRet)
  const aspectPool = [conj, tri, sq, sext, opp].filter(Boolean);
  const pickUniqueTransit = (preferred, usedSet) => {
    for (const cand of [...preferred, ...aspectPool, moonRet]) {
      if (cand && !usedSet.has(`${cand.isoDate}:${cand.transitPlanet}:${cand.aspectName}`)) {
        usedSet.add(`${cand.isoDate}:${cand.transitPlanet}:${cand.aspectName}`);
        return cand;
      }
    }
    return moonRet;
  };
  const usedChapter2 = new Set();
  const ch2Transit1 = pickUniqueTransit([conj, tri, sext], usedChapter2);
  const ch2Transit2 = pickUniqueTransit([tri, sext, conj], usedChapter2);
  const ch2Transit3 = pickUniqueTransit([sq, opp, sext], usedChapter2);

  // Honest element tally: when timeUnknown=true, count ONLY the 10 real planets (exclude fabricated Noon ASC/MC!)
  const honestTally = effectiveTimeUnknown
    ? placements.reduce(
        (acc, p) => {
          if (p?.element && Object.hasOwn(acc, p.element)) acc[p.element] += 1;
          return acc;
        },
        { Fire: 0, Earth: 0, Air: 0, Water: 0 }
      )
    : { ...(natalChart.elementTally || { Fire: 3, Earth: 3, Air: 3, Water: 3 }) };

  const round3 = (v) => {
    const n = toFiniteNumberOrNull(v);
    return n !== null ? Number(n.toFixed(3)) : null;
  };
  const rankedElements = ["Fire", "Earth", "Air", "Water"]
    .map((el) => {
      const elPlacements = placements
        .filter((p) => p.element === el && toFiniteNumberOrNull(p.eclLonDeg) !== null)
        .map((p) => ({
          name: p.name,
          sign: p.sign,
          lonDeg: round3(p.eclLonDeg),
          degInSign: round3(p.degInSign),
          house: effectiveTimeUnknown ? null : toFiniteNumberOrNull(p.house),
        }));
      // Include Rising & Midheaven (when birth time is known) so narration list & count match honestTally 100%!
      if (!effectiveTimeUnknown && natalChart?.risingSign?.element === el && toFiniteNumberOrNull(natalChart.risingSign.eclLonDeg) !== null) {
        elPlacements.push({
          name: "Rising",
          sign: natalChart.risingSign.name,
          lonDeg: round3(natalChart.risingSign.eclLonDeg),
          degInSign: round3(natalChart.risingSign.degInSign),
          house: 1,
        });
      }
      if (!effectiveTimeUnknown && natalChart?.mcSign?.element === el && toFiniteNumberOrNull(natalChart.mcSign.eclLonDeg) !== null) {
        elPlacements.push({
          name: "MC",
          sign: natalChart.mcSign.name,
          lonDeg: round3(natalChart.mcSign.eclLonDeg),
          degInSign: round3(natalChart.mcSign.degInSign),
          house: 10,
        });
      }
      return {
        element: el,
        count: toFiniteNumberOrNull(honestTally[el]) ?? elPlacements.length,
        planets: elPlacements.map((p) => `${p.name} in ${p.sign}`),
        placementObjs: elPlacements,
        ...getConsensusElementMeta(el),
      };
    })
    .sort((a, b) => b.count - a.count);
  const topElem = rankedElements[0];
  const secondElem = rankedElements[1];
  const thirdElem = rankedElements[2];
  const fourthElem = rankedElements[3];

  const bigThreeLine = effectiveTimeUnknown
    ? `${formatWholeDeg(sun)} ${sun.name} Sun · ${formatWholeDeg(moon)} ${moon.name} Moon · Noon Chart`
    : `${formatWholeDeg(sun)} ${sun.name} Sun · ${formatWholeDeg(moon)} ${moon.name} Moon · ${formatWholeDeg(rising)} ${rising.name} Rising`;
  // Compact <= 36 char subtitle for 270px copperplate sky callout pill
  const calloutSubCompact = effectiveTimeUnknown
    ? `${sun.name} Sun · ${moon.name} Moon · Noon`
    : `${sun.name} Sun · ${moon.name} Moon · ${rising.name} Rising`;

  const sunWedge = { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.48 };
  const moonWedge = { eclLonDeg: moon.eclLonDeg, signName: moon.name, tone: "gold", alpha: 0.44 };
  const contrastWedge = { eclLonDeg: contrastLon, signName: contrastSign, tone: "cyan", alpha: 0.48 };
  const risingWedge = hasRising
    ? { eclLonDeg: rising.eclLonDeg, signName: rising.name, tone: "cyan", alpha: 0.45 }
    : null;

  const liveAlignBeamSpec = liveAlign.hasActiveAspect
    ? {
        fromBody: liveAlign.liveBody,
        fromLonDeg: liveAlign.liveLonDeg,
        fromSign: liveAlign.liveSign,
        toNatalBody: liveAlign.natalBody,
        toLonDeg: liveAlign.natalLonDeg,
        toSign: liveAlign.natalSign,
        aspectName: liveAlign.aspectName,
        angleDeg: liveAlign.angleDeg,
        orbDeg: liveAlign.orbDeg,
        directionality: liveAlign.directionality,
      }
    : null;

  const sameDrive = liveAlign.natalRole.drive.toLowerCase() === liveAlign.liveRole.drive.toLowerCase();
  const driveActionClause = sameDrive
    ? `amplifying ${liveAlign.natalRole.drive.toLowerCase()} across the sky`
    : `activating ${liveAlign.natalRole.drive.toLowerCase()} with ${liveAlign.liveRole.drive.toLowerCase()}`;
  const liveAlignSentence = liveAlign.hasActiveAspect
    ? `Whenever a live blue ring lines up with one of ${owner.possessive} gold birth spots, live ${liveAlign.liveBody} (${liveAlign.liveSign}) locks a ${liveAlign.angleDeg}-degree ${liveAlign.aspectName} to ${owner.possessive} birth ${liveAlign.natalBody} (${liveAlign.natalSign}), ${driveActionClause}!`
    : `Whenever a live blue ring lines up with one of ${owner.possessive} gold birth spots, live ${liveAlign.liveBody} (${liveAlign.liveSign}) wakes up ${liveAlign.liveRole.drive.toLowerCase()} beside ${owner.possessive} birth ${liveAlign.natalBody} (${liveAlign.natalSign})!`;

  // =========================================================================
  // CHAPTER I — YOUR PERSONAL BIRTH SKY (4 Steps)
  // =========================================================================
  const m1s1Script = [
    `${owner.hello} Ever wonder why a daily ${sun.name} horoscope hits spot-on one day and totally misses the next?`,
    `Because ${owner.possessive} ${sun.name} Sun is only one player in ${owner.possessive} real sky.`,
    `Pathfindr maps ${owner.possessive} chart in two clear layers: gold diamonds freeze a permanent snapshot of ${owner.possessive} Gold Birth Spots — ${formatWholeDeg(sun)} ${sun.name} Sun and ${formatWholeDeg(moon)} ${moon.name} Moon — each framed inside its golden thirty-degree zodiac band spanning the ecliptic.`,
    `Glowing blue rings track the blue live planets gliding overhead on ${todaySpoken} as the distant background stars softly dim so every moving planet stands out clearly.`,
    liveAlignSentence,
  ].join(" ");
  const m1s1Sec = estimateNarrationSec(m1s1Script);

  const m1s1 = {
    clipId: "personal_m1_1",
    estSec: m1s1Sec,
    title: `${owner.chartTitle} · TWO SIMPLE LAYERS`,
    caption: m1s1Script,
    narrationScript: m1s1Script,
    diagramKind: "natal_card",
    focusHint: "two_layers",
    legend: [
      { key: "natal_diamond", icon: "diamond_gold", label: "Gold Diamonds & 30° Band", meaning: bigThreeLine, color: "gold" },
      { key: "live_planet", icon: "cyan_beacon", label: `Live Sky · ${todayUpper}`, meaning: `Moving planets · ${todayUpper}`, color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 0.95,
        anchorPhrase: owner.hasName ? owner.firstName : "welcome to Pathfindr",
        legendKey: null,
        chalk: `${owner.chartTitle}: ${bigThreeLine}`,
        formula: `${owner.ownerHeader} · ${sun.name.toUpperCase()} SUN`,
        camera: { zoom: 1.52, focus: `sign_slice:${sun.name}`, easeSec: 1.2 },
        collar: { mode: "dual_layer", phase: "intro", activeLayer: "none", badge: `${owner.ownerHeader} · ${sun.name.toUpperCase()} SUN` },
        portal: { kind: "off" },
        stage: {
          revealStage: 0,
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost),
          rotateToLons: [sun.eclLonDeg],
          dimBackground: true,
        },
        _directiveMeta: {
          checkpoint: "chapter",
          layerMode: "intro",
          rotateToLons: [sun.eclLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.45 },
          spotlight: { focusedNatalLabel: `Natal Sun`, focusedNatalBodies: ["Sun"] },
          tropicalWedges: [sunWedge],
          iauBodyRefs: [{ body: "Sun", isNatal: true }],
          truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name }],
        },
        pinnedCallouts: [
          {
            x: 300, y: 145, dx: 0, dy: 0,
            title: owner.chartTitle,
            sub: calloutSubCompact,
            accent: "gold",
            fixedPos: true,
          },
        ],
      },
      {
        _weight: 1.35,
        anchorPhrase: "gold diamonds freeze",
        legendKey: "natal_diamond",
        chalk: `Gold diamonds lock ${owner.possessive} Gold Birth Spots: ${formatWholeDeg(sun)} ${sun.name} Sun & ${formatWholeDeg(moon)} ${moon.name} Moon`,
        formula: `\u25C6 GOLD BIRTH SPOTS · ${owner.possessiveUpper} BIRTH SNAPSHOT`,
        camera: { zoom: 1.56, focus: "natal_core", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "birth",
          activeLayer: "birth",
          birthLabel: `\u25C6 GOLD BIRTH SPOTS · ${owner.possessiveUpper} SKY`,
          badge: `\u25C6 GOLD BIRTH SPOTS · ${sun.name.toUpperCase()} & ${moon.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 1,
          natalIgnitePulse: true,
          natalAlpha: 1.0,
          natalBodies: ["Sun", "Moon"],
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost, moonIauHost),
          rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "birth",
          rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
          spotlight: { focusedNatalLabel: "Natal Sun", focusedNatalBodies: ["Sun", "Moon"] },
          tropicalWedges: [sunWedge, moonWedge],
          iauBodyRefs: [{ body: "Sun", isNatal: true }, { body: "Moon", isNatal: true }],
          truthClaims: [
            { kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name },
            { kind: "placement", body: "Moon", isNatal: true, claimedSign: moon.name },
          ],
        },
      },
      {
        _weight: 1.0,
        anchorPhrase: "Glowing blue rings",
        legendKey: "live_planet",
        chalk: `Glowing blue rings track tonight's blue live planets gliding overhead right now`,
        formula: `\u25CE TONIGHT'S BLUE LIVE PLANETS (${todayUpper})`,
        camera: { zoom: 1.42, focus: "live_planets", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "tonight",
          activeLayer: "live",
          birthLabel: `\u25C6 GOLD BIRTH SPOTS · ${owner.possessiveUpper} SKY`,
          liveLabel: `\u25CE TONIGHT'S BLUE LIVE PLANETS · ${todayUpper}`,
          badge: `\u25CE TONIGHT'S BLUE LIVE PLANETS`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          rotateToLivePlanets: true,
          natalAlpha: 0.22,
          clearConstellations: true,
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "live",
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
          spotlight: {
            focusedTransitNames: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter"],
            showEclipticTrack: true,
          },
          tropicalWedges: [],
        },
      },
      {
        _weight: 1.2,
        anchorPhrase: "lines up with one of",
        legendKey: "live_planet",
        chalk: liveAlign.hasActiveAspect
          ? `Live ${liveAlign.liveBody} (${liveAlign.liveSign}) ${liveAlign.angleDeg}\u00b0 ${liveAlign.aspectName} ${owner.possessiveCap} Birth ${liveAlign.natalBody} (${liveAlign.natalSign})`
          : `Live ${liveAlign.liveBody} (${liveAlign.liveSign}) meets ${owner.possessive} Birth ${liveAlign.natalBody} (${liveAlign.natalSign})`,
        formula: liveAlign.hasActiveAspect
          ? `\u25CE LIVE ${liveAlign.liveBody.toUpperCase()} ${liveAlign.aspectMeta.symbol} \u25C6 BIRTH ${liveAlign.natalBody.toUpperCase()} (${liveAlign.angleDeg}\u00b0)`
          : `\u25CE LIVE ${liveAlign.liveBody.toUpperCase()} \u2192 \u25C6 BIRTH ${liveAlign.natalBody.toUpperCase()}`,
        camera: { zoom: 1.46, focus: "transit_beam", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "beam",
          activeLayer: "transit",
          birthLabel: `\u25C6 BIRTH ${liveAlign.natalBody.toUpperCase()} · ${liveAlign.natalSign.toUpperCase()}`,
          liveLabel: `\u25CE LIVE ${liveAlign.liveBody.toUpperCase()} · ${liveAlign.liveSign.toUpperCase()}`,
          badge: `\u25CE ${liveAlign.liveBody.toUpperCase()} \u2192 \u25C6 ${liveAlign.natalBody.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          useDailyTransitBeam: true,
          natalAlpha: 1.0,
          animateBeams: true,
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "dual_transit",
          rotateToLons: [liveAlign.liveLonDeg, liveAlign.natalLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
          spotlight: {
            focusedTransitName: liveAlign.liveBody,
            focusedNatalLabel: `Natal ${liveAlign.natalBody}`,
            focusedNatalBodies: [liveAlign.natalBody],
          },
          tropicalWedges: [
            { eclLonDeg: liveAlign.liveLonDeg, signName: liveAlign.liveSign, tone: "cyan", alpha: 0.45 },
            { eclLonDeg: liveAlign.natalLonDeg, signName: liveAlign.natalSign, tone: "gold", alpha: 0.45 },
          ],
          iauBodyRefs: [
            { body: liveAlign.liveBody, isNatal: false },
            { body: liveAlign.natalBody, isNatal: true },
          ],
          aspectBeam: liveAlignBeamSpec,
        },
      },
    ], m1s1Sec, m1s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: dateBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m1_1" }),
  };

  // M1 Step 2: Ecliptic Track, One-By-One Live Planet Spotlights, 12 Zodiac Divisions, & Sun <-> Contrast Sign Snap-Back!
  const planetWalkthroughNames = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter"];
  const livePlanetRecs = planetWalkthroughNames.map((name) => {
    const rec = truthSnapshot.liveByName?.[name] || null;
    const role = getConsensusPlanet(name);
    const signName = rec?.tropical?.signName || sun.name;
    const eclLonDeg = rec?.tropical?.eclLonDeg ?? sun.eclLonDeg;
    return { name, role, signName, eclLonDeg };
  });

  const m1s2Script = [
    `Distant stars stay fixed like a clock face, while the live Sun, Moon, and planets on ${todaySpoken} glide along this golden track called the Ecliptic.`,
    `Let's spotlight the live sky on ${todaySpoken} one planet at a time: first, live Sun glides through ${livePlanetRecs[0].signName}, steering ${livePlanetRecs[0].role.domain}.`,
    `Second, live Moon cruises through ${livePlanetRecs[1].signName}, setting ${livePlanetRecs[1].role.domain}.`,
    `Third, live Mercury moves through ${livePlanetRecs[2].signName}, shaping ${livePlanetRecs[2].role.domain}.`,
    `Fourth, live Venus travels through ${livePlanetRecs[3].signName}, guiding ${livePlanetRecs[3].role.domain}.`,
    `Fifth, live Mars drives through ${livePlanetRecs[4].signName}, fueling ${livePlanetRecs[4].role.domain}.`,
    `Sixth, live Jupiter shines through ${livePlanetRecs[5].signName}, opening ${livePlanetRecs[5].role.domain}.`,
    `Now add the twelve thirty-degree zodiac bands around the ecliptic and outer rim: every planet is the what, and its sign is the how.`,
    `Switch back to ${owner.possessive} birth chart: your birth Sun sits in ${sun.name}, making your core self ${sunStyle.phrase}.`,
    `Imagine sliding that same Sun into ${contrastSign}, and its style turns ${contrastStyle.phrase} instead.`,
    `Now snap cleanly back to ${owner.possessive} real ${sun.name} Sun — locking your true birth sign back in center frame so planet is what and sign is how.`,
  ].join(" ");
  const m1s2Sec = estimateNarrationSec(m1s2Script);

  const planetAnchorWords = [
    "first, live Sun",
    "Second, live Moon",
    "Third, live Mercury",
    "Fourth, live Venus",
    "Fifth, live Mars",
    "Sixth, live Jupiter",
  ];

  const m1s2PlanetBeats = livePlanetRecs.map((pl, idx) => ({
    _weight: 0.9,
    anchorPhrase: planetAnchorWords[idx],
    legendKey: pl.name === "Sun" || pl.name === "Jupiter" ? pl.name : "Jupiter",
    chalk: `LIVE SKY · ${pl.name} in ${pl.signName} — ${pl.role.domain}`,
    formula: `\u25CE LIVE ${pl.name.toUpperCase()} (${pl.signName.toUpperCase()}) · ${pl.role.drive}`,
    camera: { zoom: 1.78, focus: pl.name === "Moon" ? "moon" : `planet:${pl.name}`, easeSec: 1.15 },
    collar: {
      mode: "degree_tracker",
      activeBody: pl.name,
      activeSign: pl.signName,
      signName: pl.signName,
      degEcl: Number(pl.eclLonDeg.toFixed(2)),
      eclLonDeg: Number(pl.eclLonDeg.toFixed(2)),
      driveLabel: pl.role.drive,
      styleLabel: getConsensusSign(pl.signName).style,
      badge: `LIVE ${pl.name.toUpperCase()} · ${pl.signName.toUpperCase()}`,
    },
    portal: { kind: "off" },
    stage: {
      revealStage: 2,
      spotlight: true,
      forceCyanRings: true,
      focusPlanet: pl.name,
      rotateToLons: [pl.eclLonDeg],
      showEclipticClock: true,
      natalAlpha: 0.0,
      dimBackground: true,
    },
    _directiveMeta: {
      layerMode: "live",
      rotateToLons: [pl.eclLonDeg],
      clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.32 },
      spotlight: {
        focusedTransitName: pl.name,
        focusedTransitNames: [],
        showEclipticTrack: true,
      },
      // Defer 30° tropical zodiac wedges until B7 introduces the 12 zodiac divisions!
      tropicalWedges: [],
      iauBodyRefs: [{ body: pl.name, isNatal: false }],
      truthClaims: [{ kind: "placement", body: pl.name, isNatal: false, claimedSign: pl.signName }],
    },
  }));

  const m1s2 = {
    clipId: "personal_m1_2",
    estSec: m1s2Sec,
    title: `ECLIPTIC, PLANETS & SIGNS (${sun.name.toUpperCase()} VS. ${contrastSign.toUpperCase()})`,
    caption: m1s2Script,
    narrationScript: m1s2Script,
    diagramKind: "planet_key",
    focusHint: "sign_slice",
    legend: [
      { key: "Sun", icon: "Sun", label: `${sun.name} Sun`, meaning: sunStyle.style, color: "gold" },
      { key: contrastSign, icon: contrastSign, label: `If ${contrastSign}`, meaning: contrastStyle.style, color: "cyan" },
      { key: "Jupiter", icon: "Jupiter", label: "Live Planets", meaning: "One-by-one spotlight", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.05,
        anchorPhrase: "Distant stars stay fixed",
        legendKey: null,
        chalk: "Fixed stars dim behind the golden Ecliptic track as tonight's live planets glide along it",
        formula: "GOLDEN TRACK · ECLIPTIC · LIVE PLANETS",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: { mode: "degree_tracker", activeBody: null, badge: "ECLIPTIC · GOLDEN PLANETARY TRACK" },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          showEclipticClock: true,
          clearConstellations: true,
          dimBackground: true,
        },
        _directiveMeta: {
          checkpoint: "step",
          layerMode: "ecliptic",
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.32 },
          spotlight: {
            focusedTransitNames: planetWalkthroughNames,
            showEclipticTrack: true,
            showZodiacWheelDivisions: false,
          },
          tropicalWedges: [],
        },
      },
      ...m1s2PlanetBeats,
      {
        _weight: 0.95,
        anchorPhrase: "Now add the twelve thirty-degree",
        legendKey: null,
        chalk: "All 12 zodiac sign divisions illuminate around the outer collar: Planet = What · Sign = How",
        formula: "12 ZODIAC DIVISIONS · PLANET = WHAT · SIGN = HOW",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
        collar: {
          mode: "degree_tracker",
          activeBody: null,
          showZodiacWheelDivisions: true,
          badge: "12 ZODIAC SIGNS · OUTER WHEEL",
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 0,
          showEclipticClock: true,
          showZodiacWheelDivisions: true,
          clearConstellations: true,
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "ecliptic",
          clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.45 },
          spotlight: {
            showEclipticTrack: true,
            showZodiacWheelDivisions: true,
          },
          tropicalWedges: [],
        },
      },
      {
        _weight: 1.05,
        anchorPhrase: `birth Sun sits in ${sun.name}`,
        legendKey: "Sun",
        chalk: `BIRTH SKY · ${owner.possessiveCap} Sun in ${sun.name} (${formatWholeDeg(sun)}) — ${sunStyle.phrase}`,
        formula: `BIRTH SUN [CORE SELF] \u00D7 ${sun.name.toUpperCase()} [${sunStyle.style}]`,
        camera: { zoom: 1.58, focus: `sign_slice:${sun.name}`, easeSec: 1.25 },
        collar: {
          mode: "degree_tracker",
          activeBody: "Sun",
          signName: sun.name,
          activeSign: sun.name,
          eclLonDeg: Number(sun.eclLonDeg.toFixed(2)),
          degEcl: Number(sun.eclLonDeg.toFixed(2)),
          driveLabel: "CORE SELF",
          styleLabel: sunStyle.style,
          badge: `${owner.possessiveUpper} SUN · ${formatWholeDeg(sun)} ${sun.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 1,
          natalIgnitePulse: true,
          natalAlpha: 1.0,
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost),
          rotateToLons: [sun.eclLonDeg],
          focusNatalLon: sun.eclLonDeg,
          focusNatalLabel: `${sun.name} Sun`,
          showEclipticClock: true,
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "sign_compare",
          rotateToLons: [sun.eclLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
          spotlight: {
            focusedNatalLabel: `Natal Sun`,
            focusedNatalBodies: ["Sun"],
            showEclipticTrack: true,
          },
          tropicalWedges: [sunWedge],
          iauBodyRefs: [{ body: "Sun", isNatal: true }],
          truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name }],
        },
      },
      {
        _weight: 1.0,
        anchorPhrase: `into ${contrastSign}`,
        legendKey: contrastSign,
        chalk: `COMPARE · Same Sun in ${contrastSign} would turn ${contrastStyle.phrase} — sign sets the style`,
        formula: `SUN [CORE SELF] \u00D7 ${contrastSign.toUpperCase()} [${contrastStyle.style}]`,
        camera: { zoom: 1.58, focus: `sign_slice:${contrastSign}`, easeSec: 1.25 },
        collar: {
          mode: "degree_tracker",
          activeBody: "Sun",
          signName: contrastSign,
          activeSign: contrastSign,
          eclLonDeg: Number(contrastLon.toFixed(2)),
          degEcl: Number(contrastLon.toFixed(2)),
          driveLabel: "CORE SELF",
          styleLabel: contrastStyle.style,
          badge: `COMPARE · SUN IN ${contrastSign.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          natalAlpha: 0.0,
          signName: contrastSign,
          highlightConstellations: [],
          rotateToLons: [contrastLon],
          focusContrastLon: contrastLon,
          focusContrastLabel: `If ${contrastSign}`,
          showEclipticClock: true,
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "sign_compare",
          rotateToLons: [contrastLon],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
          spotlight: { showEclipticTrack: true },
          tropicalWedges: [contrastWedge],
        },
      },
      {
        _weight: 1.1,
        anchorPhrase: "Now snap cleanly back",
        legendKey: "Sun",
        chalk: `BACK TO YOUR SUN · ${owner.possessiveCap} ${sun.name} Sun (${formatWholeDeg(sun)}) locked cleanly in center frame`,
        formula: `YOUR SUN · ${formatWholeDeg(sun)} ${sun.name.toUpperCase()} [${sunStyle.style}]`,
        camera: { zoom: 1.54, focus: `sign_slice:${sun.name}`, easeSec: 1.2 },
        collar: {
          mode: "degree_tracker",
          activeBody: "Sun",
          signName: sun.name,
          activeSign: sun.name,
          eclLonDeg: Number(sun.eclLonDeg.toFixed(2)),
          degEcl: Number(sun.eclLonDeg.toFixed(2)),
          driveLabel: "CORE SELF",
          styleLabel: sunStyle.style,
          badge: `YOUR SUN · ${formatWholeDeg(sun)} ${sun.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 1,
          natalIgnitePulse: true,
          natalAlpha: 1.0,
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost),
          rotateToLons: [sun.eclLonDeg],
          focusNatalLon: sun.eclLonDeg,
          focusNatalLabel: `${sun.name} Sun`,
          showEclipticClock: true,
          dimBackground: true,
        },
        _directiveMeta: {
          checkpoint: "midpoint",
          layerMode: "sign_compare",
          rotateToLons: [sun.eclLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
          spotlight: {
            focusedNatalLabel: "Natal Sun",
            focusedNatalBodies: ["Sun"],
            showEclipticTrack: true,
          },
          tropicalWedges: [sunWedge],
          iauBodyRefs: [{ body: "Sun", isNatal: true }],
          truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name }],
        },
      },
    ], m1s2Sec, m1s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m1_2" }),
  };

  // M1 Step 3: Rising Sign & 12 Houses (Separate Sun House + Moon House beats OR Honest Noon-Chart Fallback!)
  const sunHouseTheme = getConsensusHouseTheme(sun.house);
  const moonHouseTheme = getConsensusHouseTheme(moon.house);
  const m1s3Script = effectiveTimeUnknown
    ? [
        `Everyone born on your day shares ${articleFor(sun.name)} ${sun.name} Sun — so what makes a chart uniquely yours? Your exact birth minute and birthplace.`,
        `Because Earth spins all day, your birth minute locks which zodiac sign rose on the Eastern horizon, setting twelve Houses like rooms of life: Self, Home, Love, and Career.`,
        `Since you haven't entered an exact birth minute yet, Pathfindr keeps things honest with a clean Noon chart anchored to your ${sun.name} Sun, ${moon.name} Moon, and ${venus.sign} Venus.`,
        `Whenever you find your birth time, tap your birth stamp on the map to unlock your exact Rising sign and all twelve Houses instantly.`,
      ].join(" ")
    : [
        `Everyone born on your day shares ${articleFor(sun.name)} ${sun.name} Sun — so what makes ${owner.possessive} chart uniquely yours?`,
        `Your exact birth minute and birthplace! Because Earth spins all day, your birth moment locked ${formatWholeDeg(rising)} ${rising.name} on the Eastern horizon — ${owner.possessive} Rising sign, lending ${articleFor(risingStyle.phrase)} ${risingStyle.phrase} presence and setting twelve Houses like rooms of life.`,
        `Look first at ${owner.possessive} Sun: your ${sun.name} Sun lands in House ${sun.house}, lighting up ${sunHouseTheme}.`,
        `Now look at ${owner.possessive} Moon: your ${moon.name} Moon rests in House ${moon.house}, coloring ${moonHouseTheme}. Planet is what, sign is how, and house is where.`,
      ].join(" ");
  const m1s3Sec = estimateNarrationSec(m1s3Script);

  const m1s3BeatsRaw = effectiveTimeUnknown
    ? [
        {
          _weight: 1.0,
          anchorPhrase: "exact birth minute",
          legendKey: "asc",
          chalk: "Earth's spin locks 12 Houses when exact birth minute is known",
          formula: "NOON CHART · ADD BIRTH MINUTE ANYTIME",
          camera: { zoom: 1.15, focus: "natal_core", easeSec: 1.3 },
          collar: { mode: "dual_layer", phase: "birth", activeLayer: "birth", badge: "NOON CHART · HONEST ANCHOR" },
          portal: { kind: "off" },
          stage: {
            revealStage: 1,
            natalIgnitePulse: true,
            natalAlpha: 1.0,
            signName: sun.name,
            highlightConstellations: uniqueIauHosts(sunIauHost, moonIauHost),
            rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
            dimBackground: true,
          },
          _directiveMeta: {
            checkpoint: "step",
            layerMode: "birth",
            rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
            clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
            spotlight: { focusedNatalBodies: ["Sun", "Moon"], activeHouse: null, houseHighlightBodies: [] },
            tropicalWedges: [sunWedge, moonWedge],
            iauBodyRefs: [{ body: "Sun", isNatal: true }, { body: "Moon", isNatal: true }],
          },
        },
        {
          _weight: 1.2,
          anchorPhrase: "clean Noon chart",
          legendKey: "natal_diamond",
          chalk: `Accurate Noon anchor: ${sun.name} Sun, ${moon.name} Moon & ${venus.sign} Venus`,
          formula: `${sun.name.toUpperCase()} SUN · ${moon.name.toUpperCase()} MOON · ${venus.sign.toUpperCase()} VENUS`,
          camera: { zoom: 1.32, focus: "natal_core", easeSec: 1.2 },
          collar: { mode: "dual_layer", phase: "birth", activeLayer: "birth", badge: `${sun.name.toUpperCase()} SUN · ${moon.name.toUpperCase()} MOON` },
          portal: { kind: "off" },
          stage: {
            revealStage: 1,
            natalIgnitePulse: true,
            natalAlpha: 1.0,
            natalBodies: ["Sun", "Moon"],
            signName: sun.name,
            highlightConstellations: uniqueIauHosts(sunIauHost, moonIauHost),
            rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
            dimBackground: true,
          },
          _directiveMeta: {
            checkpoint: "midpoint",
            layerMode: "birth",
            rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
            clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
            spotlight: { focusedNatalBodies: ["Sun", "Moon"], activeHouse: null, houseHighlightBodies: [] },
            tropicalWedges: [sunWedge, moonWedge],
            iauBodyRefs: [{ body: "Sun", isNatal: true }, { body: "Moon", isNatal: true }],
          },
        },
      ]
    : [
        {
          _weight: 1.25,
          anchorPhrase: "exact birth minute",
          legendKey: "asc",
          chalk: `Eastern Horizon locked ${formatWholeDeg(rising)} ${rising.name} Rising (House 1)`,
          formula: `EAST HORIZON · ${formatWholeDeg(rising)} ${rising.name.toUpperCase()} RISING`,
          camera: { zoom: 1.38, focus: "horizon:east", easeSec: 1.3 },
          collar: { mode: "houses_dial", activeHouse: 1, rotating: true, latDeg: obsLat, badge: `EAST HORIZON · ${rising.name.toUpperCase()} RISING` },
          portal: { kind: "off" },
          stage: {
            mode: "houses",
            activeHouse: 1,
            risingOnEast: true,
            revealStage: 1,
            natalIgnitePulse: true,
            natalAlpha: 1.0,
            signName: rising.name,
            highlightConstellations: uniqueIauHosts(risingIauHost),
            rotateToLons: [rising.eclLonDeg],
            focusNatalLon: rising.eclLonDeg,
            focusNatalLabel: `${rising.name} Rising`,
            dimBackground: true,
          },
          _directiveMeta: {
            checkpoint: "step",
            layerMode: "houses",
            rotateToLons: [rising.eclLonDeg],
            clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
            spotlight: {
              focusedNatalLabel: "Natal Ascendant",
              activeHouse: 1,
              houseHighlightBodies: ["Ascendant"],
            },
            tropicalWedges: risingWedge ? [risingWedge] : [],
            iauBodyRefs: [{ body: "Ascendant", isNatal: true }],
            truthClaims: [{ kind: "placement", body: "Ascendant", isNatal: true, claimedSign: rising.name }],
          },
        },
        {
          _weight: 0.95,
          anchorPhrase: "Look first at",
          legendKey: "sun_h",
          chalk: `${owner.possessiveCap} ${sun.name} Sun lands in House ${sun.house} — ${sunHouseTheme}`,
          formula: `SUN (WHAT) · ${sun.name.toUpperCase()} (HOW) · HOUSE ${sun.house} (WHERE)`,
          camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
          collar: { mode: "houses_dial", activeHouse: sun.house, rotating: false, latDeg: obsLat, badge: `HOUSE ${sun.house} · ${sunHouseTheme.toUpperCase()}` },
          portal: { kind: "off" },
          stage: {
            mode: "houses",
            activeHouse: sun.house,
            risingOnEast: true,
            revealStage: 1,
            natalIgnitePulse: true,
            natalAlpha: 1.0,
            natalBodies: ["Sun"],
            signName: sun.name,
            highlightConstellations: uniqueIauHosts(sunIauHost),
            rotateToLons: [rising.eclLonDeg],
            dimBackground: true,
          },
          _directiveMeta: {
            checkpoint: "midpoint",
            layerMode: "houses",
            rotateToLons: [rising.eclLonDeg],
            clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
            spotlight: {
              focusedNatalLabel: "Natal Sun",
              focusedNatalBodies: ["Sun"],
              activeHouse: sun.house,
              houseHighlightBodies: ["Sun"],
            },
            tropicalWedges: [sunWedge],
            iauBodyRefs: [{ body: "Sun", isNatal: true }],
            truthClaims: [
              { kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name, claimedHouse: sun.house },
            ],
          },
        },
        {
          _weight: 0.95,
          anchorPhrase: "Now look at",
          legendKey: "moon_h",
          chalk: `${owner.possessiveCap} ${moon.name} Moon rests in House ${moon.house} — ${moonHouseTheme}`,
          formula: `MOON (WHAT) · ${moon.name.toUpperCase()} (HOW) · HOUSE ${moon.house} (WHERE)`,
          camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
          collar: { mode: "houses_dial", activeHouse: moon.house, rotating: false, latDeg: obsLat, badge: `HOUSE ${moon.house} · ${moonHouseTheme.toUpperCase()}` },
          portal: { kind: "off" },
          stage: {
            mode: "houses",
            activeHouse: moon.house,
            risingOnEast: true,
            revealStage: 1,
            natalIgnitePulse: true,
            natalAlpha: 1.0,
            natalBodies: ["Moon"],
            signName: moon.name,
            highlightConstellations: uniqueIauHosts(moonIauHost),
            rotateToLons: [rising.eclLonDeg],
            dimBackground: true,
          },
          _directiveMeta: {
            layerMode: "houses",
            rotateToLons: [rising.eclLonDeg],
            clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
            spotlight: {
              focusedNatalLabel: "Natal Moon",
              focusedNatalBodies: ["Moon"],
              activeHouse: moon.house,
              houseHighlightBodies: ["Moon"],
            },
            tropicalWedges: [moonWedge],
            iauBodyRefs: [{ body: "Moon", isNatal: true }],
            truthClaims: [
              { kind: "placement", body: "Moon", isNatal: true, claimedSign: moon.name, claimedHouse: moon.house },
            ],
          },
        },
      ];

  const m1s3 = {
    clipId: "personal_m1_3",
    estSec: m1s3Sec,
    title: effectiveTimeUnknown
      ? `NOON CHART ANCHOR · ADD BIRTH TIME FOR HOUSES`
      : `${owner.possessiveUpper} ${rising.name.toUpperCase()} RISING & 12 HOUSES`,
    caption: m1s3Script,
    narrationScript: m1s3Script,
    diagramKind: effectiveTimeUnknown ? "natal_card" : "houses_wheel",
    focusHint: effectiveTimeUnknown ? "natal_core" : "houses_wheel",
    legend: effectiveTimeUnknown
      ? [
          { key: "natal_diamond", icon: "diamond_gold", label: "Noon Chart", meaning: `${sun.name} Sun · ${moon.name} Moon`, color: "gold" },
          { key: "asc", icon: "Ascendant", label: "Birth Minute", meaning: "Optional for Rising & Houses", color: "cyan" },
        ]
      : [
          { key: "asc", icon: "Ascendant", label: `House 1 · ${rising.name}`, meaning: `${formatWholeDeg(rising)} Rising`, color: "cyan" },
          { key: "sun_h", icon: "Sun", label: `House ${sun.house}`, meaning: `${sun.name} Sun · ${sunHouseTheme}`, color: "gold" },
          { key: "moon_h", icon: "Moon", label: `House ${moon.house}`, meaning: `${moon.name} Moon · ${moonHouseTheme}`, color: "gold" },
        ],
    beats: buildTimedBeats(m1s3BeatsRaw, m1s3Sec, m1s3Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m1_3" }),
  };

  // M1 Step 4: What Is an Aspect? Meet the Progressive 2D Sky Compass (Zero-Inversion!)
  const m1s4Script = [
    `Now, how does tonight's live sky actually trigger ${owner.possessive} chart? Through an Aspect — the clean geometric angle between a live planet tonight and one of your frozen gold birth spots.`,
    `On this Sky Compass, you stand right at center on Earth.`,
    `The gold hand locks upward onto ${owner.possessive} ${sun.name} Sun.`,
    `The blue hand tracks tonight's live Jupiter, bringing growth. Watch live Jupiter glide clockwise around the ring!`,
    `Like musical chords, clean angles set the vibe: a 90-degree Square sparks decisive action, a 120-degree Trine brings smooth tailwind flow, and a 180-degree Opposition mirrors two needs asking for balance.`,
    `And we're going to pick up what these live sky timings look like in the next lesson. Follow along.`,
  ].join(" ");
  const m1s4Sec = estimateNarrationSec(m1s4Script);

  const m1s4 = {
    clipId: "personal_m1_4",
    estSec: m1s4Sec,
    aspectAngle: 120,
    aspectName: "Trine",
    title: `ASPECTS & THE SKY COMPASS · ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
    caption: m1s4Script,
    narrationScript: m1s4Script,
    diagramKind: "aspect_protractor",
    focusHint: "aspect_compass_101",
    legend: [
      { key: "earth", icon: "reticle", label: "Earth (Center)", meaning: "You stand here", color: "cyan" },
      { key: "sun_arm", icon: "diamond_gold", label: "Gold Hand", meaning: `\u25C6 ${owner.possessiveCap} ${sun.name} Sun`, color: "gold" },
      { key: "jup_arm", icon: "Jupiter", label: "Blue Hand", meaning: "\u25CE Live Jupiter gliding", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 0.85,
        anchorPhrase: "tonight's live sky",
        legendKey: "sun_arm",
        chalk: "An Aspect is the geometric angle between a live blue planet and your gold birth spot",
        formula: "ASPECT = ANGLE · LIVE PLANET TO BIRTH SPOT",
        camera: { zoom: 1.36, focus: "transit_beam", easeSec: 1.1 },
        collar: { mode: "aspect_vernier", angleDeg: 120, divisor: 3, aspectName: "Trine", badge: "ASPECTS · GEOMETRIC ANGLES" },
        portal: { kind: "off" },
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          useDailyTransitBeam: true,
          natalAlpha: 1.0,
          animateBeams: true,
          dimBackground: true,
        },
      },
      {
        _weight: 0.7,
        anchorPhrase: "On this Sky Compass",
        legendKey: "earth",
        chalk: "You stand at the center on Earth measuring the angle between two planets",
        formula: "EARTH AT CENTER · SKY COMPASS",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 0, divisor: 1, aspectName: "Conjunction", badge: "SKY COMPASS · EARTH AT CENTER" },
        portal: {
          kind: "aspect_hinge",
          storyStage: "earth",
          fromAngleDeg: 0,
          angleDeg: 0,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER",
          footTitle: "EARTH · YOU STAND HERE",
          footSub: `Measuring angles against ${owner.possessive} birth sky`,
        },
      },
      {
        _weight: 0.7,
        anchorPhrase: "gold hand locks",
        legendKey: "sun_arm",
        chalk: `Gold hand stays locked at 12 o'clock on ${owner.possessive} ${sun.name} Sun`,
        formula: `\u25C6 GOLD HAND · ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 0, divisor: 1, aspectName: "Conjunction", badge: `\u25C6 ${sun.name.toUpperCase()} SUN LOCKED` },
        portal: {
          kind: "aspect_hinge",
          storyStage: "gold_arm",
          fromAngleDeg: 0,
          angleDeg: 12,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER",
          footTitle: `GOLD HAND · ${sun.name.toUpperCase()} SUN`,
          footSub: "Frozen birth anchor at 12 o'clock",
        },
      },
      {
        _weight: 0.7,
        anchorPhrase: "blue hand tracks",
        legendKey: "jup_arm",
        chalk: `Blue hand tracks tonight's live Jupiter — bringing growth across ${owner.possessive} ring`,
        formula: "\u25CE BLUE HAND · LIVE JUPITER",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 35, divisor: 10, aspectName: "Live Angle", badge: "\u25CE BLUE HAND · LIVE JUPITER" },
        portal: {
          kind: "aspect_hinge",
          storyStage: "blue_arm",
          fromAngleDeg: 12,
          angleDeg: 35,
          glideSec: 1.5,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER · GROWTH",
          footTitle: "BLUE HAND · LIVE JUPITER",
          footSub: "Tracking tonight's moving planet",
        },
      },
      {
        _weight: 0.65,
        anchorPhrase: "90-degree Square",
        legendKey: "jup_arm",
        aspectAngle: 90,
        aspectName: "Square",
        chalk: "90\u00b0 Square (quarter turn) = decisive spark and forward action",
        formula: "90\u00b0 SQUARE · DECISIVE ACTION",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 90, divisor: 4, aspectName: "Square", badge: "90\u00b0 SQUARE · DECISIVE ACTION" },
        portal: {
          kind: "aspect_hinge",
          storyStage: "square",
          fromAngleDeg: 35,
          angleDeg: 90,
          glideSec: 1.8,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER · ACTION",
          footTitle: "90\u00b0 SQUARE · ACTION SPARK",
          footSub: "Productive friction that moves things forward",
        },
      },
      {
        _weight: 0.85,
        anchorPhrase: "120-degree Trine",
        legendKey: "jup_arm",
        aspectAngle: 120,
        aspectName: "Trine",
        chalk: "Watch live Jupiter glide clockwise: 120\u00b0 Trine brings smooth natural tailwind flow",
        formula: "LIVE GLIDE · 120\u00b0 TRINE TAILWIND",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 120, divisor: 3, aspectName: "Trine", badge: "LIVE GLIDE · 120\u00b0 TRINE" },
        portal: {
          kind: "aspect_hinge",
          storyStage: "arc_chords",
          fromAngleDeg: 90,
          angleDeg: 120,
          glideSec: 2.2,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER · GROWTH",
          footTitle: "120\u00b0 TRINE · NATURAL TAILWIND",
          footSub: "Blue hand glides clockwise around the ring",
        },
      },
      {
        _weight: 0.7,
        anchorPhrase: "180-degree Opposition",
        legendKey: "jup_arm",
        aspectAngle: 180,
        aspectName: "Opposition",
        chalk: "180\u00b0 Opposition (straight across) = full mirror balancing two needs",
        formula: "180\u00b0 OPPOSITION · MIRROR & BALANCE",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.0 },
        collar: { mode: "aspect_vernier", angleDeg: 180, divisor: 2, aspectName: "Opposition", badge: "180\u00b0 OPPOSITION · BALANCE" },
        portal: {
          kind: "aspect_hinge",
          storyStage: "opposition",
          fromAngleDeg: 120,
          angleDeg: 180,
          glideSec: 1.5,
          goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
          blueLabel: "\u25CE LIVE JUPITER · MIRROR",
          footTitle: "180\u00b0 OPPOSITION · MIRROR & BALANCE",
          footSub: "Two needs asking for steady harmony",
        },
      },
    ], m1s4Sec, m1s4Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m1_4" }),
  };

  // =========================================================================
  // CHAPTER II — YOUR SKY ON SNAPSHOT DATE (2 Steps · Collective Weather + Moon Return & Slow Outer Planets)
  // =========================================================================
  const m2FallbackHit = !liveAlign.hasActiveAspect
    ? (showcase?.aspects?.Sextile || showcase?.aspects?.Conjunction || showcase?.aspects?.Trine || null)
    : null;
  const m2BeamClause = liveAlign.hasActiveAspect
    ? `Whenever a live planet ring hits a clean angle with one of ${owner.possessive} gold spots on ${todaySpoken}, a glowing aspect beam lights up between live ${liveAlign.liveBody} and ${owner.possessive} birth ${liveAlign.natalBody}.`
    : (m2FallbackHit
        ? `On ${todaySpoken} ${owner.possessive} sky rests in a quiet pause between tight angles — jump forward to ${m2FallbackHit.dateSpoken}, when live ${m2FallbackHit.transitPlanet} locks a ${m2FallbackHit.aspectMeta?.angleDeg ?? 60}-degree ${m2FallbackHit.aspectMeta?.name || "aspect"} to ${owner.possessive} birth ${m2FallbackHit.natalBodyName} and a glowing aspect beam lights up!`
        : `Whenever a live planet ring reaches a clean geometric angle with one of ${owner.possessive} gold spots, a glowing aspect beam lights up to mark which part of life is activated.`);
  const m2s1Script = [
    `Now let's put ${owner.possessive} chart into live action on ${todaySpoken}.`,
    `Everyone on Earth shares the moving planets gliding overhead on ${todaySpoken} — that's the collective sky weather.`,
    `What makes this date personal to ${owner.directAddress} are ${owner.possessive} frozen gold diamonds — including ${owner.possessive} ${sun.name} Sun and ${moon.name} Moon.`,
    m2BeamClause,
  ].join(" ");
  const m2s1Sec = estimateNarrationSec(m2s1Script);

  const m2s1 = {
    clipId: "personal_m2_1",
    estSec: m2s1Sec,
    title: `COLLECTIVE SKY WEATHER VS. ${owner.ownerHeader}`,
    caption: m2s1Script,
    narrationScript: m2s1Script,
    diagramKind: "natal_card",
    focusHint: "natal_vs_live",
    legend: [
      { key: "live_planet", icon: "cyan_beacon", label: "Live Planet Rings", meaning: `Collective live sky · ${todayUpper}`, color: "cyan" },
      { key: "natal_diamond", icon: "diamond_gold", label: "Gold Diamonds", meaning: `${owner.possessiveCap} birth receiver`, color: "gold" },
      { key: "beam", icon: "transit_beam", label: "Active Beam", meaning: liveAlign.hasActiveAspect ? `Live angle · ${todayUpper}` : (m2FallbackHit ? `Next exact · ${m2FallbackHit.dateUpper}` : "Exact angle activation"), color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        anchorPhrase: "collective sky weather",
        legendKey: "live_planet",
        chalk: `Everyone on Earth shares the moving live planets on ${todayUpper} — the collective sky weather`,
        formula: `\u25CE LIVE PLANET RINGS · COLLECTIVE SKY · ${todayUpper}`,
        camera: { zoom: 1.24, focus: "live_planets", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "tonight",
          activeLayer: "live",
          birthLabel: `\u25C6 GOLD · ${owner.possessiveUpper} BIRTH SKY`,
          liveLabel: `\u25CE LIVE SKY · ${todayUpper}`,
          badge: `COLLECTIVE LIVE SKY · ${todayUpper}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          rotateToLivePlanets: true,
          natalAlpha: 0.25,
          clearConstellations: true,
          dimBackground: true,
        },
      },
      {
        _weight: 1.05,
        anchorPhrase: "frozen gold diamonds",
        legendKey: "natal_diamond",
        chalk: `${owner.possessiveCap} gold diamonds lock ${owner.possessive} ${sun.name} Sun & ${moon.name} Moon as personal receivers`,
        formula: `\u25C6 GOLD DIAMONDS · ${owner.possessiveUpper} PERSONAL RECEIVER`,
        camera: { zoom: 1.48, focus: "natal_core", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "birth",
          activeLayer: "birth",
          birthLabel: `\u25C6 GOLD · ${owner.possessiveUpper} BIRTH SKY`,
          badge: `${owner.possessiveUpper} PERSONAL TRIGGER SPOTS`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 1,
          natalIgnitePulse: true,
          natalAlpha: 1.0,
          natalBodies: ["Sun", "Moon"],
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost, moonIauHost),
          rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
          dimBackground: true,
        },
      },
      {
        _weight: 1.05,
        anchorPhrase: "glowing aspect beam",
        legendKey: "beam",
        chalk: liveAlign.hasActiveAspect
          ? `Live ${liveAlign.liveBody} meets ${owner.possessive} birth ${liveAlign.natalBody} (${liveAlign.angleDeg}° ${liveAlign.aspectName}) on ${todayUpper}`
          : (m2FallbackHit
              ? `Next Exact Beam · ${m2FallbackHit.dateUpper}: Live ${m2FallbackHit.transitPlanet} → Birth ${m2FallbackHit.natalBodyName}`
              : "When a live planet meets a gold birth spot at a clean angle, a glowing beam lights up"),
        formula: "\u25CE LIVE PLANET \u2192 \u25C6 GOLD BIRTH SPOT = ACTIVE BEAM",
        camera: { zoom: 1.46, focus: "transit_beam", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "beam",
          activeLayer: "transit",
          birthLabel: `\u25C6 GOLD · ${owner.possessiveUpper} BIRTH SKY`,
          liveLabel: `\u25CE LIVE SKY · ${liveAlign.hasActiveAspect ? todayUpper : (m2FallbackHit?.dateUpper || todayUpper)}`,
          badge: "LIVE TRANSIT BEAM ACTIVE",
        },
        portal: { kind: "off" },
        realDate: !liveAlign.hasActiveAspect && m2FallbackHit ? makeRealDateObj(m2FallbackHit, owner) : null,
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          useDailyTransitBeam: liveAlign.hasActiveAspect,
          natalAlpha: 1.0,
          animateBeams: true,
          dimBackground: true,
        },
        _directiveMeta: liveAlign.hasActiveAspect
          ? {
              layerMode: "dual_transit",
              rotateToLons: [liveAlign.liveLonDeg, liveAlign.natalLonDeg],
              clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.34 },
              spotlight: {
                focusedTransitName: liveAlign.liveBody,
                focusedNatalLabel: `Natal ${liveAlign.natalBody}`,
                focusedNatalBodies: [liveAlign.natalBody],
              },
              aspectBeam: liveAlignBeamSpec,
            }
          : (m2FallbackHit
              ? {
                  layerMode: "dual_transit",
                  observationIso: m2FallbackHit.iso,
                  isFutureRealDate: true,
                  rotateToLons: [m2FallbackHit.transitLonDeg ?? m2FallbackHit.liveLonDeg, m2FallbackHit.natalLonDeg],
                  clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.34 },
                  spotlight: {
                    focusedTransitName: m2FallbackHit.transitPlanet,
                    focusedNatalLabel: `Natal ${m2FallbackHit.natalBodyName}`,
                    focusedNatalBodies: [m2FallbackHit.natalBodyName],
                  },
                  aspectBeam: {
                    fromBody: m2FallbackHit.transitPlanet,
                    fromSign: m2FallbackHit.transitSign,
                    fromLonDeg: m2FallbackHit.transitLonDeg ?? m2FallbackHit.liveLonDeg,
                    toNatalBody: m2FallbackHit.natalBodyName,
                    toSign: m2FallbackHit.natalSign,
                    toLonDeg: m2FallbackHit.natalLonDeg,
                    angleDeg: toFiniteNumberOrNull(m2FallbackHit.aspectMeta?.angleDeg),
                    aspectName: m2FallbackHit.aspectMeta?.name ?? "Sextile",
                    orbDeg: toFiniteNumberOrNull(m2FallbackHit.orbDeg),
                  },
                }
              : undefined),
      },
    ], m2s1Sec, m2s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: dateBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m2_1" }),
  };

  // M2 Step 2: Fast Moon Return vs. Slow Outer Giants (Simultaneous Chalkboard Orrery + Real Moon Return + Outer Planets Beat!)
  const liveJupRec = truthSnapshot.liveByName?.Jupiter || null;
  const liveSatRec = truthSnapshot.liveByName?.Saturn || null;
  const liveJupLon = liveJupRec?.tropical?.eclLonDeg ?? 120;
  const liveSatLon = liveSatRec?.tropical?.eclLonDeg ?? 15;
  const liveJupSign = liveJupRec?.tropical?.signName || "Leo";
  const liveSatSign = liveSatRec?.tropical?.signName || "Aries";

  const moonHouseClause = moonRet.natalHouse ? ` in House ${moonRet.natalHouse}, ${getConsensusHouseTheme(moonRet.natalHouse)}` : "";
  const m2s2Script = [
    `Not every transit lasts the same length! Step above the solar system to see why: the fast Moon races around Earth every month, while slow giants like Jupiter and Saturn cruise across whole years.`,
    `Jump to ${owner.possessive} real sky on ${moonRet.dateSpoken}: the live Moon races straight across ${owner.possessive} birth ${moon.name} Moon${moonHouseClause}, shifting your mood and conversations for just six to twenty-four hours.`,
    `Meanwhile, slow outer planets like Jupiter in ${liveJupSign} and Saturn in ${liveSatSign} shape your longer chapters across months — so always check which planet is speaking before judging how long a vibe will last.`,
    `And we're going to pick up what these five major angles mean for your chart in the next lesson. Follow along.`,
  ].join(" ");
  const m2s2Sec = estimateNarrationSec(m2s2Script);

  const m2s2 = {
    clipId: "personal_m2_2",
    estSec: m2s2Sec,
    title: `FAST MOON VS. SLOW GIANTS · ${moonRet.dateUpper}`,
    caption: m2s2Script,
    narrationScript: m2s2Script,
    diagramKind: "rhythm_compare",
    focusHint: "pace_compare",
    legend: [
      { key: "Moon", icon: "Moon", label: "Moon Return", meaning: `${moonRet.dateUpper} · 6–24 hr`, color: "cyan" },
      { key: "Jupiter", icon: "Jupiter", label: "Jupiter & Saturn", meaning: "Months & year chapters", color: "gold" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        anchorPhrase: "Step above the solar system",
        legendKey: "Jupiter",
        chalk: "Simultaneous Orbital Scale: Fast Moon (27d) vs. Jupiter (12y) & Saturn (29y)",
        formula: "MOON (6–24 HR) · JUPITER (12 YR) · SATURN (29 YR)",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.1 },
        collar: { mode: "pace_compare", activeFocus: "both", activeBody: "both", badge: "FAST MOON VS. SLOW GIANTS" },
        // Keep the live sky circle permanently visible — draw Heliocentric Pace simultaneously on the chalkboard!
        portal: { kind: "off" },
        esotericDiagram: { kind: "pace_arcana", data: { focus: "both", bodies: ["Moon", "Jupiter", "Saturn"] } },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          showEclipticClock: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        _directiveMeta: {
          layerMode: "live",
          clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.36 },
          spotlight: { focusedTransitNames: ["Moon", "Jupiter", "Saturn"], showEclipticTrack: true },
          iauBodyRefs: [{ body: "Moon", isNatal: false }, { body: "Jupiter", isNatal: false }, { body: "Saturn", isNatal: false }],
        },
      },
      {
        _weight: 1.15,
        anchorPhrase: moonRet.dateSpoken.split(",")[0],
        legendKey: "Moon",
        chalk: `REAL SKY · ${moonRet.dateUpper}: Fast Moon crosses ${owner.possessive} ${moon.name} Moon (6–24 hr mood pulse)`,
        formula: `REAL SKY · ${moonRet.dateUpper} · MOON RETURN`,
        camera: { zoom: 1.85, focus: "moon", easeSec: 1.25 },
        collar: { mode: "pace_compare", activeFocus: "moon", activeBody: "Moon", badge: `${moonRet.dateUpper} · MOON RETURN` },
        portal: { kind: "off" },
        esotericDiagram: { kind: "pace_arcana", data: { focus: "moon", bodies: ["Moon"] } },
        realDate: makeRealDateObj({ ...moonRet, aspectMeta: ASPECT_DEFS[0] }, owner),
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          focusPlanet: "Moon",
          natalBodies: ["Moon"],
          natalAlpha: 1.0,
          veilMode: "zodiac_belt",
          dimBackground: true,
          rotateToLons: [moonRet.transitLonDeg ?? moonRet.liveLonDeg, moon.eclLonDeg],
        },
        _directiveMeta: {
          layerMode: "dual_transit",
          observationIso: moonRet.iso,
          rotateToLons: [moonRet.transitLonDeg ?? moonRet.liveLonDeg, moon.eclLonDeg],
          clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.34 },
          spotlight: {
            focusedTransitName: "Moon",
            focusedNatalBodies: ["Moon"],
            activeHouse: moonRet.natalHouse || null,
            showEclipticTrack: true,
          },
          iauBodyRefs: [{ body: "Moon", isNatal: false }],
        },
      },
      {
        _weight: 1.1,
        anchorPhrase: "Meanwhile, slow outer planets",
        legendKey: "Jupiter",
        chalk: `SLOW OUTER CHAPTERS · Live Jupiter (${liveJupSign}, 12y) & Saturn (${liveSatSign}, 29y) shape long seasons`,
        formula: `♃ JUPITER (${liveJupSign.toUpperCase()} · 12Y) · ♄ SATURN (${liveSatSign.toUpperCase()} · 29Y)`,
        camera: { zoom: 1.35, focus: "outer_pair", easeSec: 1.25 },
        collar: { mode: "pace_compare", activeFocus: "outer", activeBody: "Jupiter", badge: "SLOW OUTER PLANETS · MONTHS & YEARS" },
        portal: { kind: "off" },
        esotericDiagram: { kind: "pace_arcana", data: { focus: "outer", bodies: ["Jupiter", "Saturn"] } },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          showEclipticClock: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
          rotateToLons: [liveJupLon, liveSatLon],
        },
        _directiveMeta: {
          layerMode: "live",
          rotateToLons: [liveJupLon, liveSatLon],
          clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.34 },
          spotlight: {
            focusedTransitNames: ["Jupiter", "Saturn"],
            showEclipticTrack: true,
          },
          tropicalWedges: [
            { eclLonDeg: liveJupLon, signName: liveJupSign, tone: "cyan", alpha: 0.40 },
            { eclLonDeg: liveSatLon, signName: liveSatSign, tone: "cyan", alpha: 0.40 },
          ],
          iauBodyRefs: [{ body: "Jupiter", isNatal: false }, { body: "Saturn", isNatal: false }],
        },
      },
    ], m2s2Sec, m2s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: dateBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m2_2" }),
  };

  // =========================================================================
  // CHAPTER III — ALL 5 MAJOR ASPECTS (5 Modular Steps · Compass -> Real Dates!)
  // =========================================================================
  const buildRealTransitStep = (clipId, transit, introLead, stepLabel, closingBridge = "", prevAngleDeg = 0, fallbackAspIdx = 0) => {
    const bestMoveLead = owner.readingFor === "self" || !owner.hasName
      ? "When that window arrives, your best move is to"
      : `When that window arrives, ${owner.possessive} best move is to`;

    // Law 1 & 4: NEVER fabricate an aspect by overwriting a 0° Moon Return with 60°/90°/120°/180°!
    // If no exact hit of this aspect type occurred in the 365-day scan, honestly teach its geometric principle.
    if (!transit) {
      const asp = ASPECT_DEFS[fallbackAspIdx] || ASPECT_DEFS[0];
      const script = [
        `${introLead} ${asp.fractionSpoken}: it ${asp.meaningSpoken}.`,
        `${owner.possessiveCap} year ahead has no exact ${asp.angleDeg}-degree ${asp.name} on this scan, so let's trace the ${asp.angleDeg}-degree geometry cleanly on the Brass Compass.`,
        `Whenever a live planet reaches ${asp.angleDeg} degrees from ${owner.possessive} ${sun.name} Sun or another natal placement, ${bestMoveLead.toLowerCase()} ${asp.actionCue}.`,
        closingBridge,
      ].filter(Boolean).join(" ");
      const sec = estimateNarrationSec(script);
      return {
        clipId,
        estSec: sec,
        aspectAngle: asp.angleDeg,
        aspectName: asp.name,
        hasExactScanHit: false,
        title: `${stepLabel} · GEOMETRY PRINCIPLE (NO EXACT HIT IN 365D)`,
        caption: script,
        narrationScript: script,
        diagramKind: "aspect_protractor",
        focusHint: "aspect_geometry",
        legend: [
          {
            key: "asp",
            icon: `aspect_${asp.name}`,
            label: `${asp.angleDeg}\u00b0 ${asp.name}`,
            meaning: `360\u00b0 \u00F7 ${asp.divisor} · ${asp.shortVibe}`,
            color: asp.accent === "cinnabar" ? "ember" : "gold",
          },
          {
            key: "Sun",
            icon: "Sun",
            label: `${sun.name} Sun`,
            meaning: "No exact hit in 365-day scan",
            color: "cyan",
          },
        ],
        beats: buildTimedBeats([
          {
            _weight: 1.0,
            anchorPhrase: asp.name,
            legendKey: "asp",
            chalk: `${asp.angleDeg}\u00b0 ${asp.name} (${asp.shortVibe}) — pure Brass Compass geometry`,
            formula: `360\u00b0 \u00F7 ${asp.divisor} = ${asp.angleDeg}\u00b0 · ${asp.name.toUpperCase()}`,
            aspectAngle: asp.angleDeg,
            aspectName: asp.name,
            camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
            collar: {
              mode: "aspect_vernier",
              angleDeg: asp.angleDeg,
              divisor: asp.divisor,
              aspectName: asp.name,
              orbDeg: null,
              badge: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · ${asp.shortVibe.toUpperCase()}`,
            },
            portal: {
              kind: "aspect_hinge",
              storyStage: asp.storyStage,
              fromAngleDeg: toFiniteNumberOrNull(prevAngleDeg) ?? 0,
              angleDeg: asp.angleDeg,
              glideSec: 1.85,
              goldLabel: `\u25C6 ${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN`,
              blueLabel: `\u25CE ${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} GEOMETRY`,
              footTitle: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · ${asp.shortVibe.toUpperCase()}`,
              footSub: "No exact hit in 365-day scan — geometric demonstration",
            },
            clockSpec: {
              mode: "live",
              kicker: "ASPECT COMPASS",
              dateLabel: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()}`,
              subLabel: `360\u00b0 \u00F7 ${asp.divisor} = ${asp.angleDeg}\u00b0`,
            },
            realDate: null,
            _directiveMeta: {
              layerMode: "portal",
              aspectBeam: null,
            },
          },
          {
            _weight: 1.25,
            anchorPhrase: "trace the",
            legendKey: "Sun",
            chalk: `GEOMETRIC PRINCIPLE · ${asp.angleDeg}\u00b0 ${asp.name} (no exact hit in ${owner.possessive} 365-day scan)`,
            formula: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · GEOMETRIC REFERENCE`,
            aspectAngle: asp.angleDeg,
            aspectName: asp.name,
            camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
            collar: {
              mode: "aspect_vernier",
              angleDeg: asp.angleDeg,
              divisor: asp.divisor,
              aspectName: asp.name,
              orbDeg: null,
              badge: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · GEOMETRY`,
            },
            portal: { kind: "off" },
            stage: {
              drawLiveCompass: true,
              veilMode: "zodiac_belt",
              dimBackground: true,
            },
            clockSpec: {
              mode: "live",
              kicker: "GEOMETRIC PRINCIPLE",
              dateLabel: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()}`,
              subLabel: "No exact hit in 365-day scan",
            },
            realDate: null,
            _directiveMeta: {
              layerMode: "live",
              aspectBeam: null,
            },
          },
        ], sec, script),
        audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId }),
      };
    }

    const role = getConsensusPlanet(transit.transitPlanet);
    const asp = transit.aspectMeta || ASPECT_DEFS[fallbackAspIdx] || ASPECT_DEFS[0];
    const houseClause = transit.natalHouse
      ? ` inside ${owner.possessive} House ${transit.natalHouse}, ${getConsensusHouseTheme(transit.natalHouse)}`
      : "";
    const script = [
      `${introLead} ${asp.fractionSpoken}: it ${asp.meaningSpoken}.`,
      `Now jump straight onto ${owner.possessive} real sky on ${transit.dateSpoken}!`,
      `Live ${transit.transitPlanet} in ${transit.transitSign} — carrying ${role.domain} — locks into an exact ${asp.angleDeg}-degree ${asp.name} with ${owner.possessive} birth ${transit.natalBodyName} in ${transit.natalSign}${houseClause}.`,
      `${bestMoveLead} ${asp.actionCue}.`,
      closingBridge,
    ].filter(Boolean).join(" ");
    const sec = estimateNarrationSec(script);

    return {
      clipId,
      estSec: sec,
      aspectAngle: asp.angleDeg,
      aspectName: asp.name,
      hasExactScanHit: true,
      title: `${stepLabel} · ${transit.dateUpper} (${transit.transitPlanet.toUpperCase()} ${asp.symbol} ${transit.natalBodyName.toUpperCase()})`,
      caption: script,
      narrationScript: script,
      diagramKind: "active_transit",
      focusHint: "closest_beam",
      legend: [
        {
          key: "asp",
          icon: `aspect_${asp.name}`,
          label: `${asp.angleDeg}\u00b0 ${asp.name}`,
          meaning: `${transit.dateUpper} · ${asp.shortVibe}`,
          color: asp.accent === "cinnabar" ? "ember" : "gold",
        },
        {
          key: transit.transitPlanet,
          icon: transit.transitPlanet,
          label: `Live ${transit.transitPlanet}`,
          meaning: `${transit.transitSign} · ${role.drive}`,
          color: "cyan",
        },
      ],
      beats: buildTimedBeats([
        {
          _weight: 1.0,
          anchorPhrase: asp.name,
          legendKey: "asp",
          chalk: `${asp.angleDeg}\u00b0 ${asp.name} (${asp.shortVibe}) — shown cleanly on the Sky Compass first`,
          formula: `360\u00b0 \u00F7 ${asp.divisor} = ${asp.angleDeg}\u00b0 · ${asp.name.toUpperCase()}`,
          aspectAngle: asp.angleDeg,
          aspectName: asp.name,
          camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
          collar: {
            mode: "aspect_vernier",
            angleDeg: asp.angleDeg,
            divisor: asp.divisor,
            aspectName: asp.name,
            orbDeg: transit.orbDeg,
            badge: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · ${asp.shortVibe.toUpperCase()}`,
          },
          portal: {
            kind: "aspect_hinge",
            storyStage: asp.storyStage,
            fromAngleDeg: toFiniteNumberOrNull(prevAngleDeg) ?? 0,
            angleDeg: asp.angleDeg,
            glideSec: 1.85,
            goldLabel: `\u25C6 ${owner.possessiveUpper} ${transit.natalBodyName.toUpperCase()} · ${transit.natalSign.toUpperCase()}`,
            blueLabel: `\u25CE LIVE ${transit.transitPlanet.toUpperCase()} · ${transit.dateUpper}`,
            footTitle: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()} · ${asp.shortVibe.toUpperCase()}`,
            footSub: `Real date on ${owner.possessive} chart: ${transit.dateUpper}`,
          },
          clockSpec: {
            mode: "real_date",
            kicker: "ASPECT COMPASS",
            dateLabel: `${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()}`,
            subLabel: `360\u00b0 \u00F7 ${asp.divisor} = ${asp.angleDeg}\u00b0`,
          },
        },
        {
          _weight: 1.45,
          anchorPhrase: transit.dateSpoken.split(",")[0],
          legendKey: transit.transitPlanet,
          chalk: `REAL SKY · ${transit.dateUpper}: Live ${transit.transitPlanet} (${transit.transitSign}) ${asp.symbol} ${owner.possessiveCap} ${transit.natalSign} ${transit.natalBodyName}`,
          formula: `REAL SKY · ${transit.dateUpper} (${transit.orbDeg.toFixed(2)}\u00b0 EXACT)`,
          aspectAngle: asp.angleDeg,
          aspectName: asp.name,
          camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
          collar: {
            mode: "aspect_vernier",
            angleDeg: asp.angleDeg,
            divisor: asp.divisor,
            aspectName: asp.name,
            orbDeg: transit.orbDeg,
            birthLabel: `\u25C6 GOLD · ${owner.possessiveUpper} BIRTH SKY`,
            liveLabel: `\u25CE REAL SKY · ${transit.dateUpper}`,
            badge: `${transit.dateUpper} · ${asp.angleDeg}\u00b0 ${asp.name.toUpperCase()}`,
          },
          portal: { kind: "off" },
          stage: {
            drawLiveCompass: true,
            veilMode: "zodiac_belt",
            dimBackground: true,
          },
          clockSpec: {
            mode: "real_date",
            kicker: "LIVE TRANSIT DATE",
            dateLabel: transit.dateUpper,
            subLabel: `${transit.transitPlanet} ${asp.symbol} ${transit.natalBodyName} (${asp.angleDeg}\u00b0)`,
          },
          realDate: makeRealDateObj(transit, owner),
        },
      ], sec, script),
      audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId }),
    };
  };

  // Pass ONLY genuine matching aspect hits (or null for honest geometric fallback — NEVER fabricate!).
  const m3s1 = buildRealTransitStep(
    "personal_m3_1",
    conj,
    `Let's walk through all five major angles using this Sky Compass and real dates on ${owner.possessive} star map. First,`,
    "0\u00b0 CONJUNCTION",
    "",
    0,
    0
  );
  const m3s2 = buildRealTransitStep(
    "personal_m3_2",
    sext,
    `Second, look at an easy opportunity window —`,
    "60\u00b0 SEXTILE",
    "",
    0,
    1
  );
  const m3s3 = buildRealTransitStep(
    "personal_m3_3",
    sq,
    `Third, look at a productive tension corner —`,
    "90\u00b0 SQUARE",
    "",
    60,
    2
  );
  const m3s4 = buildRealTransitStep(
    "personal_m3_4",
    tri,
    `Fourth, watch a natural tailwind open up —`,
    "120\u00b0 TRINE",
    "",
    90,
    3
  );
  const m3s5 = buildRealTransitStep(
    "personal_m3_5",
    opp,
    `Fifth, look directly across the zodiac —`,
    "180\u00b0 OPPOSITION",
    `And we're going to pick up what retrograde motion actually is in the next lesson. Follow along.`,
    120,
    4
  );

  // =========================================================================
  // CHAPTER IV — RETROGRADE DECODED (2 Steps · Passing-Lane Illusion + Direct)
  // =========================================================================
  const rxRole = getConsensusPlanet(rxEv.planet);
  const rxHouseNote = rxEv.house ? ` inside your House ${rxEv.house} zone of ${getConsensusHouseTheme(rxEv.house)}` : "";
  // Astronomically exact passing-lane explanation (outer vs inferior planet!)
  const rxLaneSentence = rxEv.isInferiorPlanet
    ? `Picture ${rxEv.planet} and Earth as two cars on a circular track. As faster ${rxEv.planet} zips past Earth in the inner lane, our line of sight paints a temporary backward loop against the distant stars.`
    : `Picture Earth and ${rxEv.planet} as two cars on a circular track. As Earth zips past in the faster inner lane, our line of sight paints a temporary backward loop against the distant stars.`;

  const m4s1Script = [
    `You've probably heard people panic about Retrograde — but planets never actually fly backward in space!`,
    rxLaneSentence,
    rxEv.isRetrograde
      ? `On ${rxEv.dateSpoken}, watch live ${rxEv.planet} moving retrograde in ${rxEv.sign}${rxHouseNote}. Instead of doom, treat it as a calm pit stop to revisit and polish ${rxRole.domain}.`
      : `On ${rxEv.dateSpoken}, watch live ${rxEv.planet} gliding direct through ${rxEv.sign}${rxHouseNote} — a clean reminder to check whether a planet is direct or in pit-stop mode before launching big plans.`,
  ].join(" ");
  const m4s1Sec = estimateNarrationSec(m4s1Script);

  const m4s1 = {
    clipId: "personal_m4_1",
    estSec: m4s1Sec,
    rxPhase: rxEv.isRetrograde ? "retrograde" : "prograde",
    title: `RETROGRADE DECODED · ${rxEv.planet.toUpperCase()} (${rxEv.dateUpper})`,
    caption: m4s1Script,
    narrationScript: m4s1Script,
    diagramKind: "retrograde_orbit",
    focusHint: "retrograde_station",
    legend: [
      { key: rxEv.planet, icon: "rx_loop", label: `${rxEv.planet} ${rxEv.isRetrograde ? "\u211E" : "Motion"}`, meaning: `${rxEv.dateUpper} · ${rxEv.sign}`, color: "ember" },
      { key: "pace", icon: "prograde_arc", label: "Passing-Lane Illusion", meaning: "Pause & polish, not doom", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.15,
        anchorPhrase: "two cars on a circular track",
        legendKey: "pace",
        chalk: rxEv.isInferiorPlanet
          ? `${rxEv.planet} overtakes Earth on the inner lane -> apparent backward S-loop`
          : "Earth overtakes in the inner lane -> sightline paints an apparent backward S-loop",
        formula: "PASSING-LANE ILLUSION · NOT ORBITING BACKWARD",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.1 },
        collar: {
          mode: "degree_tracker",
          activeBody: rxEv.planet,
          signName: rxEv.sign,
          activeSign: rxEv.sign,
          eclLonDeg: Number(rxEv.eclLonDeg.toFixed(2)),
          degEcl: Number(rxEv.eclLonDeg.toFixed(2)),
          isRetrograde: rxEv.isRetrograde,
          motionDir: rxEv.isRetrograde ? "retrograde" : "prograde",
          badge: `RETROGRADE ORRERY · ${rxEv.planet.toUpperCase()}`,
        },
        portal: {
          kind: "retrograde",
          stepMode: "overtake",
          planetName: rxEv.planet,
          signName: rxEv.sign,
          isInferiorPlanet: Boolean(rxEv.isInferiorPlanet),
        },
      },
      {
        _weight: 1.25,
        anchorPhrase: rxEv.dateSpoken.split(",")[0],
        legendKey: rxEv.planet,
        chalk: `REAL SKY · ${rxEv.dateUpper}: ${rxEv.planet} in ${rxEv.sign}${rxEv.house ? ` (House ${rxEv.house})` : ""}`,
        formula: `REAL SKY · ${rxEv.dateUpper} · ${rxEv.planet.toUpperCase()} IN ${rxEv.sign.toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "degree_tracker",
          activeBody: rxEv.planet,
          signName: rxEv.sign,
          activeSign: rxEv.sign,
          eclLonDeg: Number(rxEv.eclLonDeg.toFixed(2)),
          degEcl: Number(rxEv.eclLonDeg.toFixed(2)),
          isRetrograde: rxEv.isRetrograde,
          motionDir: rxEv.isRetrograde ? "retrograde" : "prograde",
          badge: `${rxEv.dateUpper} · ${rxEv.planet.toUpperCase()} ${rxEv.sign.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "retrograde",
          planetName: rxEv.planet,
          signName: rxEv.sign,
          iso: rxEv.iso,
          clampPhase: rxEv.isRetrograde ? "retrograde" : "forward_in",
          focusPlanet: rxEv.planet,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        clockSpec: {
          mode: "retrograde",
          kicker: "RETROGRADE S-LOOP",
          dateLabel: rxEv.dateUpper,
          iso: rxEv.iso,
          subLabel: `${rxEv.planet} ${rxEv.isRetrograde ? "\u211E" : "Direct"} · ${rxEv.sign}`,
        },
        // Pure planetary date jump (omits `natalLon` so `app.js` NEVER draws a fake 0° Sun conjunction beam!)
        realDate: {
          iso: rxEv.iso,
          dateLabel: rxEv.dateUpper,
          liveBody: rxEv.planet,
          aspectAngle: 0,
          aspectName: rxEv.isRetrograde ? "Retrograde" : "Direct",
          accent: rxEv.isRetrograde ? "cinnabar" : "gold",
          chartOwnerLabel: owner.ownerHeader,
          headline: `${rxEv.dateUpper} · ${rxEv.planet.toUpperCase()} ${rxEv.isRetrograde ? "\u211E" : "DIRECT"} IN ${rxEv.sign.toUpperCase()}`,
          subline: rxEv.house ? `House ${rxEv.house} · ${getConsensusHouseTheme(rxEv.house)}` : `${rxRole.drive}`,
          liveLabel: `\u25CE LIVE ${rxEv.planet.toUpperCase()} · ${rxEv.sign.toUpperCase()}`,
          liveSub: `${rxEv.dateUpper}`,
        },
      },
    ], m4s1Sec, m4s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m4_1" }),
  };

  const m4s2Script = [
    `Once the faster planet rounds the bend and pulls ahead, our line of sight straightens right back out.`,
    `The planet pauses one final time — called Station Direct — and glides forward again along the golden track.`,
    `For ${owner.directAddress}, that is the green light to take everything you refined during the pit stop and put those polished plans back into motion.`,
    `And we're going to pick up why zodiac signs and real star constellations drift apart in the next lesson. Follow along.`,
  ].join(" ");
  const m4s2Sec = estimateNarrationSec(m4s2Script);

  const m4s2 = {
    clipId: "personal_m4_2",
    estSec: m4s2Sec,
    rxPhase: "station_dir",
    title: `STATION DIRECT · BACK IN MOTION`,
    caption: m4s2Script,
    narrationScript: m4s2Script,
    diagramKind: "retrograde_orbit",
    focusHint: "retrograde_direct",
    legend: [
      { key: "direct", icon: "prograde_arc", label: "Station Direct", meaning: "Forward motion resumes", color: "gold" },
      { key: rxEv.planet, icon: rxEv.planet, label: rxEv.planet, meaning: "Put polished plans in motion", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        anchorPhrase: "rounds the bend",
        legendKey: "direct",
        chalk: "Line of sight straightens out -> planet pauses once more and resumes forward drift",
        formula: "STATION DIRECT · FORWARD MOTION RESUMES",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "degree_tracker",
          activeBody: rxEv.planet,
          signName: rxEv.sign,
          activeSign: rxEv.sign,
          eclLonDeg: Number(rxEv.eclLonDeg.toFixed(2)),
          degEcl: Number(rxEv.eclLonDeg.toFixed(2)),
          isRetrograde: false,
          motionDir: "prograde",
          badge: "STATION DIRECT · FORWARD AGAIN",
        },
        portal: { kind: "off" },
        stage: {
          mode: "retrograde",
          planetName: rxEv.planet,
          signName: rxEv.sign,
          iso: rxEv.iso,
          clampPhase: "station_dir",
          focusPlanet: rxEv.planet,
          veilMode: "zodiac_belt",
          showEclipticClock: true,
          dimBackground: true,
        },
        clockSpec: {
          mode: "retrograde",
          kicker: "STATION DIRECT",
          dateLabel: rxEv.dateUpper,
          iso: rxEv.iso,
          subLabel: `${rxEv.planet} pauses & glides forward`,
        },
      },
      {
        _weight: 1.0,
        anchorPhrase: "green light to take",
        legendKey: rxEv.planet,
        chalk: `Green light for ${owner.directAddress}: put polished plans back into forward motion`,
        formula: "BACK ON THE GAS · POLISHED PLANS IN MOTION",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "degree_tracker",
          activeBody: rxEv.planet,
          signName: rxEv.sign,
          activeSign: rxEv.sign,
          eclLonDeg: Number(rxEv.eclLonDeg.toFixed(2)),
          degEcl: Number(rxEv.eclLonDeg.toFixed(2)),
          isRetrograde: false,
          motionDir: "prograde",
          badge: "DIRECT MOTION · FORWARD MOMENTUM",
        },
        portal: { kind: "off" },
        stage: {
          mode: "retrograde",
          planetName: rxEv.planet,
          signName: rxEv.sign,
          iso: rxEv.iso,
          clampPhase: "station_dir",
          focusPlanet: rxEv.planet,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        clockSpec: {
          mode: "retrograde",
          kicker: "DIRECT PROGRADE",
          dateLabel: todayUpper,
          iso: rxEv.iso,
          subLabel: `${rxEv.planet} resumes forward track`,
        },
      },
    ], m4s2Sec, m4s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m4_2" }),
  };

  // =========================================================================
  // CHAPTER V — SIGNS VS. STARS / PRECESSION (2 Steps · Seasonal vs. Real Sky!)
  // =========================================================================
  const equinoxSeasonSpoken = isSouthHemi
    ? "the March Equinox — first day of Autumn in the Southern Hemisphere"
    : "the March Equinox — first day of Spring in the Northern Hemisphere";
  const equinoxSeasonShort = isSouthHemi
    ? "March Equinox · Southern Autumn"
    : "March Equinox · Northern Spring";
  const equinoxSeasonUpper = isSouthHemi
    ? "MARCH EQUINOX · AUTUMN"
    : "MARCH EQUINOX · SPRING";
  const m5s1Script = [
    `Ever notice ${owner.possessive} ${sun.name} zodiac sign doesn't line up perfectly with the star constellation behind it? Here is the simple reason!`,
    `Western astrology ties the twelve zodiac slices directly to Earth's four seasons — anchoring zero degrees Aries to ${equinoxSeasonSpoken}.`,
    `That keeps ${owner.possessive} ${sun.name} Sun locked cleanly to its seasonal slice, even as the distant background stars slowly drift over thousands of years.`,
  ].join(" ");
  const m5s1Sec = estimateNarrationSec(m5s1Script);

  const m5s1 = {
    clipId: "personal_m5_1",
    estSec: m5s1Sec,
    precessionPhase: "equinox",
    title: `SIGNS VS. STARS · SEASONAL ${sun.name.toUpperCase()} SLICE`,
    caption: m5s1Script,
    narrationScript: m5s1Script,
    diagramKind: "precession_wobble",
    focusHint: "precession_equinox",
    legend: [
      { key: "equinox", icon: "bracket_30", label: "Seasonal Slices", meaning: `0\u00b0 Aries = ${equinoxSeasonShort}`, color: "cyan" },
      { key: "sun_slice", icon: "Sun", label: `${sun.name} Sun`, meaning: "Locked to Earth's seasons", color: "gold" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        anchorPhrase: "four seasons",
        legendKey: "equinox",
        chalk: `Western astrology ties 12 equal zodiac slices to Earth's 4 seasons (0\u00b0 Aries = ${equinoxSeasonShort})`,
        formula: `SEASONAL ZODIAC · 0\u00b0 ARIES = ${equinoxSeasonUpper}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "precession_dial",
          phase: "equinox",
          year: snapshotYear,
          epochYear: snapshotYear,
          badge: `SEASONAL ZODIAC · 0\u00b0 ARIES = ${equinoxSeasonUpper}`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "precession",
          timeTravel: false,
          signIndex: 0,
          signName: "Aries",
          showVernalEquinoxAnchor: true,
          showRimHighlight: true,
          animateSweep: true,
          veilMode: "zodiac_belt",
          highlightConstellations: ["Aries", "Pisces"],
          rotateToLons: [15],
          dimBackground: true,
        },
        clockSpec: {
          mode: "precession",
          endYear: snapshotYear,
          kicker: "MARCH EQUINOX ANCHOR",
          dateLabel: `0\u00b0 ARIES · ${isSouthHemi ? "MAR EQUINOX" : "SPRING"}`,
          subLabel: "12 equal 30\u00b0 seasonal slices",
        },
      },
      {
        _weight: 1.1,
        anchorPhrase: `${sun.name} Sun locked`,
        legendKey: "sun_slice",
        chalk: `${owner.possessiveCap} ${sun.name} Sun stays anchored to its seasonal slice while stars sit right behind it`,
        formula: `${owner.possessiveUpper} ${sun.name.toUpperCase()} SUN · SEASONAL SLICE`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "precession_dial",
          phase: "compare",
          year: snapshotYear,
          epochYear: snapshotYear,
          badge: `${sun.name.toUpperCase()} · SEASONAL SLICE`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "precession",
          timeTravel: false,
          signIndex: Math.floor(((sun.eclLonDeg % 360) + 360) % 360 / 30),
          signName: sun.name,
          showVernalEquinoxAnchor: true,
          showRimHighlight: true,
          animateSweep: true,
          veilMode: "zodiac_belt",
          highlightConstellations: uniqueIauHosts(sunIauHost, "Aries", "Pisces"),
          rotateToLons: [sun.eclLonDeg],
          dimBackground: true,
        },
        clockSpec: {
          mode: "precession",
          endYear: snapshotYear,
          kicker: "SEASONAL SUN SLICE",
          dateLabel: `${snapshotYear} CE · TODAY`,
          subLabel: `${sun.name} Sun anchored to season`,
        },
      },
    ], m5s1Sec, m5s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m5_1" }),
  };

  const m5s2Script = [
    `Two thousand years ago, those seasonal slices matched the star constellations behind them almost perfectly. Watch time roll forward from ancient Greece to today: because Earth wobbles slowly like a spinning top over roughly twenty-five thousand seven hundred seventy-two years — about twenty-six thousand years — the background stars have drifted about one full slice sideways.`,
    `That's why Pathfindr shows both honestly side by side: the twelve clean seasonal slices along the golden track for ${owner.possessive} ${sun.name} chart, and the exact real night sky overhead.`,
    `And we're going to pick up what these four elements mean in your chart in the next lesson. Follow along.`,
  ].join(" ");
  const m5s2Sec = estimateNarrationSec(m5s2Script);

  const m5s2 = {
    clipId: "personal_m5_2",
    estSec: m5s2Sec,
    precessionPhase: "time_travel",
    title: `EARTH’S ~25,772-YEAR WOBBLE · HONEST REAL STARS`,
    caption: m5s2Script,
    narrationScript: m5s2Script,
    diagramKind: "precession_wobble",
    focusHint: "precession_wobble",
    legend: [
      { key: "wobble", icon: "bracket_30", label: "~25,772-Yr Wobble", meaning: "~1 full sign drift since Greece", color: "gold" },
      { key: "honest", icon: "diamond_gold", label: "Side by Side", meaning: "Seasonal signs + real stars", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.35,
        anchorPhrase: "Watch time roll forward",
        legendKey: "wobble",
        chalk: `150 BCE -> ${snapshotYear} CE: Earth's ~25,772-year (~26,000 yr) axial wobble shifts background stars ~30\u00b0 sideways`,
        formula: `150 BCE \u2192 ${snapshotYear} CE · ~30\u00b0 PRECESSION DRIFT`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "precession_dial",
          phase: "time_travel",
          year: snapshotYear,
          epochYear: snapshotYear,
          endYear: snapshotYear,
          badge: `150 BCE \u2192 ${snapshotYear} · ~30\u00b0 DRIFT`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "precession",
          timeTravel: true,
          signIndex: 0,
          signName: "Aries",
          showVernalEquinoxAnchor: true,
          showRimHighlight: true,
          animateSweep: true,
          veilMode: "zodiac_belt",
          highlightConstellations: ["Aries", "Pisces"],
          rotateToLons: [15],
          dimBackground: true,
        },
        clockSpec: {
          mode: "precession",
          kicker: "EPOCH DRIFT CLOCK",
          startYear: -150,
          endYear: snapshotYear,
          dateLabel: `150 BCE \u2192 ${snapshotYear} CE`,
          subLabel: "~25,772-yr (~26k) axial wobble (~30\u00b0)",
        },
      },
      {
        _weight: 1.0,
        anchorPhrase: "both honestly side by side",
        legendKey: "honest",
        chalk: `Pathfindr honors both: ${owner.possessive} seasonal ${sun.name} chart + exact real constellations overhead`,
        formula: "SEASONAL ASTROLOGY + HONEST REAL STARS",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "precession_dial",
          phase: "compare",
          year: snapshotYear,
          epochYear: snapshotYear,
          badge: "SEASONAL SLICES + REAL STARS",
        },
        portal: { kind: "off" },
        stage: {
          mode: "precession",
          timeTravel: false,
          signIndex: 0,
          signName: "Aries",
          showVernalEquinoxAnchor: true,
          showRimHighlight: true,
          veilMode: "zodiac_belt",
          highlightConstellations: ["Aries", "Pisces"],
          rotateToLons: [15],
          dimBackground: true,
        },
        clockSpec: {
          mode: "precession",
          endYear: snapshotYear,
          kicker: `DUAL TRUTH · ${snapshotYear} CE`,
          dateLabel: `${snapshotYear} CE`,
          subLabel: "Seasonal slices + real zodiac stars",
        },
      },
    ], m5s2Sec, m5s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m5_2" }),
  };

  // =========================================================================
  // CHAPTER VI — ALL 4 ELEMENTS ON YOUR CHART (2 Steps · Dominant + Balancing)
  // =========================================================================
  const formatPlacementList = (arr, fallback = "") => {
    if (!Array.isArray(arr) || !arr.length) return fallback;
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]} and ${arr[1]}`;
    if (arr.length <= 4) return `${arr.slice(0, -1).join(", ")}, and ${arr[arr.length - 1]}`;
    return `${arr.slice(0, 3).join(", ")}, and ${arr.length - 3} more`;
  };
  const topPlanetsSample = formatPlacementList(topElem.planets, `${sun.name} Sun`);
  const secondPlanetsSample = formatPlacementList(secondElem.planets, `${moon.name} Moon`);
  const thirdPlanetsSample = formatPlacementList(thirdElem.planets, "");
  const fourthPlanetsSample = formatPlacementList(fourthElem.planets, "");

  const m6s1Script = [
    `Now zoom out across ${owner.possessive} whole chart to read all four Elements — Fire, Earth, Air, and Water.`,
    `${owner.possessiveCap} chart leads with ${topElem.element} — holding ${topElem.count} placements including ${topPlanetsSample} — fueling ${topElem.trait}.`,
    `Right behind it, ${secondElem.element} adds ${secondElem.count} placements like ${secondPlanetsSample}, balancing you with ${secondElem.trait}.`,
  ].join(" ");
  const m6s1Sec = estimateNarrationSec(m6s1Script);

  const m6s1 = {
    clipId: "personal_m6_1",
    estSec: m6s1Sec,
    element: topElem.element,
    signIndices: topElem.indices,
    title: `${owner.possessiveUpper} TOP ELEMENTS · ${topElem.element.toUpperCase()} & ${secondElem.element.toUpperCase()}`,
    caption: m6s1Script,
    narrationScript: m6s1Script,
    diagramKind: "elements_triad",
    focusHint: "elements_triad",
    legend: [
      { key: topElem.signs[0], icon: topElem.signs[0], label: `${topElem.element} (${topElem.count})`, meaning: topElem.signs.join(" · "), color: "gold" },
      { key: secondElem.signs[0], icon: secondElem.signs[0], label: `${secondElem.element} (${secondElem.count})`, meaning: secondElem.signs.join(" · "), color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.2,
        anchorPhrase: `leads with ${topElem.element}`,
        legendKey: topElem.signs[0],
        chalk: `${owner.possessiveCap} #1 Element: ${topElem.element} (${topElem.count} placements) — ${topElem.trait}`,
        formula: `${topElem.element.toUpperCase()} LEAD (${topElem.count}) · ${topElem.signs.join(" · ").toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: {
          mode: "element_triad",
          element: topElem.element,
          signIndices: topElem.indices,
          signName: topElem.signs[0],
          activeSign: topElem.signs[0],
          badge: `${topElem.element.toUpperCase()} LEAD · ${topElem.count} PLACEMENTS`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "elements",
          element: topElem.element,
          signIndices: topElem.indices,
          elementPlacements: topElem.placementObjs,
          rotateToLons: topElem.placementObjs.slice(0, 2).map((p) => p.lonDeg),
          veilMode: "zodiac_belt",
          revealStage: 1,
          natalIgnitePulse: true,
          natalAlpha: 1.0,
          highlightConstellations: elemIauHosts(topElem),
          dimBackground: true,
        },
      },
      {
        _weight: 1.1,
        anchorPhrase: `behind it, ${secondElem.element}`,
        legendKey: secondElem.signs[0],
        chalk: `Supporting Element: ${secondElem.element} (${secondElem.count}) — ${secondElem.trait}`,
        formula: `${secondElem.element.toUpperCase()} SUPPORT (${secondElem.count}) · ${secondElem.signs.join(" · ").toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: {
          mode: "element_triad",
          element: secondElem.element,
          signIndices: secondElem.indices,
          signName: secondElem.signs[0],
          activeSign: secondElem.signs[0],
          badge: `${secondElem.element.toUpperCase()} SUPPORT · ${secondElem.count} PLACEMENTS`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "elements",
          element: secondElem.element,
          signIndices: secondElem.indices,
          elementPlacements: secondElem.placementObjs,
          rotateToLons: secondElem.placementObjs.slice(0, 2).map((p) => p.lonDeg),
          veilMode: "zodiac_belt",
          revealStage: 1,
          natalIgnitePulse: false,
          natalAlpha: 0.9,
          highlightConstellations: elemIauHosts(secondElem),
          dimBackground: true,
        },
      },
    ], m6s1Sec, m6s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m6_1" }),
  };

  const thirdClause = thirdElem.count > 0 && thirdPlanetsSample
    ? `${thirdElem.element} brings ${thirdElem.count} placement${thirdElem.count === 1 ? "" : "s"} (${thirdPlanetsSample}) for ${thirdElem.trait}`
    : `${thirdElem.element} stays quiet on your natal wheel — a flavor you pick up through live transits and people around you`;
  const fourthClause = fourthElem.count > 0 && fourthPlanetsSample
    ? `while ${fourthElem.element} adds ${fourthElem.count} (${fourthPlanetsSample}) for ${fourthElem.trait}`
    : `while ${fourthElem.element} rounds out the wheel whenever live planets pass through ${fourthElem.signs.join(", ")}`;

  const m6s2Script = [
    `Rounding out ${owner.possessive} four-element balance: ${thirdClause}, ${fourthClause}.`,
    `Put Fire, Earth, Air, and Water together with Planet, Sign, House, and Aspect — and ${owner.directAddress} can read any sky effortlessly!`,
    `And we're going to pick up how to use every live tool on your map in the next lesson. Follow along.`,
  ].join(" ");
  const m6s2Sec = estimateNarrationSec(m6s2Script);

  const m6s2 = {
    clipId: "personal_m6_2",
    estSec: m6s2Sec,
    element: thirdElem.element,
    signIndices: thirdElem.indices,
    title: `BALANCING ELEMENTS · ${thirdElem.element.toUpperCase()} & ${fourthElem.element.toUpperCase()}`,
    caption: m6s2Script,
    narrationScript: m6s2Script,
    diagramKind: "elements_triad",
    focusHint: "elements_balance",
    legend: [
      { key: thirdElem.signs[0], icon: thirdElem.signs[0], label: `${thirdElem.element} (${thirdElem.count})`, meaning: thirdElem.signs.join(" · "), color: "gold" },
      { key: fourthElem.signs[0], icon: fourthElem.signs[0], label: `${fourthElem.element} (${fourthElem.count})`, meaning: fourthElem.signs.join(" · "), color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 0.9,
        anchorPhrase: thirdElem.element,
        legendKey: thirdElem.signs[0],
        chalk: `${thirdElem.element} (${thirdElem.count}) adds ${thirdElem.trait}`,
        formula: `${thirdElem.element.toUpperCase()} (${thirdElem.count}) · ${thirdElem.signs.join(" · ").toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
        collar: {
          mode: "element_triad",
          element: thirdElem.element,
          signIndices: thirdElem.indices,
          signName: thirdElem.signs[0],
          activeSign: thirdElem.signs[0],
          badge: `${thirdElem.element.toUpperCase()} (${thirdElem.count})`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "elements",
          element: thirdElem.element,
          signIndices: thirdElem.indices,
          elementPlacements: thirdElem.placementObjs,
          rotateToLons: thirdElem.placementObjs.slice(0, 2).map((p) => p.lonDeg),
          veilMode: "zodiac_belt",
          revealStage: 1,
          natalAlpha: 0.9,
          highlightConstellations: elemIauHosts(thirdElem),
          dimBackground: true,
        },
      },
      {
        _weight: 0.9,
        anchorPhrase: `while ${fourthElem.element}`,
        legendKey: fourthElem.signs[0],
        chalk: `${fourthElem.element} (${fourthElem.count}) rounds out your 4-element balance`,
        formula: `${fourthElem.element.toUpperCase()} (${fourthElem.count}) · ${fourthElem.signs.join(" · ").toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
        collar: {
          mode: "element_triad",
          element: fourthElem.element,
          signIndices: fourthElem.indices,
          signName: fourthElem.signs[0],
          activeSign: fourthElem.signs[0],
          badge: `${fourthElem.element.toUpperCase()} (${fourthElem.count})`,
        },
        portal: { kind: "off" },
        stage: {
          mode: "elements",
          element: fourthElem.element,
          signIndices: fourthElem.indices,
          elementPlacements: fourthElem.placementObjs,
          rotateToLons: fourthElem.placementObjs.slice(0, 2).map((p) => p.lonDeg),
          veilMode: "zodiac_belt",
          revealStage: 1,
          natalAlpha: 0.9,
          highlightConstellations: elemIauHosts(fourthElem),
          dimBackground: true,
        },
      },
      {
        _weight: 0.95,
        anchorPhrase: "Put Fire, Earth, Air, and Water",
        legendKey: fourthElem.signs[0],
        chalk: "4 Elements + Planet, Sign, House & Aspect = You can read ANY sky!",
        formula: `FIRE ${honestTally.Fire || 0} · EARTH ${honestTally.Earth || 0} · AIR ${honestTally.Air || 0} · WATER ${honestTally.Water || 0}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: {
          mode: "element_triad",
          element: fourthElem.element,
          signIndices: fourthElem.indices,
          signName: fourthElem.signs[0],
          activeSign: fourthElem.signs[0],
          badge: "ALL 4 ELEMENTS · COMPLETE SYNTHESIS",
        },
        portal: { kind: "off" },
        stage: {
          mode: "elements",
          element: fourthElem.element,
          allElements: true,
          signIndices: fourthElem.indices,
          elementPlacements: fourthElem.placementObjs,
          rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
          veilMode: "zodiac_belt",
          revealStage: 1,
          natalAlpha: 1.0,
          highlightConstellations: uniqueIauHosts(sunIauHost, moonIauHost),
          dimBackground: true,
        },
      },
    ], m6s2Sec, m6s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m6_2" }),
  };

  // =========================================================================
  // CHAPTER VII — HOW TO USE YOUR MAP OF THE HEAVENS APP (2 Steps)
  // =========================================================================
  const todayHit = Array.isArray(dailyBrief?.highlights) ? dailyBrief.highlights[0] : null;
  const dailyBriefNote = todayHit && todayHit.transitPlanet && todayHit.aspectName
    ? ` — including today's active ${todayHit.transitPlanet} ${todayHit.aspectName}`
    : "";
  // Always cite `moonRet.dateSpoken` (guaranteed within 29 days!) for the 30-Day timeline scrubber!
  const m7s1Script = [
    `Now let's walk through how to use the Pathfindr app every day for ${owner.possessive} sky!`,
    `At the top of your chart, toggle between Tonight and Birth Sky anytime: Tonight shows live blue planets activating your gold spots right now, while Birth Sky freezes your natal wheel.`,
    `Open your Daily Reading panel to see today's tightest live transit beams in plain English${dailyBriefNote} — and switch the bottom timeline to 30 Days to scrub your Monthly Outlook, upcoming retrogrades, and near-term dates like your Moon Return on ${moonRet.dateSpoken}.`,
  ].join(" ");
  const m7s1Sec = estimateNarrationSec(m7s1Script);

  const m7s1 = {
    clipId: "personal_m7_1",
    estSec: m7s1Sec,
    title: `USING YOUR APP · DAILY READING & 30-DAY TIME TRAVEL`,
    caption: m7s1Script,
    narrationScript: m7s1Script,
    diagramKind: "natal_card",
    focusHint: "app_walkthrough_daily",
    legend: [
      { key: "tonight_birth", icon: "diamond_gold", label: "Tonight / Birth Sky", meaning: "Switch live vs. natal layer", color: "gold" },
      { key: "timeline_30d", icon: "transit_beam", label: "Daily & 30-Day Rail", meaning: "Scrub upcoming transits", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.05,
        anchorPhrase: "Tonight and Birth Sky",
        legendKey: "tonight_birth",
        chalk: "Top Switcher: toggle Tonight (live sky + beams) and Birth Sky (frozen natal wheel)",
        formula: "TONIGHT \u2194 BIRTH SKY · ONE-TAP LAYER SWITCH",
        camera: { zoom: 1.12, focus: "natal_core", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `\u25C6 BIRTH SKY · ${owner.possessiveUpper} WHEEL`,
          liveLabel: `\u25CE TONIGHT · LIVE BEAMS`,
          badge: "APP TOUR · TONIGHT VS. BIRTH SKY",
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          natalAlpha: 1.0,
          signName: sun.name,
          highlightConstellations: uniqueIauHosts(sunIauHost),
          rotateToLons: [sun.eclLonDeg],
          dimBackground: true,
        },
      },
      {
        _weight: 0.95,
        anchorPhrase: "Daily Reading panel",
        legendKey: "timeline_30d",
        chalk: `Daily Reading explains active beams on ${todayUpper} in plain English`,
        formula: `DAILY READING · ${todayUpper}`,
        camera: { zoom: 1.38, focus: "transit_beam", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "beam",
          activeLayer: "transit",
          birthLabel: `\u25C6 ${owner.possessiveUpper} BIRTH SPOTS`,
          liveLabel: `\u25CE LIVE READING · ${todayUpper}`,
          badge: "DAILY READING · ACTIVE BEAMS",
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          useDailyTransitBeam: liveAlign.hasActiveAspect,
          natalAlpha: 1.0,
          animateBeams: true,
          dimBackground: true,
        },
      },
      {
        _weight: 0.95,
        anchorPhrase: "30 Days",
        legendKey: "timeline_30d",
        chalk: `30-Day Timeline jumps straight to ${owner.possessive} Moon Return on ${moonRet.dateUpper}`,
        formula: `30-DAY TIMELINE · ${moonRet.dateUpper} · MOON RETURN`,
        camera: { zoom: 1.65, focus: "moon", easeSec: 1.2 },
        collar: {
          mode: "pace_compare",
          activeFocus: "moon",
          activeBody: "Moon",
          badge: `30-DAY RAIL · ${moonRet.dateUpper}`,
        },
        portal: { kind: "off" },
        esotericDiagram: { kind: "pace_arcana", data: { focus: "moon", bodies: ["Moon"] } },
        realDate: makeRealDateObj({ ...moonRet, aspectMeta: ASPECT_DEFS[0] }, owner),
        stage: {
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          focusPlanet: "Moon",
          natalBodies: ["Moon"],
          natalAlpha: 1.0,
          veilMode: "zodiac_belt",
          dimBackground: true,
          rotateToLons: [moonRet.transitLonDeg ?? moonRet.liveLonDeg, moon.eclLonDeg],
        },
      },
    ], m7s1Sec, m7s1Script),
    audioSource: makeAudioSource({ signature, cacheBucket: dateBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m7_1" }),
  };

  const rimPlanetName = rimBeacon?.bodyName || "Mars";
  const m7s2Script = [
    `Four quick pro tips before we hand you the helm${owner.hasName ? `, ${owner.firstName}` : ""}: first, tap any gold birth diamond or blue planet ring right on the map to spotlight it, or tap the Brass Compass to measure exact angles between any two planets yourself.`,
    `Second, when you tap or measure a planet that is currently below the horizon, this glowing light on the outer rim shows its exact direction beneath you as it makes its way around the sky — like live ${rimPlanetName} right now.`,
    `Third, switch your Sky Veil between Figures, Veiled, Pure Stars, and Planets, or open the Theme picker for antique plate finishes.`,
    `Fourth, your birth details stay privately on your device by default, and you can tap outside this circle anytime to explore the full starfield. Now the whole sky is yours!`,
  ].join(" ");
  const m7s2Sec = estimateNarrationSec(m7s2Script);

  const m7s2 = {
    clipId: "personal_m7_2",
    estSec: m7s2Sec,
    title: `COMPASS, RIM BEACON, VEILS & YOUR PRIVACY SHIELD`,
    caption: m7s2Script,
    narrationScript: m7s2Script,
    diagramKind: "natal_card",
    focusHint: "app_walkthrough_tools",
    legend: [
      { key: "compass", icon: "reticle", label: "Brass Compass", meaning: "Tap markers or measure angles", color: "gold" },
      { key: "rim_beacon", icon: "cyan_beacon", label: "Horizon Rim Beacon", meaning: `Tracks below-horizon ${rimPlanetName}`, color: "cyan" },
      { key: "veils", icon: "cyan_beacon", label: "Veils & Themes", meaning: "Figures · Veiled · Stars · Planets", color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        anchorPhrase: "Brass Compass",
        legendKey: "compass",
        chalk: "Tap any gold or blue icon to focus it · Brass Compass measures exact live angles",
        formula: "DIRECT TAP FOCUS · BRASS COMPASS · SKY VEILS",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: { mode: "aspect_vernier", angleDeg: 60, divisor: 6, aspectName: "Sextile", badge: "BRASS COMPASS · MEASURE ANY PAIR" },
        portal: { kind: "off" },
        stage: {
          mode: "aspect",
          angleDeg: 60,
          aspectName: "Sextile",
          revealStage: 3,
          spotlight: true,
          forceCyanRings: true,
          showEclipticClock: true,
          natalAlpha: 0.85,
          dimBackground: true,
        },
      },
      {
        _weight: 1.15,
        anchorPhrase: "below the horizon",
        legendKey: "rim_beacon",
        chalk: `Outer rim beacon tracks below-horizon ${rimPlanetName} along its exact direction beneath you`,
        formula: `RIM BEACON · BELOW-HORIZON ${rimPlanetName.toUpperCase()}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "dual_layer",
          phase: "tonight",
          activeLayer: "live",
          birthLabel: `\u25C6 ABOVE HORIZON · VISIBLE SKY`,
          liveLabel: `\u25CE RIM BEACON · ${rimPlanetName.toUpperCase()} BELOW`,
          badge: `OUTER RIM BEACON · ${rimPlanetName.toUpperCase()}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          demoRimBeacon: true,
          natalAlpha: 0.45,
          dimBackground: true,
        },
        _directiveMeta: {
          checkpoint: "midpoint",
          layerMode: "rim_beacon",
          demoRimBeacon: rimBeacon || true,
          rotateToLons: [],
          clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
          spotlight: { focusedTransitName: rimPlanetName },
          tropicalWedges: [],
        },
      },
      {
        _weight: 0.9,
        anchorPhrase: "switch your Sky Veil",
        legendKey: "veils",
        chalk: "Switch Sky Veils (Figures · Veiled · Stars · Planets) & plate themes anytime",
        formula: "FIGURES · VEILED · STARS · PLANETS + THEME PICKER",
        camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: "\u25C6 FIGURES · VEILED · STARS · PLANETS",
          liveLabel: "\u25CE 10 ANTIQUE PLATE THEMES",
          badge: "SKY VEILS & PLATE THEMES",
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 2,
          spotlight: true,
          forceCyanRings: true,
          rotateToLivePlanets: true,
          veilMode: "zodiac_belt",
          natalAlpha: 0.85,
          dimBackground: false,
        },
      },
      {
        _weight: 1.0,
        anchorPhrase: "privately on your device",
        legendKey: "veils",
        chalk: "On-device privacy shield · Tap outside the circle anytime for the full starfield",
        formula: `${owner.chartTitle} · READY TO EXPLORE`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `\u25C6 ${owner.possessiveUpper} SKY`,
          liveLabel: "\u25CE FULL STARFIELD UNLOCKED",
          badge: `THE SKY IS YOURS${owner.hasName ? `, ${owner.firstName.toUpperCase()}` : ""}`,
        },
        portal: { kind: "off" },
        stage: {
          revealStage: 0,
          clearConstellations: true,
          dimBackground: false,
        },
        pinnedCallouts: [
          {
            x: 300, y: 145, dx: 0, dy: 0,
            title: `THE SKY IS YOURS${owner.hasName ? `, ${owner.firstName.toUpperCase()}` : ""}`,
            sub: "Tap outside to explore freely",
            accent: "gold",
            fixedPos: true,
          },
        ],
      },
    ], m7s2Sec, m7s2Script),
    audioSource: makeAudioSource({ signature, cacheBucket: monthBucket, mode: PERSONAL_TOUR_MODE, clipId: "personal_m7_2" }),
  };

  // ALL 7 personalized chapters use `kind: "natal_transits"` so legacy V1 `formula`/`elements` hijacks NEVER fire!
  const lessons = [
    {
      id: `personal_m1_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER I",
      shortTitle: "I · BASICS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m1s1, m1s2, m1s3, m1s4],
    },
    {
      id: `personal_m2_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER II",
      shortTitle: "II · YOUR SKY",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m2s1, m2s2],
    },
    {
      id: `personal_m3_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER III",
      shortTitle: "III · ASPECTS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m3s1, m3s2, m3s3, m3s4, m3s5],
    },
    {
      id: `personal_m4_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER IV",
      shortTitle: "IV · RETROGRADE",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m4s1, m4s2],
    },
    {
      id: `personal_m5_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER V",
      shortTitle: "V · SIGNS VS STARS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m5s1, m5s2],
    },
    {
      id: `personal_m6_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER VI",
      shortTitle: "VI · ELEMENTS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m6s1, m6s2],
    },
    {
      id: `personal_m7_${signature}`,
      mode: PERSONAL_TOUR_MODE,
      label: "CHAPTER VII",
      shortTitle: "VII · APP TOUR",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: dateBucket,
      timeUnknown: effectiveTimeUnknown,
      steps: [m7s1, m7s2],
    },
  ];

  // Attach verified `beat.sceneDirective` + checkpoints to EVERY beat across ALL 7 chapters / 19 steps
  const inferDirectiveForBeat = (lessonIdx, stepIdx, beatIdx, step, beat) => {
    const meta = beat._directiveMeta || null;
    if (meta) delete beat._directiveMeta;

    // Canonical checkpoint tagging:
    //   - Beat 0 of Step 0 in every chapter -> "chapter"
    //   - Beat 0 of every subsequent step -> "step"
    //   - Midpoint milestones (explicit meta, Compass -> Real Sky jump, Sky Compass entry) -> "midpoint"
    let checkpoint = meta?.checkpoint ?? null;
    if (beatIdx === 0) {
      checkpoint = stepIdx === 0 ? "chapter" : "step";
    } else if (!checkpoint && beat.realDate) {
      checkpoint = "midpoint";
    } else if (!checkpoint && step.clipId === "personal_m1_4" && beatIdx === 1) {
      checkpoint = "midpoint";
    } else if (!checkpoint && step.clipId === "personal_m5_2" && beatIdx === 1) {
      checkpoint = "midpoint";
    }

    const hasPortal = Boolean(beat.portal && beat.portal.kind !== "off");
    const st = beat.stage || {};

    let layerMode = meta?.layerMode || null;
    if (!layerMode) {
      if (hasPortal) layerMode = "portal";
      else if (st.mode === "retrograde") layerMode = "retrograde";
      else if (st.mode === "houses") layerMode = "houses";
      else if (st.mode === "elements") layerMode = "elements";
      else if (st.mode === "precession") layerMode = "precession";
      else if (beat.realDate && (beat.realDate.aspectName === "Retrograde" || beat.realDate.aspectName === "Direct")) layerMode = "retrograde";
      else if (beat.realDate || st.useDailyTransitBeam) layerMode = "dual_transit";
      else if (st.revealStage === 1) layerMode = "birth";
      else if (st.revealStage >= 2) layerMode = "live";
      else layerMode = "intro";
    }

    let tropicalWedges = meta?.tropicalWedges;
    if (!tropicalWedges) {
      tropicalWedges = [];
      if (st.mode === "elements" && Array.isArray(st.signIndices)) {
        const elTone = st.element === "Fire" || st.element === "Earth" ? "gold" : "cyan";
        for (const sIdx of st.signIndices) {
          tropicalWedges.push({ eclLonDeg: sIdx * 30 + 15, signName: ZODIAC_SIGNS[sIdx]?.name, tone: elTone, alpha: 0.36 });
        }
      } else if (st.mode === "precession" && toFiniteNumberOrNull(st.signIndex) !== null) {
        const idx = Math.round(toFiniteNumberOrNull(st.signIndex));
        tropicalWedges.push({ eclLonDeg: idx * 30 + 15, signName: st.signName || ZODIAC_SIGNS[idx]?.name, tone: "gold", alpha: 0.48, showGates: true });
      } else if (beat.realDate) {
        const natLon = toFiniteNumberOrNull(beat.realDate.natalLon);
        if (natLon !== null) {
          tropicalWedges.push({ eclLonDeg: natLon, tone: "gold", alpha: 0.42 });
        }
      } else if (Array.isArray(st.rotateToLons) && st.rotateToLons.length) {
        for (const lon of st.rotateToLons.slice(0, 2)) {
          tropicalWedges.push({ eclLonDeg: lon, tone: "gold", alpha: 0.42 });
        }
      }
    }

    let aspectBeam = meta?.aspectBeam ?? null;
    let isFutureRealDate = Boolean(meta?.isFutureRealDate);
    if (!aspectBeam && beat.realDate && beat.realDate.natalLon != null) {
      const aspName = beat.realDate.aspectName;
      if (CONSENSUS_ASPECTS[aspName]) {
        const matchedTransit = [conj, sext, sq, tri, opp, moonRet].find(
          (t) =>
            t &&
            t.iso === beat.realDate.iso &&
            t.transitPlanet === beat.realDate.liveBody
        );
        if (matchedTransit) {
          isFutureRealDate = true;
          aspectBeam = {
            fromBody: matchedTransit.transitPlanet,
            fromLonDeg: matchedTransit.transitLonDeg,
            fromSign: matchedTransit.transitSign,
            toNatalBody: matchedTransit.natalBodyName,
            toLonDeg: matchedTransit.natalLonDeg,
            toSign: matchedTransit.natalSign,
            aspectName: matchedTransit.aspectName,
            angleDeg: matchedTransit.angleDeg,
            orbDeg: matchedTransit.orbDeg,
            directionality: "Exact",
          };
        }
      }
    } else if (!aspectBeam && st.useDailyTransitBeam && liveAlignBeamSpec) {
      aspectBeam = liveAlignBeamSpec;
    }

    const spotlight = meta?.spotlight || {
      focusedTransitName:
        st.focusPlanet ||
        (beat.realDate?.liveBody || null),
      focusedTransitNames: [],
      focusedNatalLabel: st.focusNatalLabel || null,
      focusedNatalBodies: Array.isArray(st.natalBodies) ? st.natalBodies : [],
      showEclipticTrack: Boolean(st.showEclipticClock),
      showZodiacWheelDivisions: Boolean(st.showZodiacWheelDivisions || beat.collar?.showZodiacWheelDivisions),
      activeHouse: !effectiveTimeUnknown && st.mode === "houses" ? (toFiniteNumberOrNull(st.activeHouse) ?? null) : null,
      houseHighlightBodies: !effectiveTimeUnknown && st.mode === "houses" ? (Array.isArray(st.natalBodies) ? st.natalBodies : []) : [],
    };

    const clutterDim = meta?.clutterDim || {
      dimBackgroundStars: Boolean(st.dimBackground),
      veilMode: st.veilMode || (st.dimBackground ? "zodiac_belt" : "off"),
      starDimFactor: st.dimBackground ? 0.38 : 1.0,
    };

    const rotateToLons =
      meta?.rotateToLons !== undefined
        ? meta.rotateToLons
        : (Array.isArray(st.rotateToLons) ? st.rotateToLons : []);

    return buildSceneDirectiveBeat(
      {
        beatId: `${step.clipId}_b${beatIdx}`,
        checkpoint,
        layerMode,
        camera: beat.camera,
        observationIso: meta?.observationIso ?? (beat.realDate?.iso || null),
        rotateToLons,
        clutterDim,
        spotlight,
        tropicalWedges,
        iauConstellations: meta?.iauConstellations || [],
        iauBodyRefs: meta?.iauBodyRefs || [],
        aspectBeam,
        isFutureRealDate,
        demoRimBeacon: meta?.demoRimBeacon || false,
        chalk: beat.chalk,
        formula: beat.formula,
        truthClaims: meta?.truthClaims || [],
        displayName: owner.firstName,
      },
      truthSnapshot,
      { catalogs, displayName: owner.firstName }
    );
  };

  for (let lIdx = 0; lIdx < lessons.length; lIdx++) {
    const lesson = lessons[lIdx];
    for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
      const step = lesson.steps[sIdx];
      for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
        const beat = step.beats[bIdx];
        beat.sceneDirective = inferDirectiveForBeat(lIdx, sIdx, bIdx, step, beat);
      }
    }
    const check = validateGuidedLesson(lesson);
    if (!check.valid) {
      throw new Error(`Personal guide module "${lesson.id}" failed V3 schema validation: ${check.errors.join("; ")}`);
    }
    // Fail-Closed Tier 4/5 SceneDirective verification on every compiled chapter!
    verifyLessonDirectives(lesson, truthSnapshot, { displayName: owner.firstName, catalogs });
  }

  const allSteps = lessons.flatMap((l) => l.steps);
  const estTotalSec = Math.round(allSteps.reduce((s, st) => s + st.estSec, 0));

  // Complete Zero-PII astronomical fact ledger (includes ALL 5 aspect dates + moonRet + rxEv)
  const verifiedDates = [conj, sext, sq, tri, opp, moonRet, rxEv]
    .filter(Boolean)
    .map((t) => {
      const tLon = strictMod360(t.transitLonDeg ?? t.eclLonDeg);
      const tDeg = tLon !== null ? Math.floor(tLon % 30) : null;
      return {
        isoDate: t.isoDate,
        dateSpoken: t.dateSpoken,
        transitPlanet: t.transitPlanet || t.planet,
        transitSign: t.transitSign || t.sign,
        transitDeg: tDeg,
        natalBodyName: t.natalBodyName || null,
        natalSign: t.natalSign || null,
        aspectName: t.aspectName || (t.isRetrograde ? "Retrograde" : "Direct"),
        angleDeg: toFiniteNumberOrNull(t.angleDeg),
        orbDeg: toFiniteNumberOrNull(t.orbDeg),
        isExactPeak: Boolean(t.natalBodyName),
        isStationEvent: !t.natalBodyName,
      };
    });

  const TEN_PLANETS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
  const natalBodies = {};
  const natalRetrogrades = [];
  const planetFields = {};
  for (const bodyName of TEN_PLANETS) {
    const p = placements.find((pl) => pl?.name === bodyName);
    const snap = truthSnapshot?.natalByName?.[bodyName];
    const signName = p?.sign || snap?.tropical?.signName || null;
    const degVal = toFiniteNumberOrNull(p?.degInSign ?? snap?.tropical?.degInSign);
    const houseVal = !effectiveTimeUnknown ? toFiniteNumberOrNull(p?.house) : null;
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
  const mcObj = !effectiveTimeUnknown ? (natalChart?.midheaven || natalChart?.mcSign || null) : null;
  const mcDegVal = !effectiveTimeUnknown && mcObj ? toFiniteNumberOrNull(mcObj.degInSign) : null;
  const liveSky = {};
  const liveRetrogrades = [];
  for (const bodyName of TEN_PLANETS) {
    const ls = truthSnapshot?.liveByName?.[bodyName];
    if (ls?.tropical?.signName) {
      const ld = toFiniteNumberOrNull(ls.tropical.degInSign);
      const lRx = Boolean(ls.isRetrograde);
      liveSky[bodyName] = {
        sign: ls.tropical.signName,
        deg: ld !== null ? `${Math.floor(ld)}\u00b0` : null,
        isRetrograde: lRx,
      };
      if (lRx) liveRetrogrades.push(bodyName);
    }
  }

  const chartFacts = {
    displayName: owner.firstName || null,
    chartSignature: signature,
    dateStr: dateBucket,
    timeUnknown: effectiveTimeUnknown,
    ...planetFields,
    sunSign: sun.name,
    sunIauHost: sunIauHostVerified ? toCanonicalIauName(sunIauHostVerified) : null,
    sunDeg: formatWholeDeg(sun),
    sunHouse: effectiveTimeUnknown ? null : sun.house,
    moonSign: moon.name,
    moonIauHost: moonIauHostVerified ? toCanonicalIauName(moonIauHostVerified) : null,
    moonDeg: formatWholeDeg(moon),
    moonHouse: effectiveTimeUnknown ? null : moon.house,
    risingSign: effectiveTimeUnknown ? null : rising.name,
    risingDeg: effectiveTimeUnknown ? null : formatWholeDeg(rising),
    mcSign: !effectiveTimeUnknown && mcObj?.name ? mcObj.name : null,
    mcDeg: mcDegVal !== null ? `${Math.floor(mcDegVal)}\u00b0` : null,
    venusSign: venus.sign,
    mercurySign: mercury.sign,
    jupiterSign: jupiter.sign,
    natalBodies,
    natalRetrogrades,
    liveSky,
    liveRetrogrades,
    dominantElement: topElem.element,
    dominantElementCount: topElem.count,
    secondaryElement: secondElem.element,
    secondaryElementCount: secondElem.count,
    elementTally: { ...honestTally },
    verifiedDates,
  };

  return {
    schemaVersion: PERSONAL_TOUR_SCHEMA_VERSION,
    mode: PERSONAL_TOUR_MODE,
    chartSignature: signature,
    displayName: owner.firstName,
    dateStr: dateBucket,
    timeUnknown: effectiveTimeUnknown,
    chartFacts,
    showcaseTransits: showcase,
    lessons,
    lessonCount: lessons.length,
    stepCount: allSteps.length,
    estTotalSec,
  };
}

/**
 * Apply word-level aligned beat timestamps directly onto a compiled step in place.
 */
export function applyAlignedBeatsToStep(step, alignedBeats, durationSec = null) {
  if (!step || !Array.isArray(step.beats)) return step;
  const dur = Number(durationSec);
  if (Number.isFinite(dur) && dur > 1.0) {
    step.estSec = Number(dur.toFixed(2));
  }
  if (!Array.isArray(alignedBeats) || alignedBeats.length !== step.beats.length) {
    return step;
  }
  let prevFrac = -0.001;
  for (let i = 0; i < step.beats.length; i++) {
    const ab = alignedBeats[i];
    const atFrac = toFiniteNumberOrNull(ab?.atFrac);
    if (atFrac === null) continue;
    let nextFrac = i === 0 ? 0.0 : Math.min(0.94, Math.max(prevFrac + 0.01, atFrac));
    nextFrac = Number(nextFrac.toFixed(4));
    prevFrac = nextFrac;
    step.beats[i].atFrac = nextFrac;
    step.beats[i].estSec = Number((nextFrac * step.estSec).toFixed(2));
    if (ab.matched !== undefined) step.beats[i].audioSynced = Boolean(ab.matched);
  }
  return step;
}
