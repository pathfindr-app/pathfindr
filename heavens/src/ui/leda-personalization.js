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
import {
  computeBodyEclipticLonDeg,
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
  return strictMod360(deg) ?? 0;
}

function shortestArcDeg(a, b) {
  return computeEclipticDeltaDeg(a, b) ?? 180;
}

function normalizeIsoDateStr(dateInput) {
  if (typeof dateInput === "string") {
    const m = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    const parsed = Date.parse(dateInput);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString().slice(0, 10);
    }
  }
  if (dateInput instanceof Date && Number.isFinite(dateInput.getTime())) {
    return dateInput.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function jdUtcToIsoDateStr(jdUtc) {
  const ms = (Number(jdUtc) - 2440587.5) * 86400000.0;
  if (!Number.isFinite(ms)) return normalizeIsoDateStr();
  return new Date(ms).toISOString().slice(0, 10);
}

function jdUtcToIsoTimestamp(jdUtc) {
  const ms = (Number(jdUtc) - 2440587.5) * 86400000.0;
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

function buildTimedBeats(beatSpecs, totalSec) {
  const count = beatSpecs.length;
  if (count === 0) return [];
  const rawWeights = beatSpecs.map((b) => Math.max(0.1, Number(b._weight) || 1));
  const totalWeight = rawWeights.reduce((a, b) => a + b, 0);

  let acc = 0;
  return beatSpecs.map((raw, idx) => {
    const { _weight, ...clean } = raw;
    let atFrac = idx === 0 ? 0.0 : acc / totalWeight;
    acc += rawWeights[idx];
    // Guarantee strict monotonic progression within [0, 0.94]
    atFrac = idx === 0 ? 0.0 : Math.min(0.94, Math.max(0.05, Number(atFrac.toFixed(3))));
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
    latDeg: toFiniteNumberOrNull(src.latDeg) ?? 0,
    lonDeg: toFiniteNumberOrNull(src.lonDeg) ?? 0,
    timeUnknown,
  };
}

function ensureNatalChart(birthProfile, natalChart) {
  if (natalChart && natalChart.sunSign && natalChart.moonSign) {
    return natalChart;
  }
  const prof = resolveBirthProfile(birthProfile, null);
  return computeBirthChart(prof);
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
  // Quantize to 0.25 deg grid (~28km) and 5-minute time buckets
  const latBucket = Math.round(prof.latDeg * 4) / 4;
  const lonBucket = Math.round(prof.lonDeg * 4) / 4;
  let timeBucket = "noon_unknown";
  if (!prof.timeUnknown && prof.timeStr) {
    const parts = String(prof.timeStr).split(":").map((x) => Number(x) || 0);
    const totalMin = Math.floor((parts[0] * 60 + parts[1]) / 5) * 5;
    timeBucket = `m${totalMin}`;
  }
  const canonical = [
    "heavens-leda-v2",
    prof.dateStr,
    timeBucket,
    prof.tzOffsetStr,
    latBucket.toFixed(2),
    lonBucket.toFixed(2),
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
  return moon && Number.isFinite(moon.eclLonDeg) ? moon.eclLonDeg : 0;
}

function resolveTopDailyHits({ dailyBrief, natalChart, truthSnapshot, nowDateStr }) {
  const jdUtc = toFiniteNumberOrNull(truthSnapshot?.observation?.jdUtc) ?? dateToJdUtc(nowDateStr, "18:00:00", "+00:00");
  const jdTt = toFiniteNumberOrNull(truthSnapshot?.observation?.jdTt) ?? (jdUtc + 69.2 / 86400.0);
  const timeUnknown = Boolean(truthSnapshot?.timeUnknown || natalChart?.timeUnknown || natalChart?.profile?.timeUnknown);
  const highlights = Array.isArray(dailyBrief?.highlights) ? dailyBrief.highlights : [];
  const activeTransits = Array.isArray(truthSnapshot?.activeTransits) ? truthSnapshot.activeTransits : [];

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

  // M1-T5 Single Orb Contract:
  // Prefer caller's verified dailyBrief.highlights[0] when present (including natal_retrograde),
  // enriching with truthSnapshot coordinates & directionality; otherwise draw directly from
  // truthSnapshot.activeTransits (evaluated strictly through COMPASS_ASPECTS).
  let topHit = highlights[0] || toHitFromSnapshotTransit(activeTransits[0]) || null;

  if (topHit && !topHit.fromTruthSnapshot && topHit.kind !== "natal_retrograde") {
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
  }

  // Honest quiet-sky fallback ONLY when neither dailyBrief nor truthSnapshot has an active transit within COMPASS_ASPECTS orb
  if (!topHit) {
    const liveSun = truthSnapshot?.liveByName?.Sun || null;
    const sunLon = liveSun?.tropical?.eclLonDeg ?? computeBodyEclipticLonDeg("Sun", jdTt);
    const sunZod = eclipticLonToZodiac(sunLon);
    const sep = shortestArcDeg(sunLon, natalChart.sunSign.eclLonDeg);
    const nearest = COMPASS_ASPECTS.filter((a) => a.major).reduce((best, cur) =>
      Math.abs(sep - cur.angle) < Math.abs(sep - best.angle) ? cur : best
    );
    topHit = {
      kind: "aspect",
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
      aspectName: nearest.name,
      angleDeg: nearest.angle,
      orbDeg: Math.abs(sep - nearest.angle),
      directionality: "Applying",
      isRetrograde: false,
      isGentleWeather: true,
    };
  }

  // Secondary hit: prefer 2nd distinct highlight from dailyBrief, else 2nd distinct transit from truthSnapshot
  let secondHighlight = highlights.find((h, idx) =>
    idx > 0 &&
    (h.transitPlanet !== topHit.transitPlanet || h.natalBodyName !== topHit.natalBodyName)
  ) || null;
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

function findMonthlyPeakTransit(startJdUtc, rangeDays, natalChart, timeUnknown) {
  const transitBodies = ["Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const natalTargets = [
    {
      bodyName: "Sun",
      label: "Natal Sun",
      lon: natalChart.sunSign.eclLonDeg,
      sign: natalChart.sunSign.name,
      degFormatted: natalChart.sunSign.degFormatted,
      house: natalChart.sunSign.house,
      weight: 1.35,
    },
    {
      bodyName: "Moon",
      label: "Natal Moon",
      lon: natalChart.moonSign.eclLonDeg,
      sign: natalChart.moonSign.name,
      degFormatted: natalChart.moonSign.degFormatted,
      house: natalChart.moonSign.house,
      weight: 1.2,
    },
  ];
  if (!timeUnknown && natalChart.risingSign) {
    natalTargets.push({
      bodyName: "Ascendant",
      label: "Natal Rising",
      lon: natalChart.risingSign.eclLonDeg,
      sign: natalChart.risingSign.name,
      degFormatted: natalChart.risingSign.degFormatted,
      house: 1,
      weight: 1.25,
    });
  }
  const aspectDefs = [
    { name: "Conjunction", angle: 0, maxOrb: 4.0 },
    { name: "Trine", angle: 120, maxOrb: 4.0 },
    { name: "Square", angle: 90, maxOrb: 4.0 },
    { name: "Opposition", angle: 180, maxOrb: 4.0 },
    { name: "Sextile", angle: 60, maxOrb: 3.5 },
  ];

  let best = null;
  for (let d = 1; d <= rangeDays; d++) {
    const jdUtc = startJdUtc + d;
    const jdTt = jdUtc + 69.2 / 86400.0;
    for (const body of transitBodies) {
      const lon = computeBodyEclipticLonDeg(body, jdTt);
      for (const nt of natalTargets) {
        const sep = shortestArcDeg(lon, nt.lon);
        for (const asp of aspectDefs) {
          const orb = Math.abs(sep - asp.angle);
          if (orb <= asp.maxOrb) {
            const planetBoost = (body === "Jupiter" || body === "Saturn" || body === "Venus" || body === "Mars") ? 1.25 : 1.0;
            const score = (asp.maxOrb - orb) * 18 * nt.weight * planetBoost + (asp.angle === 0 ? 10 : 0);
            if (!best || score > best.score) {
              const z = eclipticLonToZodiac(lon);
              best = {
                score,
                jdUtc,
                isoDate: jdUtcToIsoDateStr(jdUtc),
                iso: `${jdUtcToIsoDateStr(jdUtc)}T18:00:00Z`,
                transitPlanet: body,
                transitLonDeg: lon,
                transitSign: z.name,
                transitDegFormatted: z.degFormatted,
                natalBodyName: nt.bodyName,
                natalLabel: nt.label,
                natalLonDeg: nt.lon,
                natalSign: nt.sign,
                natalDegFormatted: nt.degFormatted,
                natalHouse: nt.house,
                aspectName: asp.name,
                angleDeg: asp.angle,
                orbDeg: orb,
              };
            }
          }
        }
      }
    }
  }

  // Fallback if somehow no major aspect within 4° across 30 days: pick tightest Venus/Sun approach
  if (!best) {
    const jdUtc = startJdUtc + 12;
    const jdTt = jdUtc + 69.2 / 86400.0;
    const lon = computeBodyEclipticLonDeg("Venus", jdTt);
    const z = eclipticLonToZodiac(lon);
    best = {
      score: 1,
      jdUtc,
      isoDate: jdUtcToIsoDateStr(jdUtc),
      iso: `${jdUtcToIsoDateStr(jdUtc)}T18:00:00Z`,
      transitPlanet: "Venus",
      transitLonDeg: lon,
      transitSign: z.name,
      transitDegFormatted: z.degFormatted,
      natalBodyName: "Sun",
      natalLabel: "Natal Sun",
      natalLonDeg: natalChart.sunSign.eclLonDeg,
      natalSign: natalChart.sunSign.name,
      natalDegFormatted: natalChart.sunSign.degFormatted,
      natalHouse: natalChart.sunSign.house,
      aspectName: "Trine",
      angleDeg: 120,
      orbDeg: Math.abs(shortestArcDeg(lon, natalChart.sunSign.eclLonDeg) - 120),
    };
  }
  return best;
}

function findMonthlyKeyLunation(startJdUtc, rangeDays, natalChart) {
  let bestNew = null;
  let bestFull = null;
  for (let d = 1; d <= rangeDays; d++) {
    const jdUtc = startJdUtc + d;
    const jdTt = jdUtc + 69.2 / 86400.0;
    const sunLon = computeBodyEclipticLonDeg("Sun", jdTt);
    const moonLon = computeMoonEclipticLonDeg(jdUtc);
    const sep = shortestArcDeg(sunLon, moonLon);
    const newErr = sep;
    const fullErr = Math.abs(180 - sep);
    if (!bestNew || newErr < bestNew.err) {
      bestNew = { kind: "New Moon", err: newErr, jdUtc, moonLon };
    }
    if (!bestFull || fullErr < bestFull.err) {
      bestFull = { kind: "Full Moon", err: fullErr, jdUtc, moonLon };
    }
  }
  // Pick whichever lunation is tighter (prefer whichever falls cleanly in the 30-day window)
  const chosen = bestFull.err < bestNew.err ? bestFull : bestNew;
  const zod = eclipticLonToZodiac(chosen.moonLon);
  const risingIdx = natalChart.risingSign?.index ?? 0;
  const house = ((zod.index - risingIdx + 12) % 12) + 1;
  const isoDate = jdUtcToIsoDateStr(chosen.jdUtc);
  return {
    kind: chosen.kind,
    jdUtc: chosen.jdUtc,
    isoDate,
    iso: `${isoDate}T18:00:00Z`,
    moonLon: chosen.moonLon,
    sign: zod.name,
    degFormatted: zod.degFormatted,
    house,
  };
}

function getDominantElement(natalChart) {
  const tally = natalChart?.elementTally || { Fire: 3, Earth: 3, Air: 3, Water: 3 };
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
  nowDateStr,
  displayName,
  catalogs = null,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart);
  const dateBucket = normalizeIsoDateStr(nowDateStr);
  const obsInput =
    typeof nowDateStr === "string" && nowDateStr.includes("T")
      ? nowDateStr.trim()
      : dateBucket;
  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: obsInput,
    latDeg: prof.latDeg,
    lonDeg: prof.lonDeg,
    tzOffsetStr: prof.tzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const todayUpper = formatDateUpper(dateBucket);
  const todaySpoken = formatDateSpoken(dateBucket);
  const birthUpper = formatDateUpper(prof.dateStr);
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

  const step1Script = [
    `${owner.greeting} for ${todaySpoken}.`,
    `Those gold diamonds lock your personal birth snapshot: ${/^[AEIOU]/i.test(sunSign.name) ? "an" : "a"} ${sunSign.name} Sun that keeps your core self ${sunStyle.phrase}, paired with ${/^[AEIOU]/i.test(moonSign.name) ? "an" : "a"} ${moonSign.name} Moon that feels ${moonStyle.phrase}.`,
    risingSentence,
    `The glowing blue rings mark tonight’s live planets moving overhead right now — and wherever a blue ring lines up with one of your gold spots, your day comes into focus.`,
  ].join(" ");
  const step1Sec = estimateNarrationSec(step1Script);

  const sunWedgeIn = { eclLonDeg: sunSign.eclLonDeg, signName: sunSign.name, tone: "gold", alpha: 0.45 };
  const moonWedgeIn = { eclLonDeg: moonSign.eclLonDeg, signName: moonSign.name, tone: "gold", alpha: 0.4 };
  const liveBodyNames = truthSnapshot.livePlacements.slice(0, 6).map((p) => p.name);

  const s1BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
      legendKey: null,
      chalk: `${owner.chartLabel}: ${foundationSummaryShort}`,
      formula: `${owner.possessiveTitle} SKY · ${todayUpper}`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: {
        mode: "dual_layer",
        phase: "intro",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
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
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
        badge: `◆ ${sunSign.name.toUpperCase()} SUN · ${moonSign.name.toUpperCase()} MOON`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.15,
      legendKey: "live_planet",
      chalk: `Glowing blue rings track tonight’s live planets over ${owner.possessive} frozen birth spots`,
      formula: `◎ LIVE PLANETS TONIGHT · ${todayUpper}`,
      camera: { zoom: 1.15, focus: "live_planets", easeSec: 1.3 },
      collar: {
        mode: "dual_layer",
        phase: "tonight",
        activeLayer: "live",
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `◎ LIVE SKY · ${todayUpper}`,
      },
      portal: { kind: "off" },
    },
  ], step1Sec);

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

  // ---- STEP 2: Today's Tightest Live Transit ----
  const topPlanet = VALID_PLANET_NAMES.has(topHit.transitPlanet) ? topHit.transitPlanet : "Sun";
  const topRole = getPlanetRole(topPlanet);
  const topAspect = getAspectMeta(topHit.aspectName);
  const topAngle = toFiniteNumberOrNull(topHit.angleDeg) ?? topAspect.angleDeg;
  const topOrb = toFiniteNumberOrNull(topHit.orbDeg);
  const topOrbText = topOrb !== null ? `${topOrb.toFixed(1)}\u00b0` : "—";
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

  const isTopRx = topHit.kind === "natal_retrograde";
  const isTopGentle = Boolean(topHit.isGentleWeather);

  // Verify whether topHit is an exact live aspect within COMPASS_ASPECTS orb for aspectBeam
  const topDelta = computeEclipticDeltaDeg(topTransitLon, topNatalLon);
  const topCompassAsp = COMPASS_ASPECTS.find(
    (a) => a.name.toLowerCase() === topAspect.name.toLowerCase()
  );
  const topWithinOrb =
    !isTopRx &&
    !isTopGentle &&
    topCompassAsp != null &&
    topDelta !== null &&
    Math.abs(topDelta - topCompassAsp.angle) <= topCompassAsp.maxOrb + 0.05;

  const topAspectBeam = topWithinOrb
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
        `${topPlanet} governs ${topRole.domain}, and while it pauses in its passing-lane loop, ${topAspect.plainMeaning}.`,
        `Instead of forcing a quick answer today, ${topAspect.actionCue}.`,
      ].join(" ")
    : isTopGentle
      ? [
          `Today’s sky moves through a calm, open stretch with live ${topPlanet} gliding through ${topTransitSign} alongside your natal ${topNatalBody} in ${topNatalSign}${topHouseClause}.`,
          `Live ${topPlanet} brings ${topRole.domain} without a tight pressure angle, giving you clear space to set your own pace.`,
          `For you today, the clearest move is to ${topAspect.actionCue}.`,
        ].join(" ")
      : [
          `Today’s tightest live alignment on your chart is ${topPlanet} in ${topTransitSign} forming a ${topAngle}-degree ${topAspect.name} to your natal ${topNatalBody} in ${topNatalSign}, just ${topOrbText} from exact${topHouseClause}.`,
          `Live ${topPlanet} brings ${topRole.domain}, and this ${topAspect.name} ${topAspect.plainMeaning}.`,
          `For you today, the clearest move is to ${topAspect.actionCue}.`,
        ].join(" ");
  const step2Sec = estimateNarrationSec(step2Script);

  const topFormula = isTopRx
    ? `${topPlanet.toUpperCase()} \u211E IN ${topTransitSign.toUpperCase()} · PIT-STOP`
    : `${topPlanet.toUpperCase()} ${topAspect.symbol} NATAL ${topNatalBody.toUpperCase()} · ${topAngle}\u00b0 (${topOrbText} ORB)`;

  const step2Portal = isTopRx
    ? { kind: "retrograde", stepMode: "overtake" }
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
      legendKey: "top_aspect",
      chalk: isTopRx
        ? `Headline transit: ${topPlanet} Retrograde in ${topTransitSign}${topHouse ? ` (House ${topHouse})` : ""}`
        : `Tightest hit (${topOrbText} orb): Live ${topPlanet} (${topTransitSign}) ${topAngle}\u00b0 ${topAspect.name} Natal ${topNatalBody} (${topNatalSign})`,
      formula: topFormula,
      aspectAngle: topAngle,
      aspectName: topAspect.name,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
      collar: {
        mode: "aspect_vernier",
        angleDeg: topAngle,
        divisor: topAspect.divisor,
        aspectName: topAspect.name,
        orbDeg: topOrb !== null ? Number(topOrb.toFixed(2)) : null,
        activeBody: topPlanet,
        badge: `${topAngle}\u00b0 ${topAspect.name.toUpperCase()} · ${topOrbText} ORB`,
      },
      portal: step2Portal,
    },
    {
      _weight: 1.35,
      legendKey: topPlanet,
      chalk: `Zooming onto Live ${topPlanet} in ${topTransitSign} — ${topRole.domain}`,
      formula: `◎ LIVE ${topPlanet.toUpperCase()} · ${topTransitSign.toUpperCase()} (${topRole.drive})`,
      aspectAngle: topAngle,
      aspectName: topAspect.name,
      camera: { zoom: 1.52, focus: `planet:${topPlanet}`, easeSec: 1.3 },
      collar: {
        mode: "aspect_vernier",
        angleDeg: topAngle,
        divisor: topAspect.divisor,
        aspectName: topAspect.name,
        orbDeg: topOrb !== null ? Number(topOrb.toFixed(2)) : null,
        activeBody: topPlanet,
        badge: `LIVE ${topPlanet.toUpperCase()} · ${topOrbText} ORB`,
      },
      portal: { kind: "off" },
      realDate: {
        iso: obsIso,
        dateLabel: todayUpper,
        liveBody: topPlanet,
        natalLon: topNatalLon,
        aspectAngle: topAngle,
        aspectName: topAspect.name,
        accent: topAspect.accent,
        chartOwnerLabel: owner.ownerHeader,
        headline: `${todayUpper} · ${topPlanet.toUpperCase()} ${topAspect.symbol} ${topNatalBody.toUpperCase()}`,
        subline: `${topOrbText} orb · ${topAspect.shortVibe}${topHouse ? ` · House ${topHouse}` : ""}`,
        natalLabel: `◆ NATAL ${topNatalBody.toUpperCase()} · ${topNatalSign.toUpperCase()}`,
        natalShort: `${topNatalSign} ${topNatalBody}`,
        natalSub: `${birthUpper}${topHouse ? ` · House ${topHouse}` : ""}`,
        liveLabel: `◎ LIVE ${topPlanet.toUpperCase()} · ${topTransitSign.toUpperCase()}`,
        liveSub: `${topRole.drive} · ${todayUpper}`,
      },
    },
    {
      _weight: 1.05,
      legendKey: "top_aspect",
      chalk: `Action cue: ${topAspect.actionCue}`,
      formula: `ACTIVE BEAM · ${topPlanet.toUpperCase()} → NATAL ${topNatalBody.toUpperCase()}`,
      aspectAngle: topAngle,
      aspectName: topAspect.name,
      camera: { zoom: 1.26, focus: "transit_beam", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "beam",
        activeLayer: "transit",
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `ACTIVE BEAM · ${topOrbText} ORB`,
      },
      portal: { kind: "off" },
    },
  ], step2Sec);

  const s2SkipLiveAudit = !topHit.fromTruthSnapshot && !topWithinOrb;
  s2BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_2_b0", s2BeatsRaw[0], {
    checkpoint: "step",
    layerMode: isTopRx ? "retrograde" : "portal",
    rotateToLons: [topTransitLon, topNatalLon],
    spotlight: { focusedTransitName: topPlanet, focusedNatalLabel: `Natal ${topNatalBody}` },
    tropicalWedges: topWedges,
    iauBodyRefs: [{ body: topPlanet, isNatal: false }],
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });
  s2BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_2_b1", s2BeatsRaw[1], {
    checkpoint: "midpoint",
    layerMode: isTopRx ? "retrograde" : "dual_transit",
    observationIso: obsIso,
    rotateToLons: [topTransitLon, topNatalLon],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.35 },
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
    layerMode: isTopRx ? "retrograde" : "dual_transit",
    rotateToLons: [topTransitLon, topNatalLon],
    clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.4 },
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
    aspectAngle: topAngle,
    aspectName: topAspect.name,
    title: isTopRx
      ? `TODAY’S HEADLINE · ${topPlanet.toUpperCase()} RETROGRADE IN ${topTransitSign.toUpperCase()}`
      : `TODAY’S TIGHTEST TRANSIT · ${topPlanet.toUpperCase()} ${topAspect.symbol} ${topNatalBody.toUpperCase()}`,
    caption: step2Script,
    narrationScript: step2Script,
    diagramKind: isTopRx ? "retrograde_orbit" : "active_transit",
    focusHint: "closest_beam",
    legend: [
      {
        key: "top_aspect",
        icon: isTopRx ? "rx_loop" : `aspect_${topAspect.name}`,
        label: isTopRx ? `${topPlanet} \u211E` : `${topAngle}\u00b0 ${topAspect.name}`,
        meaning: isTopRx ? "Review & polish" : `${topOrbText} orb · ${topAspect.shortVibe}`,
        color: topAspect.accent === "cinnabar" ? "ember" : "gold",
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
  const secSign = useSecondaryAspect ? (secondHighlight.transitSign || secLiveRec?.tropical?.signName || liveMoon.sign) : liveMoon.sign;
  const secTransitLon = useSecondaryAspect ? toFiniteNumberOrNull(secondHighlight.transitLonDeg) : null;
  const secLon = secTransitLon !== null ? secTransitLon : (secLiveRec?.tropical?.eclLonDeg ?? liveMoon.eclLonDeg);
  const secStyle = getSignStyle(secSign);
  const secAspect = useSecondaryAspect ? getAspectMeta(secondHighlight.aspectName) : null;
  const secNatalTarget = useSecondaryAspect ? (secondHighlight.natalBodyName || "Moon") : "Moon";
  const secHouseVal = !prof.timeUnknown
    ? toFiniteNumberOrNull(useSecondaryAspect ? secondHighlight.natalHouse : liveMoon.house)
    : null;
  const secHouse = secHouseVal !== null ? Math.round(secHouseVal) : null;

  const step3Script = useSecondaryAspect
    ? [
        `Right underneath your main transit, live ${secBody} in ${secSign} forms ${/^[AEIOU]/i.test(secAspect.name) ? "an" : "a"} ${secAspect.name} to your natal ${secNatalTarget}, coloring today’s pace with ${/^[AEIOU]/i.test(secStyle.phrase) ? "an" : "a"} ${secStyle.phrase} tone.`,
        `Because ${secBody} moves at ${secRole.pace}, this window stays strongest for roughly ${secRole.windowLabel}.`,
        `Meanwhile, the fast Moon gliding through ${liveMoon.sign} shifts your hour-to-hour mood over the next 6 to 24 hours${secHouse ? `, spotlighting your House ${secHouse} area of ${getHouseTheme(secHouse)}` : ""}.`,
      ].join(" ")
    : [
        `To set your hour-to-hour rhythm today, watch the fast Moon gliding through ${liveMoon.sign}.`,
        `${/^[AEIOU]/i.test(liveMoon.sign) ? "An" : "A"} ${liveMoon.sign} Moon colors the emotional backdrop as ${secStyle.phrase}${secHouse ? `, moving right through your House ${secHouse} zone of ${getHouseTheme(secHouse)}` : ""}.`,
        `Because the Moon races around the wheel at over thirteen degrees a day, this lunar mood peaks across a crisp 6 to 24 hour window while slower outer planets hold the deeper chapter underneath.`,
      ].join(" ");
  const step3Sec = estimateNarrationSec(step3Script);

  const step3Focus = secBody === "Moon" ? "moon" : `planet:${secBody}`;
  const step3PaceBody = secBody === "Moon" ? "Moon" : (secRole.fast ? "both" : "Jupiter_Saturn");

  const s3BeatsRaw = buildTimedBeats([
    {
      _weight: 1.0,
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
      legendKey: secBody,
      chalk: `Degree lock: ${secBody} in ${secSign} (${secStyle.style})`,
      formula: `${secBody.toUpperCase()} [${secRole.drive}] × ${secSign.toUpperCase()} [${secStyle.style}]`,
      camera: { zoom: 1.55, focus: step3Focus, easeSec: 1.25 },
      collar: {
        mode: "degree_tracker",
        activeBody: secBody,
        activeSign: secSign,
        degEcl: Number(secLon.toFixed(2)),
        driveLabel: secRole.drive,
        styleLabel: secStyle.style,
        badge: `${secBody.toUpperCase()} · ${formatWholeDeg(secLon)} ${secSign.toUpperCase()}`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      legendKey: "Moon",
      chalk: `Fast Moon in ${liveMoon.sign} shifts mood over 6–24 hours; slower transits hold the deeper tide`,
      formula: `MOON IN ${liveMoon.sign.toUpperCase()} · 6–24 HR RHYTHM`,
      camera: { zoom: 1.32, focus: "moon", easeSec: 1.2 },
      collar: {
        mode: "pace_compare",
        activeBody: "Moon",
        badge: `MOON IN ${liveMoon.sign.toUpperCase()} · 6–24 HR`,
      },
      portal: { kind: "off" },
    },
  ], step3Sec);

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
    spotlight: { focusedTransitName: "Moon" },
    tropicalWedges: [liveMoonWedgeIn],
    iauBodyRefs: [{ body: "Moon", isNatal: false }],
    truthClaims: [{ kind: "placement", body: "Moon", isNatal: false, claimedSign: liveMoon.sign }],
  });

  const step3 = {
    clipId: "daily_leda_3",
    estSec: step3Sec,
    title: useSecondaryAspect
      ? `SECONDARY PULSE · ${secBody.toUpperCase()} IN ${secSign.toUpperCase()} (${secRole.shortWindow.toUpperCase()})`
      : `TONIGHT’S LUNAR MOOD · MOON IN ${liveMoon.sign.toUpperCase()} (6–24 HR)`,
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
  const domElem = getDominantElement(natalChart);
  const step4Script = [
    `Bringing your whole sky together for ${todaySpoken}: your chart leads with ${domElem.element} energy — ${domElem.trait}.`,
    isTopRx
      ? `With ${topPlanet} retrograde in ${topTransitSign} and the Moon moving through ${liveMoon.sign}, treat today as a calm checkpoint to polish what matters most.`
      : isTopGentle
        ? `With live ${topPlanet} moving steadily through ${topTransitSign} and the Moon in ${liveMoon.sign}, ${topAspect.actionCue}.`
        : `With live ${topPlanet} forming ${/^[AEIOU]/i.test(topAspect.name) ? "an" : "a"} ${topAspect.name} to your natal ${topNatalBody} and the Moon in ${liveMoon.sign}, ${topAspect.actionCue}.`,
    `Tap outside the circle anytime to explore tonight’s stars freely, or check back tomorrow as the sky keeps turning for you.`,
  ].join(" ");
  const step4Sec = estimateNarrationSec(step4Script);

  const s4BeatsRaw = buildTimedBeats([
    {
      _weight: 1.15,
      legendKey: "beam",
      chalk: `${owner.possessiveTitle} ${domElem.element}-led chart meets ${topPlanet} (${topAspect.shortVibe}) + ${liveMoon.sign} Moon`,
      formula: `${todayUpper} · ${topPlanet.toUpperCase()} × ${sunSign.name.toUpperCase()} SUN`,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
        liveLabel: `◎ LIVE SKY · ${todayUpper}`,
        badge: `${todayUpper} · DAILY SYNTHESIS`,
      },
      portal: { kind: "off" },
    },
    {
      _weight: 1.0,
      legendKey: "natal_diamond",
      chalk: `Action cue: ${topAspect.actionCue}`,
      formula: `YOUR SKY IS READY · ${todayUpper}`,
      camera: { zoom: 1.12, focus: "natal_core", easeSec: 1.25 },
      collar: {
        mode: "dual_layer",
        phase: "both",
        activeLayer: "both",
        birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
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
          sub: `${topPlanet} (${topAspect.shortVibe}) · ${liveMoon.sign} Moon`,
          accent: "cyan",
          fixedPos: true,
        },
      ],
    },
  ], step4Sec);

  const domElemWedges = domElem.indices.map((idx) => ({
    eclLonDeg: idx * 30 + 15,
    signName: ZODIAC_SIGNS[idx]?.name,
    tone: domElem.element === "Fire" || domElem.element === "Earth" ? "gold" : "cyan",
    alpha: 0.35,
  }));

  s4BeatsRaw[0].sceneDirective = makeBeatDirective("daily_leda_4_b0", s4BeatsRaw[0], {
    checkpoint: "step",
    layerMode: "elements",
    tropicalWedges: domElemWedges,
    aspectBeam: topAspectBeam,
    skipLiveAspectAudit: s2SkipLiveAudit,
  });
  s4BeatsRaw[1].sceneDirective = makeBeatDirective("daily_leda_4_b1", s4BeatsRaw[1], {
    checkpoint: null,
    layerMode: "birth",
    rotateToLons: [sunSign.eclLonDeg, moonSign.eclLonDeg],
    spotlight: { focusedNatalBodies: ["Sun", "Moon"] },
    tropicalWedges: [sunWedgeIn, moonWedgeIn],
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
      { key: "beam", icon: "transit_beam", label: "Today’s Focus", meaning: `${topPlanet} · ${topAspect.shortVibe}`, color: "cyan" },
    ],
    beats: s4BeatsRaw,
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.DAILY_LEDA,
      clipId: "daily_leda_4",
    }),
  };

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
    steps: [step1, step2, step3, step4],
  };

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
  displayName,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart);
  const dateBucket = normalizeIsoDateStr(nowDateStr);
  const startJdUtc = dateToJdUtc(dateBucket, "18:00:00", "+00:00");
  const rangeDays = Number(outlook?.rangeDays) > 7 ? Math.min(45, Number(outlook.rangeDays)) : 30;
  const endDateStr = jdUtcToIsoDateStr(startJdUtc + rangeDays);
  const owner = makeOwnerTokens(displayName);
  const signature = computeAnonymousChartSignature(prof);

  const sunSign = natalChart.sunSign;
  const moonSign = natalChart.moonSign;
  const risingSign = natalChart.risingSign;
  const birthUpper = formatDateUpper(prof.dateStr);
  const startUpper = formatDateUpper(dateBucket);
  const endUpper = formatDateUpper(endDateStr);
  const startSpoken = formatDateSpoken(dateBucket);

  const alerts = Array.isArray(outlook)
    ? outlook
    : Array.isArray(outlook?.alerts)
      ? outlook.alerts
      : scanOutlookAlerts(startJdUtc, rangeDays, null, natalChart);

  const peakTransit = outlook?.peakTransits?.[0] || findMonthlyPeakTransit(startJdUtc, rangeDays, natalChart, prof.timeUnknown);
  const lunation = outlook?.lunations?.[0] || findMonthlyKeyLunation(startJdUtc, rangeDays, natalChart);

  // Choose most significant retrograde/station alert in the 30-day window (prefer station_retrograde/station_direct over active)
  const stationAlert = alerts.find((a) => a.type === "station_retrograde" || a.type === "station_direct") || null;
  const activeRxAlert = alerts.find((a) => a.type === "retrograde_active") || null;
  const chosenAlert = stationAlert || activeRxAlert || null;

  // ---- STEP 1: 30-Day Sky Horizon ----
  const startSunLon = computeBodyEclipticLonDeg("Sun", startJdUtc + 69.2 / 86400.0);
  const startSunZod = eclipticLonToZodiac(startSunLon);
  const horizonChartNote = prof.timeUnknown
    ? `anchored to your ${sunSign.name} Sun and ${moonSign.name} Moon (Noon chart)`
    : `anchored to your ${sunSign.name} Sun, ${moonSign.name} Moon, and ${risingSign.name} Rising`;

  const m1Script = [
    `${owner.greeting} — here is your 30-day Monthly Leda Outlook starting ${startSpoken}, ${horizonChartNote}.`,
    `Over the next month, the Sun glides through ${startSunZod.name} while we jump your live star map forward to three key dates: your peak personal transit on ${formatDateSpoken(peakTransit.isoDate)}, ${chosenAlert ? `${chosenAlert.planet} shifting gears on ${formatDateSpoken(jdUtcToIsoDateStr(chosenAlert.jdUtc))}` : "the slower outer-planet tide shaping your chapter"}, and the ${lunation.kind} in ${lunation.sign} on ${formatDateSpoken(lunation.isoDate)}.`,
  ].join(" ");
  const m1Sec = estimateNarrationSec(m1Script);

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
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        legendKey: "natal_diamond",
        chalk: `${owner.possessiveTitle} 30-day roadmap: ${startUpper} through ${endUpper}`,
        formula: `MONTHLY OUTLOOK · ${startUpper} → ${endUpper}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.2 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
          liveLabel: `◎ MONTH START · ${startUpper}`,
          badge: `30-DAY OUTLOOK · ${startUpper}`,
        },
        portal: { kind: "off" },
        realDate: {
          iso: `${dateBucket}T18:00:00Z`,
          dateLabel: startUpper,
          liveBody: "Sun",
          natalLon: sunSign.eclLonDeg,
          aspectAngle: 0,
          aspectName: "Conjunction",
          accent: "gold",
          chartOwnerLabel: owner.ownerHeader,
          headline: `MONTH START · ${startUpper}`,
          subline: `Sun in ${startSunZod.name} · 30-day window opens for ${owner.possessive} chart`,
          natalLabel: `◆ ${owner.possessiveTitle} SUN · ${sunSign.name.toUpperCase()}`,
          natalShort: `${sunSign.name} Sun`,
          natalSub: `${birthUpper}${!prof.timeUnknown ? ` · House ${sunSign.house}` : " · Noon Chart"}`,
          liveLabel: `◎ LIVE SUN · ${startSunZod.name.toUpperCase()}`,
          liveSub: `Window start · ${startUpper}`,
        },
      },
      {
        _weight: 1.25,
        legendKey: "live_planet",
        chalk: `Key dates ahead: ${formatDateUpper(peakTransit.isoDate)} (${peakTransit.transitPlanet}) · ${formatDateUpper(lunation.isoDate)} (${lunation.kind})`,
        formula: `KEY DATES · ${formatDateUpper(peakTransit.isoDate)} & ${formatDateUpper(lunation.isoDate)}`,
        camera: { zoom: 1.15, focus: "live_planets", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "tonight",
          activeLayer: "live",
          birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
          liveLabel: `◎ 30-DAY WINDOW · ${startUpper}`,
          badge: `TIME-TRAVEL READY · 30 DAYS`,
        },
        portal: { kind: "off" },
      },
    ], m1Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_1",
    }),
  };

  // ---- STEP 2: Peak Personal Transit Window (Real-Date Jump!) ----
  const peakAspect = getAspectMeta(peakTransit.aspectName);
  const peakRole = getPlanetRole(peakTransit.transitPlanet);
  const peakDateUpper = formatDateUpper(peakTransit.isoDate);
  const peakDateSpoken = formatDateSpoken(peakTransit.isoDate);
  const peakOrbVal = toFiniteNumberOrNull(peakTransit.orbDeg);
  const peakOrbStr = peakOrbVal !== null ? `${peakOrbVal.toFixed(1)}\u00b0` : "—";
  const peakHouseClause = !prof.timeUnknown && peakTransit.natalHouse
    ? ` in your House ${peakTransit.natalHouse} zone of ${getHouseTheme(peakTransit.natalHouse)}`
    : "";

  const m2Script = [
    `Jump your star map forward to ${peakDateSpoken} — your standout personal transit of the month.`,
    `Live ${peakTransit.transitPlanet} in ${peakTransit.transitSign} locks into a ${peakAspect.angleDeg}-degree ${peakAspect.name} with your natal ${peakTransit.natalBodyName} in ${peakTransit.natalSign}${peakHouseClause}, tightening to ${peakOrbStr}.`,
    `Because ${peakTransit.transitPlanet} carries ${peakRole.domain}, this ${peakAspect.name} ${peakAspect.plainMeaning}. Mark that week to ${peakAspect.actionCue}.`,
  ].join(" ");
  const m2Sec = estimateNarrationSec(m2Script);

  const step2 = {
    clipId: "monthly_leda_2",
    estSec: m2Sec,
    aspectAngle: peakAspect.angleDeg,
    aspectName: peakAspect.name,
    title: `PEAK TRANSIT · ${peakDateUpper} (${peakTransit.transitPlanet.toUpperCase()} ${peakAspect.symbol} ${peakTransit.natalBodyName.toUpperCase()})`,
    caption: m2Script,
    narrationScript: m2Script,
    diagramKind: "active_transit",
    focusHint: "closest_beam",
    legend: [
      { key: "peak_aspect", icon: `aspect_${peakAspect.name}`, label: `${peakAspect.angleDeg}\u00b0 ${peakAspect.name}`, meaning: `${peakDateUpper} · ${peakOrbStr} orb`, color: peakAspect.accent === "cinnabar" ? "ember" : "gold" },
      { key: peakTransit.transitPlanet, icon: peakTransit.transitPlanet, label: `Live ${peakTransit.transitPlanet}`, meaning: `${peakTransit.transitSign} · ${peakRole.shortWindow}`, color: "cyan" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        legendKey: "peak_aspect",
        chalk: `${peakDateUpper}: Live ${peakTransit.transitPlanet} (${peakTransit.transitSign}) ${peakAspect.angleDeg}\u00b0 ${peakAspect.name} Natal ${peakTransit.natalBodyName}`,
        formula: `${peakDateUpper} · ${peakTransit.transitPlanet.toUpperCase()} ${peakAspect.symbol} ${peakTransit.natalBodyName.toUpperCase()}`,
        aspectAngle: peakAspect.angleDeg,
        aspectName: peakAspect.name,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.05 },
        collar: {
          mode: "aspect_vernier",
          angleDeg: peakAspect.angleDeg,
          divisor: peakAspect.divisor,
          aspectName: peakAspect.name,
          orbDeg: peakOrbVal !== null ? Number(peakOrbVal.toFixed(2)) : null,
          badge: `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`,
        },
        portal: {
          kind: "aspect_hinge",
          storyStage: peakAspect.storyStage,
          fromAngleDeg: peakAspect.angleDeg === 0 ? 30 : Math.max(0, peakAspect.angleDeg - 26),
          angleDeg: peakAspect.angleDeg,
          glideSec: 2.0,
          goldLabel: `◆ NATAL ${peakTransit.natalBodyName.toUpperCase()} · ${peakTransit.natalSign.toUpperCase()}`,
          blueLabel: `◎ ${peakTransit.transitPlanet.toUpperCase()} · ${peakDateUpper}`,
          footTitle: `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`,
          footSub: `${peakOrbStr} orb · ${peakAspect.shortVibe}`,
        },
      },
      {
        _weight: 1.35,
        legendKey: peakTransit.transitPlanet,
        chalk: `REAL SKY · ${peakDateUpper}: Live ${peakTransit.transitPlanet} hits ${owner.possessive} ${peakTransit.natalSign} ${peakTransit.natalBodyName}`,
        formula: `REAL SKY · ${peakDateUpper} (${peakOrbStr} ORB)`,
        aspectAngle: peakAspect.angleDeg,
        aspectName: peakAspect.name,
        camera: { zoom: 1.45, focus: `planet:${peakTransit.transitPlanet}`, easeSec: 1.3 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
          liveLabel: `◎ REAL SKY · ${peakDateUpper}`,
          badge: `${peakDateUpper} · ${peakAspect.angleDeg}\u00b0 ${peakAspect.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
        realDate: {
          iso: peakTransit.iso || `${peakTransit.isoDate}T18:00:00Z`,
          dateLabel: peakDateUpper,
          liveBody: peakTransit.transitPlanet,
          natalLon: peakTransit.natalLonDeg,
          aspectAngle: peakAspect.angleDeg,
          aspectName: peakAspect.name,
          accent: peakAspect.accent,
          chartOwnerLabel: owner.ownerHeader,
          headline: `${peakDateUpper} · PEAK ${peakAspect.name.toUpperCase()}`,
          subline: `Live ${peakTransit.transitPlanet} → ${owner.possessive} ${peakTransit.natalSign} ${peakTransit.natalBodyName}${!prof.timeUnknown && peakTransit.natalHouse ? ` (House ${peakTransit.natalHouse})` : ""}`,
          natalLabel: `◆ NATAL ${peakTransit.natalBodyName.toUpperCase()} · ${peakTransit.natalSign.toUpperCase()}`,
          natalShort: `${peakTransit.natalSign} ${peakTransit.natalBodyName}`,
          natalSub: `${birthUpper}${!prof.timeUnknown && peakTransit.natalHouse ? ` · House ${peakTransit.natalHouse}` : ""}`,
          liveLabel: `◎ LIVE ${peakTransit.transitPlanet.toUpperCase()} · ${peakTransit.transitSign.toUpperCase()}`,
          liveSub: `${peakOrbStr} orb · ${peakDateUpper}`,
        },
      },
    ], m2Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_2",
    }),
  };

  // ---- STEP 3: Retrograde, Station, or Slow Outer-Planet Tide (Real-Date Jump!) ----
  const alertJdUtc = chosenAlert?.jdUtc ? Number(chosenAlert.jdUtc) : (startJdUtc + 15);
  const alertIsoDate = jdUtcToIsoDateStr(alertJdUtc);
  const alertDateUpper = formatDateUpper(alertIsoDate);
  const alertDateSpoken = formatDateSpoken(alertIsoDate);
  const alertBody = (chosenAlert && VALID_PLANET_NAMES.has(chosenAlert.planet)) ? chosenAlert.planet : "Jupiter";
  const alertLon = computeBodyEclipticLonDeg(alertBody, alertJdUtc + 69.2 / 86400.0);
  const alertZod = eclipticLonToZodiac(alertLon);
  const alertSign = chosenAlert?.sign || alertZod.name;
  const alertRole = getPlanetRole(alertBody);
  const alertIsStationRx = chosenAlert?.type === "station_retrograde";
  const alertIsStationDir = chosenAlert?.type === "station_direct";
  const alertIsActiveRx = chosenAlert?.type === "retrograde_active";
  const hasRxEvent = Boolean(alertIsStationRx || alertIsStationDir || alertIsActiveRx);

  const m3Script = alertIsStationRx
    ? [
        `On ${alertDateSpoken}, watch ${alertBody} station retrograde in ${alertSign}.`,
        `Remember, planets never truly fly backward — Earth is simply passing in the inner lane, creating a calm pit stop for ${alertRole.domain}.`,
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
    beats: buildTimedBeats([
      {
        _weight: 1.0,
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
              activeSign: alertSign,
              degEcl: Number(alertLon.toFixed(2)),
              isRetrograde: !alertIsStationDir,
              motionDir: alertIsStationDir ? "prograde" : "retrograde",
              badge: `${alertDateUpper} · ${alertBody.toUpperCase()} ${alertIsStationDir ? "DIRECT" : "Rx"}`,
            }
          : {
              mode: "pace_compare",
              activeBody: "Jupiter_Saturn",
              badge: `SLOW TIDE · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
            },
        portal: hasRxEvent
          ? { kind: "retrograde", stepMode: alertIsStationRx ? "station_rx" : "overtake" }
          : { kind: "planetary_pace", focus: "outer" },
      },
      {
        _weight: 1.25,
        legendKey: "pace",
        chalk: `REAL SKY · ${alertDateUpper}: ${alertBody} at ${formatWholeDeg(alertLon)} ${alertSign} (${alertRole.drive})`,
        formula: `REAL SKY · ${alertDateUpper} · ${alertBody.toUpperCase()} ${formatWholeDeg(alertLon)} ${alertSign.toUpperCase()}`,
        camera: { zoom: 1.42, focus: `planet:${alertBody}`, easeSec: 1.25 },
        collar: {
          mode: "degree_tracker",
          activeBody: alertBody,
          activeSign: alertSign,
          degEcl: Number(alertLon.toFixed(2)),
          isRetrograde: hasRxEvent && !alertIsStationDir,
          motionDir: (hasRxEvent && !alertIsStationDir) ? "retrograde" : "prograde",
          badge: `${alertDateUpper} · ${alertBody.toUpperCase()} ${alertSign.toUpperCase()}`,
        },
        portal: { kind: "off" },
        realDate: {
          iso: `${alertIsoDate}T18:00:00Z`,
          dateLabel: alertDateUpper,
          liveBody: alertBody,
          natalLon: sunSign.eclLonDeg,
          aspectAngle: 0,
          aspectName: hasRxEvent ? "Retrograde" : "Conjunction",
          accent: hasRxEvent ? "cinnabar" : "gold",
          chartOwnerLabel: owner.ownerHeader,
          headline: `${alertDateUpper} · ${alertBody.toUpperCase()} IN ${alertSign.toUpperCase()}`,
          subline: hasRxEvent ? `${chosenAlert.title} · Refine & polish` : `Long-range ${alertRole.drive.toLowerCase()} tide`,
          natalLabel: `◆ ${owner.possessiveTitle} SUN · ${sunSign.name.toUpperCase()}`,
          natalShort: `${sunSign.name} Sun`,
          natalSub: `${birthUpper}`,
          liveLabel: `◎ LIVE ${alertBody.toUpperCase()} · ${alertSign.toUpperCase()}`,
          liveSub: `${alertDateUpper} · ${alertRole.shortWindow}`,
        },
      },
    ], m3Sec),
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

  const m4Script = [
    `Finally, jump to ${lunDateSpoken} for the month’s headline ${lunation.kind} in ${lunation.sign}${lunHouseClause}.`,
    isFullMoon
      ? `A Full Moon brings clarity and culmination, lighting up ${lunation.sign}’s ${lunStyle.phrase} style so you can celebrate progress and release what feels heavy.`
      : `A New Moon resets the monthly slate in ${lunation.sign}’s ${lunStyle.phrase} style — a clean moment to plant one fresh intention.`,
    `Keep these dates in your pocket: ${peakDateUpper} for your peak transit, and ${lunDateUpper} for your lunar reset. Your sky is ready whenever you want to time-travel ahead.`,
  ].join(" ");
  const m4Sec = estimateNarrationSec(m4Script);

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
      { key: "natal_diamond", icon: "diamond_gold", label: "Monthly Compass", meaning: !prof.timeUnknown ? `House ${lunation.house} · ${getHouseTheme(lunation.house)}` : `${sunSign.name} Sun anchor`, color: "gold" },
    ],
    beats: buildTimedBeats([
      {
        _weight: 1.2,
        legendKey: "Moon",
        chalk: `REAL SKY · ${lunDateUpper}: ${lunation.kind} at ${formatWholeDeg(lunation.moonLon)} ${lunation.sign}${!prof.timeUnknown ? ` (House ${lunation.house})` : ""}`,
        formula: `${lunDateUpper} · ${lunation.kind.toUpperCase()} IN ${lunation.sign.toUpperCase()}`,
        camera: { zoom: 1.38, focus: "moon", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
          liveLabel: `◎ ${lunation.kind.toUpperCase()} · ${lunDateUpper}`,
          badge: `${lunDateUpper} · ${lunation.kind.toUpperCase()}`,
        },
        portal: { kind: "off" },
        realDate: {
          iso: lunation.iso || `${lunation.isoDate}T18:00:00Z`,
          dateLabel: lunDateUpper,
          liveBody: "Moon",
          natalLon: moonSign.eclLonDeg,
          aspectAngle: isFullMoon ? 180 : 0,
          aspectName: isFullMoon ? "Opposition" : "Conjunction",
          accent: "cyan",
          chartOwnerLabel: owner.ownerHeader,
          headline: `${lunDateUpper} · ${lunation.kind.toUpperCase()} IN ${lunation.sign.toUpperCase()}`,
          subline: !prof.timeUnknown
            ? `House ${lunation.house} (${getHouseTheme(lunation.house)}) · ${isFullMoon ? "Clarity & release" : "Fresh monthly reset"}`
            : `${lunStyle.style} · ${isFullMoon ? "Clarity & release" : "Fresh monthly reset"}`,
          natalLabel: `◆ ${owner.possessiveTitle} MOON · ${moonSign.name.toUpperCase()}`,
          natalShort: `${moonSign.name} Moon`,
          natalSub: `${birthUpper}`,
          liveLabel: `◎ ${lunation.kind.toUpperCase()} · ${lunation.sign.toUpperCase()}`,
          liveSub: `${lunDateUpper}`,
        },
      },
      {
        _weight: 1.0,
        legendKey: "natal_diamond",
        chalk: `Monthly takeaway: ${peakDateUpper} (${peakTransit.transitPlanet}) + ${lunDateUpper} (${lunation.kind})`,
        formula: `30-DAY COMPASS COMPLETE · ${startUpper}–${endUpper}`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: {
          mode: "dual_layer",
          phase: "both",
          activeLayer: "both",
          birthLabel: `◆ GOLD · ${owner.possessiveTitle} ${birthUpper} SKY`,
          liveLabel: `◎ ${lunDateUpper} · MONTHLY CLOSE`,
          badge: `MONTHLY OUTLOOK COMPLETE`,
        },
        portal: { kind: "off" },
      },
    ], m4Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
      clipId: "monthly_leda_4",
    }),
  };

  return {
    id: `monthly_leda_${dateBucket}`,
    mode: LEDA_SESSION_MODES.MONTHLY_LEDA,
    label: "MONTHLY LEDA",
    shortTitle: "MONTHLY · 30 DAYS",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: dateBucket,
    rangeDays,
    timeUnknown: prof.timeUnknown,
    steps: [step1, step2, step3, step4],
  };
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
  displayName,
} = {}) {
  const prof = resolveBirthProfile(birthProfile, providedChart);
  const natalChart = ensureNatalChart(prof, providedChart);
  const dateBucket = normalizeIsoDateStr(nowDateStr);
  const birthUpper = formatDateUpper(prof.dateStr);
  const owner = makeOwnerTokens(displayName);
  const signature = computeAnonymousChartSignature(prof);

  const sunSign = natalChart.sunSign;
  const moonSign = natalChart.moonSign;
  const risingSign = natalChart.risingSign;
  const sunStyle = getSignStyle(sunSign.name);
  const moonStyle = getSignStyle(moonSign.name);
  const risingStyle = risingSign?.name ? getSignStyle(risingSign.name) : null;
  const domElem = getDominantElement(natalChart);

  const n1Script = [
    `${owner.greeting} — let’s read your personal birth sky blueprint.`,
    `Your Sun sits at ${formatWholeDeg(sunSign)} ${sunSign.name}, giving your core self ${/^[AEIOU]/i.test(sunStyle.phrase) ? "an" : "a"} ${sunStyle.phrase} signature.`,
    `Your Moon rests in ${moonSign.name}, guiding your inner rhythm to feel ${moonStyle.phrase}.`,
  ].join(" ");
  const n1Sec = estimateNarrationSec(n1Script);

  const n2Script = prof.timeUnknown
    ? [
        `Because your exact birth time is not filled in yet, Pathfindr anchors your chart cleanly to a Noon sky.`,
        `Your ${sunSign.name} Sun and ${moonSign.name} Moon are already locked in — and whenever you find your birth minute, enter it to rotate the Eastern horizon and reveal your Rising sign and twelve Houses.`,
      ].join(" ")
    : [
        `At your exact birth minute, ${formatWholeDeg(risingSign)} ${risingSign.name} stood on the Eastern horizon as your Rising sign — lending ${/^[AEIOU]/i.test(risingStyle.phrase) ? "an" : "a"} ${risingStyle.phrase} presence.`,
        `That locks all twelve Houses around your wheel, placing your ${sunSign.name} Sun in House ${sunSign.house} (${getHouseTheme(sunSign.house)}) and your ${moonSign.name} Moon in House ${moonSign.house} (${getHouseTheme(moonSign.house)}).`,
      ].join(" ");
  const n2Sec = estimateNarrationSec(n2Script);

  const n3Script = [
    `Zooming out across your full birth wheel, ${domElem.element} is your strongest element with ${domElem.count} placements — fueling ${domElem.trait}.`,
    `Whenever live planets move overhead tonight, they light up this exact personal blueprint.`,
  ].join(" ");
  const n3Sec = estimateNarrationSec(n3Script);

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
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        legendKey: "Sun",
        chalk: `${owner.possessiveTitle} Sun in ${sunSign.name} (${formatWholeDeg(sunSign)}) — ${sunStyle.phrase}`,
        formula: `SUN [CORE SELF] × ${sunSign.name.toUpperCase()} [${sunStyle.style}]`,
        camera: { zoom: 1.48, focus: `sign_slice:${sunSign.name}`, easeSec: 1.25 },
        collar: {
          mode: "degree_tracker",
          activeBody: "Sun",
          activeSign: sunSign.name,
          degEcl: Number(sunSign.eclLonDeg.toFixed(2)),
          badge: `NATAL SUN · ${formatWholeDeg(sunSign)} ${sunSign.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
      },
      {
        _weight: 1.0,
        legendKey: "Moon",
        chalk: `${owner.possessiveTitle} Moon in ${moonSign.name} (${formatWholeDeg(moonSign)}) — ${moonStyle.phrase}`,
        formula: `MOON [MOOD] × ${moonSign.name.toUpperCase()} [${moonStyle.style}]`,
        camera: { zoom: 1.48, focus: `sign_slice:${moonSign.name}`, easeSec: 1.25 },
        collar: {
          mode: "degree_tracker",
          activeBody: "Moon",
          activeSign: moonSign.name,
          degEcl: Number(moonSign.eclLonDeg.toFixed(2)),
          badge: `NATAL MOON · ${formatWholeDeg(moonSign)} ${moonSign.name.toUpperCase()}`,
        },
        portal: { kind: "off" },
      },
    ], n1Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_1",
    }),
  };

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
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        legendKey: "asc",
        chalk: prof.timeUnknown
          ? `Noon chart active for ${birthUpper} — add your exact birth minute to unlock Rising & 12 Houses`
          : `Eastern Horizon locked ${formatWholeDeg(risingSign)} ${risingSign.name} Rising (House 1)`,
        formula: prof.timeUnknown
          ? `NOON CHART · ${birthUpper}`
          : `EAST HORIZON · ${formatWholeDeg(risingSign)} ${risingSign.name.toUpperCase()} RISING`,
        camera: { zoom: prof.timeUnknown ? 1.12 : 1.35, focus: prof.timeUnknown ? "natal_core" : "horizon:east", easeSec: 1.25 },
        collar: prof.timeUnknown
          ? { mode: "dual_layer", phase: "birth", activeLayer: "birth", badge: `NOON CHART · ${birthUpper}` }
          : { mode: "houses_dial", activeHouse: 1, rotating: false, badge: `${risingSign.name.toUpperCase()} RISING · HOUSE 1` },
        portal: { kind: "off" },
      },
      {
        _weight: 1.0,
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
          : { mode: "houses_dial", activeHouse: sunSign.house, badge: `HOUSE ${sunSign.house} · ${getHouseTheme(sunSign.house).toUpperCase()}` },
        portal: { kind: "off" },
      },
    ], n2Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_2",
    }),
  };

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
    beats: buildTimedBeats([
      {
        _weight: 1.0,
        legendKey: domElem.signs[0],
        chalk: `${owner.possessiveTitle} strongest element: ${domElem.element} (${domElem.count} placements) — ${domElem.trait}`,
        formula: `${domElem.element.toUpperCase()} LEAD · ${domElem.signs.join(" · ").toUpperCase()}`,
        camera: { zoom: 1.35, focus: `sign:${domElem.signs[0]}`, easeSec: 1.25 },
        collar: {
          mode: "element_triad",
          element: domElem.element,
          signIndices: domElem.indices,
          activeSign: domElem.signs[0],
          badge: `${domElem.element.toUpperCase()} LEAD · ${domElem.count} PLACEMENTS`,
        },
        portal: { kind: "off" },
      },
      {
        _weight: 1.0,
        legendKey: domElem.signs[1],
        chalk: `Personal blueprint ready — tonight’s live sky connects straight to your chart`,
        formula: `${owner.chartLabel} · READY`,
        camera: { zoom: 1.0, focus: "center", easeSec: 1.25 },
        collar: {
          mode: "element_triad",
          element: domElem.element,
          signIndices: domElem.indices,
          activeSign: domElem.signs[1],
          badge: `${owner.possessiveTitle} BLUEPRINT · COMPLETE`,
        },
        portal: { kind: "off" },
      },
    ], n3Sec),
    audioSource: makeAudioSource({
      signature,
      dateBucket,
      mode: LEDA_SESSION_MODES.NATAL_INTRO,
      clipId: "natal_intro_3",
    }),
  };

  return {
    id: `natal_intro_${signature}`,
    mode: LEDA_SESSION_MODES.NATAL_INTRO,
    label: "NATAL LEDA",
    shortTitle: "YOUR BLUEPRINT",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: dateBucket,
    timeUnknown: prof.timeUnknown,
    steps: [step1, step2, step3],
  };
}

// ---------------------------------------------------------------------------
// 6. Declarative Engine Schema Validator
// ---------------------------------------------------------------------------

export function isValidCameraFocus(focus) {
  if (typeof focus !== "string" || !focus.trim()) return false;
  if (VALID_STATIC_FOCUS_TOKENS.has(focus)) return true;
  if (focus.startsWith("planet:")) return VALID_PLANET_NAMES.has(focus.slice(7));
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
  getDisplayName = () => "",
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
    const birthProfile = opts.birthProfile || getBirthProfile() || null;
    const natalChart = ensureNatalChart(birthProfile, opts.natalChart || getNatalChart() || null);
    const prof = resolveBirthProfile(birthProfile, natalChart);
    const nowDateStr = normalizeIsoDateStr(opts.nowDateStr);
    const displayName = opts.displayName !== undefined ? opts.displayName : getDisplayName();
    const chartSignature = computeAnonymousChartSignature(prof);
    const chartSummary = prof.timeUnknown
      ? `${natalChart.sunSign.name} Sun · ${natalChart.moonSign.name} Moon (Noon Chart)`
      : `${natalChart.sunSign.name} Sun · ${natalChart.moonSign.name} Moon · ${natalChart.risingSign.name} Rising`;

    return {
      birthProfile: prof,
      natalChart,
      nowDateStr,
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
      displayName: ctx.displayName,
    });
    const dailySec = Math.round(dailyPreview.steps.reduce((s, st) => s + st.estSec, 0));

    const monthlyPreview = buildMonthlyLedaLesson({
      birthProfile: ctx.birthProfile,
      natalChart: ctx.natalChart,
      outlook: opts.outlook || getMonthlyOutlook() || null,
      nowDateStr: ctx.nowDateStr,
      displayName: ctx.displayName,
    });
    const monthlySec = Math.round(monthlyPreview.steps.reduce((s, st) => s + st.estSec, 0));

    const natalPreview = buildNatalIntroLesson({
      birthProfile: ctx.birthProfile,
      natalChart: ctx.natalChart,
      nowDateStr: ctx.nowDateStr,
      displayName: ctx.displayName,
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
        badge: "DAILY ORACLE",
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
        badge: "DAILY ORACLE",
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
        badge: "FULL FOLIO",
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
      const courseLesson = buildShowcaseCourseBasicsLesson(normalizeIsoDateStr(opts.nowDateStr));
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
        displayName: ctx.displayName,
      });
    } else if (mode === LEDA_SESSION_MODES.MONTHLY_LEDA) {
      lesson = buildMonthlyLedaLesson({
        birthProfile: ctx.birthProfile,
        natalChart: ctx.natalChart,
        outlook: opts.outlook || getMonthlyOutlook() || null,
        nowDateStr: ctx.nowDateStr,
        displayName: ctx.displayName,
      });
    } else if (mode === LEDA_SESSION_MODES.NATAL_INTRO) {
      lesson = buildNatalIntroLesson({
        birthProfile: ctx.birthProfile,
        natalChart: ctx.natalChart,
        nowDateStr: ctx.nowDateStr,
        displayName: ctx.displayName,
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
  async function requestNarrationAudio(step, { signal, fetchImpl: overrideFetch } = {}) {
    const audioCfg = step?.audioSource || null;
    const cacheKey = audioCfg?.cacheKey || "";
    const endpoint = audioCfg?.endpoint || LEDA_AUDIO_DEFAULTS.endpoint;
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

    // Zero-PII request body: ONLY narration text + voiceId + anonymous cacheKey!
    const payload = {
      voiceId: audioCfg?.voiceId || LEDA_AUDIO_DEFAULTS.voiceId,
      cacheKey,
      clipId: step.clipId,
      script: step.narrationScript,
      wpm: LEDA_AUDIO_DEFAULTS.wpm,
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
      return {
        ok: true,
        mode: "voiced_instrument",
        audioUrl: data.audioUrl,
        durationSec: (parsedDurationSec !== null && parsedDurationSec > 0)
          ? parsedDurationSec
          : step.estSec,
        wordTimings: Array.isArray(data.wordTimings) ? data.wordTimings : null,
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
