/**
 * Map of the Heavens — V4 StoryEngine Template: `first_sky_interactive`
 * =====================================================================
 * "Leda's Interactive First Sky" — 5-Chapter / 10-Beat Live Interactive Curriculum
 * designed for immediate astronomical grounding, early "aha" moments, real-time
 * `readings-engine.js` proof ("Why This?"), and hands-on instrument mastery.
 *
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Strictly obeys `heavens/AGENTS.md` and `heavens/ASTRONOMY_ASTROLOGY_CONTRACT.md`:
 *   - Law 1: Every position, visible planet, sect, profection, transit, and lunation
 *            comes from analytical ephemeris (`ephemeris.js`, `astrology.js`,
 *            `truth-engine.js`, `readings-engine.js`).
 *   - Law 2: All nullable numeric fields routed through `toFiniteNumberOrNull` / `mod360`.
 *   - Law 3: Strict astronomy vs. astrology domain separation (precession honesty,
 *            pure positional astronomy for visible sky & meteor showers, tropical
 *            aspects restricted strictly to planetary/natal targets).
 *   - Law 4: Single deterministic engine & fail-closed Truth VETO on every beat.
 */

import { SHOWCASE_PERSONAS, computeBirthChart, eclipticLonToZodiac } from "../ephemeris/astrology.js";
import { computeBodyEclipticLonDeg, computeDeltaTSec, computeTimeState, dateToJdUtc } from "../ephemeris/ephemeris.js";
import { getIanaOffsetMinAtUtc, resolveTimezoneForDate } from "../ui/world-location-picker.js";
import {
  COMPASS_ASPECTS,
  computeEclipticDeltaDeg,
  mod360 as strictMod360,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import { computeVerifiedTruthSnapshot } from "../ephemeris/truth-engine.js";
import {
  computeGlobalSkyWeatherForHorizon,
  computePersonalReadingForHorizon,
  explainReadingItem,
  scanLunationEvents,
} from "../ephemeris/readings-engine.js";
import {
  buildSceneDirectiveBeat,
  selectBelowHorizonPlanet,
  verifyLessonDirectives,
} from "../ui/scene-directive.js";
import {
  LEDA_AUDIO_DEFAULTS,
  computeAnonymousChartSignature,
} from "../ui/leda-personalization.js";
import {
  FULL_DISC_LOCKED_MODES,
  MAX_GUIDED_APERTURE_ZOOM,
  PLANET_NAMES,
  buildBeatMentionLedger,
  detectChartCusps,
  formatDegArcmin,
  signToIauConstellation,
} from "./celestial-rules.js";

export const FIRST_SKY_TEMPLATE_ID = "first_sky_interactive";
export const FIRST_SKY_SCHEMA_VERSION = "4.0.0";
export const FIRST_SKY_ENGINE_VERSION = "2.1.0";

// Dynamic `first_sky_interactive` astronomy scripts must NEVER play mismatched
// UI button-tour onboarding MP3s (`./assets/audio/onboarding/step_*.mp3`).
// Keep sampleAudioUrl null unless script-matched audio is generated for this template.
export const FIRST_SKY_ROWAN_SAMPLE_AUDIO = Object.freeze({
  fs_ch1: null,
  fs_ch2: null,
  fs_ch3: null,
  fs_ch4: null,
  fs_ch5: null,
});

const MONTH_UPPER = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

const MONTH_TITLE = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const TIME_DEPENDENT_ANGLES = Object.freeze(new Set([
  "Ascendant", "Rising", "Descendant", "Midheaven", "MC", "IC",
]));

const DEFAULT_NEUTRAL_PROFILE = Object.freeze({
  firstName: "Maya",
  dateStr: "1994-10-14",
  timeStr: "07:35:00",
  tzOffsetStr: "-04:00",
  latDeg: 40.7128,
  lonDeg: -74.006,
  label: "New York, NY",
  timeUnknown: false,
});

function formatIsoUpper(isoStr) {
  const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "DEC 19, 2026";
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const idx = Math.max(0, Math.min(11, mo - 1));
  return `${MONTH_UPPER[idx]} ${d}, ${m[1]}`;
}

function formatIsoShort(isoStr) {
  const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "Dec 19";
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  const idx = Math.max(0, Math.min(11, mo - 1));
  return `${MONTH_TITLE[idx]} ${d}`;
}

function resolvePickedDate(nowDateStr, { obsIanaTz = null, obsLonDeg = 0, fallbackTzOffsetStr = "+00:00", nowTimeStr = null, skyState = null } = {}) {
  const fallbackDate = "2026-12-19";
  const buildLocalTimeForDate = (d, timeOverride = null) => {
    const cleanTime = typeof timeOverride === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(timeOverride.trim())
      ? (timeOverride.trim().length === 5 ? `${timeOverride.trim()}:00` : timeOverride.trim())
      : "21:00:00";
    const tzResolved = resolveTimezoneForDate(obsIanaTz, d, obsLonDeg, cleanTime);
    const tzOff = tzResolved?.tzOffsetStr || fallbackTzOffsetStr || "+00:00";
    const jdTarget = dateToJdUtc(d, cleanTime, tzOff);
    const msTarget = Math.round((jdTarget - 2440587.5) * 86400000.0);
    const isoUtc = Number.isFinite(msTarget)
      ? new Date(msTarget).toISOString().replace(/\.\d{3}Z$/, "Z")
      : `${d}T${cleanTime}Z`;
    const jdNoon = dateToJdUtc(d, "12:00:00", tzOff);
    return {
      dateOnly: d,
      isoUtc,
      dayNoonJdUtc: Number.isFinite(jdNoon) ? jdNoon : jdTarget,
      tzOffsetStr: tzOff,
      tzLabel: tzResolved?.tzLabel || "UTC",
      year: parseInt(d.slice(0, 4), 10),
      dateUpper: formatIsoUpper(d),
      dateShort: formatIsoShort(d),
    };
  };
  const skyJdUtc = toFiniteNumberOrNull(skyState?.timeState?.jdUtc);
  let effectiveInput = nowDateStr;
  if ((!effectiveInput || (typeof effectiveInput === "string" && !effectiveInput.trim())) && skyJdUtc !== null) {
    effectiveInput = skyState?.timeState?.datetimeUtc
      || new Date(Math.round((skyJdUtc - 2440587.5) * 86400000.0)).toISOString().replace(/\.\d{3}Z$/, "Z");
  }
  if (typeof effectiveInput === "string" && effectiveInput.trim()) {
    const trimmed = effectiveInput.trim();
    const dateOnlyMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (dateOnlyMatch) {
      return buildLocalTimeForDate(dateOnlyMatch[1], nowTimeStr);
    }
    const ms = toFiniteNumberOrNull(Date.parse(trimmed));
    if (ms !== null) {
      const utcDate = new Date(ms);
      const isoUtc = utcDate.toISOString().replace(/\.\d{3}Z$/, "Z");
      const ianaOffMin = obsIanaTz ? getIanaOffsetMinAtUtc(obsIanaTz, utcDate) : null;
      let offMin = ianaOffMin;
      if (offMin === null) {
        const fbMatch = String(fallbackTzOffsetStr || "").trim().match(/^([+-])(\d{2}):(\d{2})$/);
        if (fbMatch) {
          offMin = (fbMatch[1] === "-" ? -1 : 1) * (parseInt(fbMatch[2], 10) * 60 + parseInt(fbMatch[3], 10));
        } else {
          const lonVal = toFiniteNumberOrNull(obsLonDeg);
          offMin = lonVal !== null ? Math.max(-720, Math.min(840, Math.round(lonVal / 15) * 60)) : 0;
        }
      }
      const localDate = new Date(ms + offMin * 60000);
      const dateOnly = localDate.toISOString().slice(0, 10);
      const timeOnly = localDate.toISOString().slice(11, 19);
      const sign = offMin >= 0 ? "+" : "-";
      const absMin = Math.abs(Math.round(offMin));
      const computedTzOff = `${sign}${String(Math.floor(absMin / 60)).padStart(2, "0")}:${String(absMin % 60).padStart(2, "0")}`;
      const tzResolved = resolveTimezoneForDate(obsIanaTz, dateOnly, obsLonDeg, timeOnly);
      return {
        dateOnly,
        isoUtc,
        dayNoonJdUtc: ms / 86400000.0 + 2440587.5,
        tzOffsetStr: ianaOffMin !== null ? computedTzOff : (tzResolved?.tzOffsetStr || computedTzOff),
        tzLabel: tzResolved?.tzLabel || (offMin === 0 ? "UTC" : `UTC${computedTzOff}`),
        year: parseInt(dateOnly.slice(0, 4), 10),
        dateUpper: formatIsoUpper(dateOnly),
        dateShort: formatIsoShort(dateOnly),
      };
    }
  }
  return buildLocalTimeForDate(fallbackDate, nowTimeStr);
}

function normalizeNatalBodyName(rawName) {
  if (!rawName) return "Sun";
  const clean = String(rawName).trim();
  if (clean === "Ascendant") return "Rising";
  if (clean === "Midheaven") return "MC";
  return clean;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPronounVoice(displayName, readingFor) {
  const cleanFirst = String(displayName || "").trim().split(/\s+/)[0] || "";
  const isSelf = readingFor === "self" || !cleanFirst;
  const poss = isSelf
    ? "your"
    : (/s$/i.test(cleanFirst) ? `${cleanFirst}\u2019` : `${cleanFirst}\u2019s`);
  const possCap = isSelf ? "Your" : poss;
  const possUp = poss.toUpperCase();
  const subject = isSelf ? "you" : cleanFirst;
  const subjectCap = isSelf ? "You" : cleanFirst;

  const enforceCopyPronouns = (text) => {
    if (typeof text !== "string" || !text) return text;
    if (!isSelf) {
      return text
        .replace(/\bYOUR\b/g, possUp)
        .replace(/\bYOURS\b/g, possUp)
        .replace(/\byours\b/gi, poss)
        .replace(/\bYour\b/g, possCap)
        .replace(/\byour\b/g, poss);
    }
    if (cleanFirst) {
      const esc = escapeRegExp(cleanFirst);
      return text
        .replace(new RegExp(`\\b${esc}[\u2019']s\\b`, "gi"), "your")
        .replace(new RegExp(`\\b${esc}[\u2019']\\b`, "gi"), "your");
    }
    return text;
  };

  return {
    isSelf,
    cleanFirst,
    poss,
    possCap,
    possUp,
    subject,
    subjectCap,
    enforceCopyPronouns,
  };
}

/**
 * Prevent a live transiting planet name from immediately following a possessive
 * (`your`, `birth`, `natal`, `${firstName}'s`) when liveBody !== natalBody,
 * guaranteeing Law 8 (zero false live-body lighting on the Natal Magic Square).
 */
function neutralizeLiveBodyPossessive(text, liveBody, natalBody, ownerFirst) {
  if (typeof text !== "string" || !text || !liveBody || liveBody === natalBody) {
    return text;
  }
  const lb = escapeRegExp(liveBody);
  const ownerPat = ownerFirst ? `|${escapeRegExp(ownerFirst)}[\u2019']s?` : "";
  const rx = new RegExp(`\\b(?:your|birth|natal${ownerPat})\\s+${lb}\\b`, "gi");
  return text.replace(rx, `transiting ${liveBody}`);
}

function selectVisibleSkySpotlight(globalNow, truthSnapshot) {
  const visList = Array.isArray(globalNow?.sections?.visiblePlanets)
    ? globalNow.sections.visiblePlanets
    : [];
  const sunAltDeg = toFiniteNumberOrNull(
    globalNow?.liveMoment?.sun?.altDeg ?? truthSnapshot?.liveByName?.Sun?.horizontal?.altDeg
  );
  const skyDarkEnough = sunAltDeg === null || sunAltDeg < -3.0;
  const isNotDaytimeGlare = (p) =>
    !p.daytimeGlare && !/daytime\s+glare/i.test(String(p.observingStatus || ""));
  const nakedPlanets = skyDarkEnough
    ? visList.filter(
        (p) =>
          p &&
          p.aboveHorizon &&
          p.nakedEye &&
          p.name !== "Moon" &&
          PLANET_NAMES.includes(p.name) &&
          isNotDaytimeGlare(p)
      )
    : [];
  const moonVis = visList.find((p) => p && p.name === "Moon" && p.aboveHorizon) || null;
  const moonNow = globalNow?.liveMoment?.moon || null;

  if (nakedPlanets.length > 0) {
    const p = nakedPlanets[0];
    const altDeg = toFiniteNumberOrNull(p.altDeg);
    const mag = toFiniteNumberOrNull(p.mag);
    const liveRec = truthSnapshot?.liveByName?.[p.name] || null;
    const eclLonDeg = strictMod360(liveRec?.tropical?.eclLonDeg);
    return {
      kind: "visible_planet",
      bodyName: p.name,
      altDeg,
      compassDir: p.compassDir || null,
      mag,
      observingStatus: p.observingStatus || "Above horizon",
      eclLonDeg,
      sunAltDeg,
      aboveNakedCount: nakedPlanets.length,
      visibleNames: nakedPlanets.map((x) => x.name),
      moonPhaseName: moonNow?.phaseName || null,
      moonIllumPct: toFiniteNumberOrNull(moonNow?.illumPct),
      moonAboveHorizon: Boolean(moonVis),
    };
  }

  const moonAlt = toFiniteNumberOrNull(
    moonVis?.altDeg ?? moonNow?.altDeg ?? truthSnapshot?.liveByName?.Moon?.horizontal?.altDeg
  );
  const moonAboveHorizon = moonAlt !== null ? moonAlt >= 0 : Boolean(moonVis);
  const moonLon = strictMod360(moonNow?.eclLonDeg ?? truthSnapshot?.liveByName?.Moon?.tropical?.eclLonDeg);
  return {
    kind: "lunar_phase",
    bodyName: "Moon",
    altDeg: moonAlt,
    compassDir: moonVis?.compassDir || moonNow?.compassDir || null,
    mag: null,
    observingStatus: moonAboveHorizon
      ? (moonVis?.observingStatus || "Above horizon")
      : "Below horizon right now",
    eclLonDeg: moonLon,
    sunAltDeg,
    aboveNakedCount: nakedPlanets.length,
    visibleNames: nakedPlanets.map((x) => x.name),
    moonPhaseName: moonNow?.phaseName || "Moon",
    moonIllumPct: toFiniteNumberOrNull(moonNow?.illumPct),
    moonAboveHorizon,
  };
}

function isValidTransitCandidate(item, isNoon) {
  if (!item || typeof item !== "object") return false;
  if (!(item.kind === "transit_peak" || item.kind === "transit_active" || item.isTransit)) {
    return false;
  }
  const fromBody = item.transitBodyName || item.transitPlanet;
  const rawNatalBody = item.natalBodyName || item.natalBody;
  if (!fromBody || !PLANET_NAMES.includes(fromBody) || !rawNatalBody) return false;
  if (isNoon && TIME_DEPENDENT_ANGLES.has(rawNatalBody)) return false;

  const fromLon = strictMod360(
    item.isExactPeakInWindow ? (item.peakTransitLonDeg ?? item.transitLonDeg) : item.transitLonDeg
  );
  const toLon = strictMod360(item.natalLonDeg);
  const angleDeg = toFiniteNumberOrNull(item.angleDeg);
  if (fromLon === null || toLon === null || angleDeg === null || !item.aspectName) return false;

  const targetAsp = COMPASS_ASPECTS.find(
    (a) => a.name.toLowerCase() === String(item.aspectName).trim().toLowerCase()
  );
  if (!targetAsp) return false;

  const delta = computeEclipticDeltaDeg(fromLon, toLon);
  if (delta === null || Math.abs(delta - targetAsp.angle) > targetAsp.maxOrb + 0.02) {
    return false;
  }
  return true;
}

function selectLeadPersonalTransit(r24, r7, r30, isNoon) {
  const pools = [
    r24?.items,
    r24?.sections?.transitPeaks,
    r7?.items,
    r7?.sections?.transitPeaks,
    r30?.items,
    r30?.sections?.transitPeaks,
  ];
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    const hit = pool.find((item) => isValidTransitCandidate(item, isNoon));
    if (hit) return hit;
  }
  return null;
}

function buildHorizonSnapshot(reading, enforceCopyPronouns) {
  if (!reading || typeof reading !== "object") return null;
  const lead = Array.isArray(reading.items) && reading.items.length > 0 ? reading.items[0] : null;
  const exactPeaks = Array.isArray(reading.sections?.transitPeaks)
    ? reading.sections.transitPeaks.filter((t) => t?.isExactPeakInWindow).length
    : 0;
  return {
    horizon: reading.horizon,
    label: reading.horizonMeta?.label || reading.horizon,
    headline: enforceCopyPronouns(reading.headline || ""),
    overview: enforceCopyPronouns(reading.overview || ""),
    exactPeakCount: exactPeaks,
    lunationCount: Array.isArray(reading.sections?.lunations) ? reading.sections.lunations.length : 0,
    ingressCount: Array.isArray(reading.sections?.ingresses) ? reading.sections.ingresses.length : 0,
    leadItem: lead
      ? {
          id: lead.id,
          kind: lead.kind,
          title: lead.title || lead.headline || "",
          subtitle: lead.subtitle || "",
          summary: enforceCopyPronouns(lead.summary || ""),
        }
      : null,
  };
}

function applyCameraAndMentionLaws(course, { natalChart, isNoon }) {
  for (const lesson of course.lessons || []) {
    for (const step of lesson.steps || []) {
      for (const beat of step.beats || []) {
        const vMode = beat.sceneDirective?.layerMode || beat.stage?.mode || "intro";
        const isFullDisc = FULL_DISC_LOCKED_MODES.has(vMode)
          || (vMode === "houses" && (beat.collar?.rotating || beat.stage?.earthSpinTimelapse24h));
        const rawCamZoom = toFiniteNumberOrNull(beat.camera?.zoom ?? beat.sceneDirective?.camera?.zoom);
        const safeZoom = isFullDisc || rawCamZoom === null
          ? 1.0
          : Math.max(1.0, Math.min(MAX_GUIDED_APERTURE_ZOOM, Number(rawCamZoom.toFixed(3))));
        const safeFocus = safeZoom > 1.01
          ? (beat.camera?.focus || beat.sceneDirective?.camera?.focus || "center")
          : "center";
        const safeEase = Math.max(0.85, Math.min(1.6, toFiniteNumberOrNull(beat.camera?.easeSec) ?? 1.2));

        beat.camera = {
          ...(beat.camera || {}),
          zoom: safeZoom,
          focus: safeFocus,
          easeSec: safeEase,
          easeCurve: "quint",
          rimLocked: true,
        };
        if (beat.sceneDirective?.camera) {
          beat.sceneDirective.camera = {
            ...beat.sceneDirective.camera,
            zoom: safeZoom,
            focus: safeFocus,
            easeSec: safeEase,
            easeCurve: "quint",
            rimLocked: true,
            framing: safeZoom > 1.05 ? "aperture_spotlight" : "wide",
          };
        }
        beat.mentions = buildBeatMentionLedger(beat, step, natalChart, { timeUnknown: isNoon });
        beat.engineVersion = FIRST_SKY_ENGINE_VERSION;
      }
    }
  }
  return course;
}

/**
 * Compile the 5-chapter / 10-beat `"first_sky_interactive"` ("Leda's Interactive First Sky")
 * episode for ANY picked observation date, ANY birth profile, and BOTH pronoun modes.
 */
export function buildFirstSkyInteractiveEpisode(ctx = {}, { enforceLawsFn = null } = {}) {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    nowDateStr = null,
    nowTimeStr = null,
    skyState = null,
    observerLocation = null,
    catalogs = null,
    signedOut = false,
    usePrebakedSample = false,
  } = ctx;

  const prof = birthProfile && typeof birthProfile === "object"
    ? birthProfile
    : (providedChart?.profile || DEFAULT_NEUTRAL_PROFILE);

  const effectiveName = String(displayName || prof.firstName || "Maya").trim();
  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(prof, catalogs);

  const isNoon = Boolean(prof.timeUnknown || natalChart.timeUnknown || !natalChart.risingSign);
  const signature = computeAnonymousChartSignature(prof);
  const rowanSignature = computeAnonymousChartSignature(SHOWCASE_PERSONAS.rowan);
  const isRowanShowcase = signature === rowanSignature;

  // Prefer optional live observerLocation / live skyState, falling back to birthProfile coordinates only if omitted.
  // Always resolve observation-date DST via resolveTimezoneForDate (never birth-season tzOffsetStr).
  const obsLatDeg = toFiniteNumberOrNull(observerLocation?.latDeg)
    ?? toFiniteNumberOrNull(skyState?.latDeg)
    ?? toFiniteNumberOrNull(prof.latDeg)
    ?? DEFAULT_NEUTRAL_PROFILE.latDeg;
  const obsLonDeg = toFiniteNumberOrNull(observerLocation?.lonDeg)
    ?? toFiniteNumberOrNull(skyState?.lonDeg)
    ?? toFiniteNumberOrNull(prof.lonDeg)
    ?? DEFAULT_NEUTRAL_PROFILE.lonDeg;
  const obsIanaTz = observerLocation?.ianaTz || skyState?.ianaTz || prof.ianaTz || null;
  const fallbackTzOff = typeof observerLocation?.tzOffsetStr === "string" && observerLocation.tzOffsetStr.trim()
    ? observerLocation.tzOffsetStr.trim()
    : (typeof skyState?.tzOffsetStr === "string" && skyState.tzOffsetStr.trim()
        ? skyState.tzOffsetStr.trim()
        : (typeof prof.tzOffsetStr === "string" && prof.tzOffsetStr.trim() ? prof.tzOffsetStr.trim() : "+00:00"));

  const picked = resolvePickedDate(nowDateStr, {
    obsIanaTz,
    obsLonDeg,
    fallbackTzOffsetStr: fallbackTzOff,
    nowTimeStr,
    skyState,
  });
  const obsTzOffsetStr = picked.tzOffsetStr || fallbackTzOff;
  const dateBucket = picked.dateOnly;
  const monthBucket = dateBucket.slice(0, 7);

  const makeFirstSkyAudioSource = (clipId, { evergreen = false } = {}) => {
    const bucket = evergreen ? monthBucket : dateBucket;
    const sampleUrl = isRowanShowcase ? (FIRST_SKY_ROWAN_SAMPLE_AUDIO[clipId] || null) : null;
    const attachPrebakedNow = Boolean(sampleUrl && (signedOut || usePrebakedSample));
    return {
      kind: "on_demand_tts",
      endpoint: LEDA_AUDIO_DEFAULTS.endpoint,
      voiceId: LEDA_AUDIO_DEFAULTS.voiceId,
      cacheKey: `${signature}:${bucket}:${FIRST_SKY_TEMPLATE_ID}:${clipId}`,
      fallbackMode: LEDA_AUDIO_DEFAULTS.fallbackMode,
      sampleAudioUrl: sampleUrl,
      ...(sampleUrl
        ? {
            sampleAudioKind: "prebaked_sample",
            ...(attachPrebakedNow ? { audioUrl: sampleUrl } : {}),
          }
        : {}),
    };
  };
  const birthTimeForIso = isNoon ? "12:00:00" : (prof.timeStr || "12:00:00");
  const birthLonForIso = toFiniteNumberOrNull(prof.lonDeg) ?? DEFAULT_NEUTRAL_PROFILE.lonDeg;
  const birthTsObj = computeTimeState(prof.dateStr, birthTimeForIso, prof.tzOffsetStr || "+00:00", birthLonForIso);
  const birthUtcMs = Math.round((birthTsObj.jdUtc - 2440587.5) * 86400000.0);
  const birthIsoUtc = Number.isFinite(birthUtcMs)
    ? `${new Date(birthUtcMs).toISOString().slice(0, 19)}Z`
    : `${prof.dateStr}T12:00:00Z`;
  const voice = buildPronounVoice(effectiveName, readingFor);

  // 1. Code-First Astronomical Truth & Multi-Horizon Readings
  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: picked.isoUtc,
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const globalNow = computeGlobalSkyWeatherForHorizon({
    observationDate: picked.isoUtc,
    horizon: "now",
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
  });

  const global7 = computeGlobalSkyWeatherForHorizon({
    observationDate: picked.isoUtc,
    horizon: "7d",
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
  });

  const r24 = computePersonalReadingForHorizon({
    birthProfile: prof,
    natalChart,
    observationDate: picked.isoUtc,
    horizon: "24h",
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
  });

  const r7 = computePersonalReadingForHorizon({
    birthProfile: prof,
    natalChart,
    observationDate: picked.isoUtc,
    horizon: "7d",
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
  });

  const r30 = computePersonalReadingForHorizon({
    birthProfile: prof,
    natalChart,
    observationDate: picked.isoUtc,
    horizon: "30d",
    latDeg: obsLatDeg,
    lonDeg: obsLonDeg,
    tzOffsetStr: obsTzOffsetStr,
    catalogs,
  });

  const cusps = detectChartCusps(natalChart, { thresholdDeg: 1.5, timeUnknown: isNoon });

  // Shared natal facts
  const sun = natalChart.sunSign;
  const moon = natalChart.moonSign;
  const rising = !isNoon ? natalChart.risingSign : null;
  const sunHouse = !isNoon
    ? toFiniteNumberOrNull(sun?.house ?? natalChart.placements?.find((p) => p.name === "Sun")?.house)
    : null;
  const sunIauName = truthSnapshot?.natalByName?.Sun?.astronomical?.iauName || null;
  const sunIauMatchesSign = sunIauName
    ? sunIauName.toLowerCase() === String(signToIauConstellation(sun.name) || "").toLowerCase()
    : false;

  // Helper to assemble a verified beat with fail-closed SceneDirective VETO
  const mkBeat = (clipId, bIdx, cfg) => {
    const beatId = `${clipId}_b${bIdx}`;
    const chalk = voice.enforceCopyPronouns(cfg.chalk);
    const formula = voice.enforceCopyPronouns(cfg.formula);
    const spokenText = voice.enforceCopyPronouns(cfg.spokenText);

    const beat = {
      beatId,
      atFrac: cfg.atFrac,
      estSec: cfg.estSec,
      anchorPhrase: cfg.anchorPhrase,
      chalk,
      formula,
      spokenText,
      camera: {
        zoom: cfg.zoom ?? 1.0,
        focus: cfg.focus || "center",
        easeSec: cfg.easeSec ?? 1.2,
        easeCurve: "quint",
        rimLocked: true,
      },
      collar: cfg.collar,
      portal: cfg.portal || { kind: "off" },
      clockSpec: cfg.clockSpec,
      stage: cfg.stage,
      esotericDiagram: cfg.esotericDiagram,
      interactiveAction: cfg.interactiveAction || null,
    };

    if (cfg.realDate) {
      beat.realDate = cfg.realDate;
    }
    if (cfg.aspectName) {
      beat.aspectName = cfg.aspectName;
    }
    if (toFiniteNumberOrNull(cfg.aspectAngle) !== null) {
      beat.aspectAngle = toFiniteNumberOrNull(cfg.aspectAngle);
    }

    beat.sceneDirective = buildSceneDirectiveBeat(
      {
        beatId,
        checkpoint: cfg.checkpoint || "step",
        layerMode: cfg.layerMode || "live",
        camera: beat.camera,
        observationIso: cfg.observationIso || picked.isoUtc,
        rotateToLons: cfg.rotateToLons || [],
        clutterDim: cfg.clutterDim || { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 },
        spotlight: cfg.spotlight || { showEclipticTrack: true },
        tropicalWedges: cfg.tropicalWedges || [],
        iauConstellations: cfg.iauConstellations || [],
        iauBodyRefs: cfg.iauBodyRefs || [],
        aspectBeam: cfg.aspectBeam || null,
        isFutureRealDate: Boolean(cfg.isFutureRealDate),
        demoRimBeacon: cfg.demoRimBeacon || false,
        chalk,
        formula,
        spokenText,
        truthClaims: cfg.truthClaims || [],
        displayName: effectiveName,
      },
      truthSnapshot,
      { catalogs, displayName: effectiveName }
    );

    beat.mentions = buildBeatMentionLedger(beat, { title: cfg.stepTitle || clipId }, natalChart, {
      timeUnknown: isNoon,
    });
    beat.engineVersion = FIRST_SKY_ENGINE_VERSION;
    return beat;
  };

  // ===========================================================================
  // CHAPTER 1 — `1 · YOUR SKY` (`fs_ch1`, 2 beats, ~34s)
  // ===========================================================================
  const skySpot = selectVisibleSkySpotlight(globalNow, truthSnapshot);
  const spotDir = skySpot.compassDir || "local";
  const spotAltText = skySpot.altDeg !== null
    ? (skySpot.altDeg >= 0
        ? `${Math.round(skySpot.altDeg)}\u00b0 high in the ${spotDir}`
        : `below the ${spotDir} horizon right now`)
    : "tracked in the live sky";

  const ch1b0Spoken = skySpot.kind === "visible_planet"
    ? `Welcome to the real sky on ${picked.dateShort}. Right now, live ${skySpot.bodyName} sits ${spotAltText}, calculated directly from analytical planetary ephemerides for this exact moment.`
    : (skySpot.moonAboveHorizon
        ? `Welcome to the real sky on ${picked.dateShort}. Right now the ${skySpot.moonPhaseName || "Moon"}${skySpot.moonIllumPct !== null ? ` (${Math.round(skySpot.moonIllumPct)}% illuminated)` : ""} sits ${spotAltText}, calculated directly from analytical ephemerides.`
        : `Welcome to the real sky on ${picked.dateShort}. Right now the ${skySpot.moonPhaseName || "Moon"}${skySpot.moonIllumPct !== null ? ` (${Math.round(skySpot.moonIllumPct)}% illuminated)` : ""} is below the ${spotDir} horizon right now, tracked directly from analytical ephemerides.`);

  const sect = !isNoon && (r24.sect?.sect === "day" || r24.sect?.sect === "night") ? r24.sect : null;
  const profection = !isNoon && r24.profection?.available && r24.profection?.yearLord ? r24.profection : null;

  const ch1BirthBodies = ["Sun", "Moon"];
  if (!isNoon && rising) ch1BirthBodies.push("Rising");
  if (profection && PLANET_NAMES.includes(profection.yearLord) && !ch1BirthBodies.includes(profection.yearLord)) {
    ch1BirthBodies.push(profection.yearLord);
  }

  let ch1b1Spoken;
  if (!isNoon && rising) {
    const sectPhrase = sect
      ? (sect.sect === "day"
          ? `a Day Chart led by the Sun`
          : `a Night Chart led by the Moon`)
      : `a timed natal chart`;
    const profPhrase = profection
      ? `, with ${profection.yearLord} serving as classical Year Lord for this ${profection.profectedSign} annual profection`
      : "";
    ch1b1Spoken = `Now toggle to ${voice.poss} birth sky snapshot in gold diamonds: ${sun.name} Sun, ${moon.name} Moon, and ${rising.name} Rising — ${sectPhrase}${profPhrase}.`;
  } else {
    ch1b1Spoken = `Now toggle to ${voice.poss} birth sky snapshot in gold diamonds: ${sun.name} Sun and ${moon.name} Moon. Because birth time is unknown, this Noon Chart keeps Rising, local Houses, Day or Night Sect, and Year Lord honestly veiled instead of guessing.`;
  }

  const ch1Interactive = {
    prompt: voice.enforceCopyPronouns(`Try toggling between ${picked.dateShort}’s live sky and ${voice.poss} birth snapshot:`),
    buttons: [
      { id: "toggle_birth_live", label: "\u2726 Tonight \u2194 Birth Sky", action: "toggle_birth_live" },
      { id: "pick_date", label: "\u25F7 Pick Another Date", action: "open_date_picker" },
    ],
  };

  const ch1Narration = [voice.enforceCopyPronouns(ch1b0Spoken), voice.enforceCopyPronouns(ch1b1Spoken)].join(" ");

  const ch1Step = {
    clipId: "fs_ch1",
    title: voice.enforceCopyPronouns(`LIVE SKY ON ${picked.dateUpper} \u00b7 ${voice.possUp} BIRTH SNAPSHOT`),
    estSec: 34,
    caption: ch1Narration,
    narrationScript: ch1Narration,
    audioSource: makeFirstSkyAudioSource("fs_ch1"),
    beats: [
      mkBeat("fs_ch1", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "Welcome to the real sky",
        stepTitle: "Live Real Sky",
        chalk: skySpot.kind === "visible_planet"
          ? (skySpot.altDeg !== null && skySpot.altDeg >= 35
              ? `${picked.dateShort} Live Sky: ${skySpot.bodyName} overhead (${spotAltText})`
              : `${picked.dateShort} Live Sky: ${skySpot.bodyName} (${spotAltText})`)
          : (skySpot.moonAboveHorizon
              ? `${picked.dateShort} Live Sky: ${skySpot.moonPhaseName || "Moon"} (${spotAltText})`
              : `${picked.dateShort} Live Sky: ${skySpot.moonPhaseName || "Moon"} (below the ${spotDir} horizon)`),
        formula: skySpot.kind === "visible_planet"
          ? `LIVE SKY \u00b7 ${skySpot.bodyName.toUpperCase()} (${skySpot.compassDir || "SKY"})`
          : `LIVE SKY \u00b7 ${(skySpot.moonPhaseName || "MOON").toUpperCase()}`,
        spokenText: ch1b0Spoken,
        zoom: 1.0,
        focus: "center",
        checkpoint: "chapter",
        layerMode: "live",
        observationIso: picked.isoUtc,
        rotateToLons: skySpot.eclLonDeg !== null ? [skySpot.eclLonDeg] : [],
        collar: {
          mode: "dual_layer",
          phase: "live",
          activeLayer: "live",
          liveLabel: `\u25CE LIVE ${skySpot.bodyName.toUpperCase()} \u00b7 ${picked.dateUpper}`,
          birthLabel: `\u25C6 ${sun.name.toUpperCase()} SUN`,
          badge: `LIVE SKY \u00b7 ${picked.dateUpper}`,
        },
        clockSpec: {
          mode: "live",
          kicker: "LIVE SKY SNAPSHOT",
          dateLabel: picked.dateUpper,
          subLabel: skySpot.kind === "visible_planet"
            ? `${skySpot.bodyName} \u00b7 ${skySpot.observingStatus}`
            : `${skySpot.moonPhaseName || "Moon"} \u00b7 Verified Ephemeris`,
        },
        stage: {
          mode: "live",
          revealStage: 2,
          focusPlanet: skySpot.bodyName,
          spotlight: true,
          forceCyanRings: true,
          dimBackground: true,
          veilMode: "spotlight",
        },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.36 },
        spotlight: {
          focusedTransitName: skySpot.bodyName,
          focusedTransitNames: [skySpot.bodyName],
          showEclipticTrack: true,
        },
        esotericDiagram: {
          kind: "dual_sky_arcana",
          data: {
            arcana: "ARCANA I \u00b7 LIVE SKY",
            title: `${picked.dateShort.toUpperCase()} LIVE SKY`,
            subtitle: `Live ${skySpot.bodyName} \u00b7 Analytical Ephemeris`,
            bodies: ["Sun", skySpot.bodyName],
          },
        },
        interactiveAction: ch1Interactive,
      }),
      mkBeat("fs_ch1", 1, {
        atFrac: 0.50,
        estSec: 17.0,
        anchorPhrase: "Now toggle to",
        stepTitle: "Birth Snapshot & Sect",
        chalk: !isNoon && rising
          ? `Birth Sky: ${sun.name} Sun \u00b7 ${moon.name} Moon \u00b7 ${rising.name} Rising${sect ? ` (${sect.sect === "day" ? "Day" : "Night"} Chart)` : ""}${profection ? ` \u00b7 Year Lord ${profection.yearLord}` : ""}`
          : `Noon Birth Sky: ${sun.name} Sun \u00b7 ${moon.name} Moon (Sect & Rising veiled)`,
        formula: !isNoon && rising
          ? `${sect ? `${sect.sect.toUpperCase()} SECT \u00b7 ` : ""}${profection ? `YEAR LORD ${profection.yearLord.toUpperCase()}` : `${rising.name.toUpperCase()} RISING`}`
          : `NOON CHART \u00b7 ${sun.name.toUpperCase()} SUN \u00b7 ${moon.name.toUpperCase()} MOON`,
        spokenText: ch1b1Spoken,
        zoom: 1.28,
        focus: "natal:Sun",
        checkpoint: "step",
        layerMode: "birth",
        observationIso: birthIsoUtc,
        rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
        collar: {
          mode: "dual_layer",
          phase: "birth",
          activeLayer: "birth",
          activeSign: sun.name,
          birthLabel: `\u25C6 ${sun.name.toUpperCase()} SUN \u00b7 ${moon.name.toUpperCase()} MOON`,
          liveLabel: !isNoon && profection
            ? `YEAR LORD \u00b7 ${profection.yearLord.toUpperCase()}`
            : (isNoon ? "NOON CHART HONESTY" : `SECT \u00b7 ${(sect?.sect || "NATAL").toUpperCase()}`),
          badge: !isNoon && sect ? sect.label.toUpperCase() : "NOON BIRTH SNAPSHOT",
        },
        clockSpec: {
          mode: "birth",
          kicker: !isNoon && sect ? (sect.sect === "day" ? "DAY CHART \u00b7 DIURNAL" : "NIGHT CHART \u00b7 NOCTURNAL") : "NOON BIRTH EPOCH",
          dateLabel: formatIsoUpper(prof.dateStr),
          subLabel: !isNoon && profection
            ? `Year Lord: ${profection.yearLord} (${profection.profectedSign})`
            : (isNoon ? "Time Unknown \u00b7 Sect & Houses Veiled" : `${sun.name} Sun \u00b7 ${moon.name} Moon`),
        },
        stage: {
          mode: "birth",
          revealStage: 1,
          natalAlpha: 1.0,
          natalBodies: ch1BirthBodies,
          rotateToLons: [sun.eclLonDeg, moon.eclLonDeg],
          dimBackground: true,
          veilMode: "zodiac_belt",
        },
        spotlight: {
          focusedNatalBodies: ch1BirthBodies,
          focusedNatalLabel: "Natal Sun",
          showEclipticTrack: true,
        },
        tropicalWedges: [
          { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.46 },
          { eclLonDeg: moon.eclLonDeg, signName: moon.name, tone: "gold", alpha: 0.34 },
        ],
        truthClaims: [
          { kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name },
          { kind: "placement", body: "Moon", isNatal: true, claimedSign: moon.name },
        ],
        esotericDiagram: {
          kind: "dual_sky_arcana",
          data: {
            arcana: "ARCANA I \u00b7 NATAL SEED",
            title: !isNoon && sect ? (sect.sect === "day" ? "Day Chart & Year Lord" : "Night Chart & Year Lord") : "Birth Sky Diamonds",
            subtitle: !isNoon && profection
              ? `Year Lord ${profection.yearLord} \u00b7 ${sun.name} Sun`
              : `${sun.name} Sun \u00b7 ${moon.name} Moon`,
            bodies: ch1BirthBodies,
          },
        },
        interactiveAction: ch1Interactive,
      }),
    ],
  };

  // ===========================================================================
  // CHAPTER 2 — `2 · STARS VS SIGNS` (`fs_ch2`, 2 beats, ~34s)
  // ===========================================================================
  const ch2b0Spoken = sunIauName && !sunIauMatchesSign
    ? `Here is the discovery that surprises almost everyone: zoom inside the locked rim on ${voice.poss} birth Sun at ${formatDegArcmin(sun.degInSign)} ${sun.name}. Because Earth\u2019s axis slowly wobbles, the golden thirty-degree ${sun.name} seasonal sign has shifted roughly twenty-four degrees west of its ancient namesake star group \u2014 placing ${voice.poss} Sun right in front of the real deep-space constellation ${sunIauName} today.`
    : (sunIauName && sunIauMatchesSign
        ? `Here is the discovery that surprises almost everyone: zoom inside the locked rim on ${voice.poss} birth Sun at ${formatDegArcmin(sun.degInSign)} ${sun.name}. Because Earth\u2019s axis slowly wobbles, the twelve golden thirty-degree Tropical Signs have shifted roughly twenty-four degrees west of their ancient namesake star groups \u2014 yet because real constellations have uneven borders, ${voice.poss} Sun still glows in front of ${sunIauName} today.`
        : `Here is the discovery that surprises almost everyone: zoom inside the locked rim on ${voice.poss} birth Sun at ${formatDegArcmin(sun.degInSign)} ${sun.name}. Because Earth\u2019s axis slowly wobbles, the twelve golden thirty-degree Tropical Signs anchored to the March Equinox have shifted roughly twenty-four degrees west of the uneven deep-space star constellations mapped by astronomers.`);

  const ch2b1Spoken = !isNoon && rising
    ? `Now add Earth’s twenty-four-hour spin: at ${voice.poss} exact birth minute, ${rising.name} stood on the eastern horizon as House 1, locking ${voice.poss} ${sun.name} Sun inside Whole-Sign House ${sunHouse || 1}.`
    : `Now add Earth’s twenty-four-hour spin: every day all twelve signs sweep across the local horizon, which defines the twelve Houses. Because birth time is unknown, this Noon Chart keeps local Houses honestly veiled instead of guessing.`;

  const ch2Interactive = {
    prompt: "Compare seasonal zodiac bands, deep-space stars, and local houses:",
    buttons: [
      { id: "toggle_stars_signs", label: "\u2726 Real Stars \u2194 30\u00b0 Signs", action: "toggle_stars_signs" },
      { id: "toggle_houses", label: "\u2726 12 Local Houses", action: "toggle_houses", disabled: isNoon },
    ],
  };

  const ch2Narration = [voice.enforceCopyPronouns(ch2b0Spoken), voice.enforceCopyPronouns(ch2b1Spoken)].join(" ");

  const ch2Step = {
    clipId: "fs_ch2",
    title: "STARS VS. SIGNS \u00b7 PRECESSION & LOCAL HOUSES",
    estSec: 34,
    caption: ch2Narration,
    narrationScript: ch2Narration,
    audioSource: makeFirstSkyAudioSource("fs_ch2", { evergreen: true }),
    beats: [
      mkBeat("fs_ch2", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "zoom inside the locked rim",
        stepTitle: "Precession Split",
        chalk: sunIauName
          ? `1.95\u00d7 Aperture Zoom: 30\u00b0 ${sun.name} Seasonal Band over IAU ${sunIauName} Stars (~24\u00b0 offset)`
          : `1.95\u00d7 Aperture Zoom: 30\u00b0 ${sun.name} Seasonal Sign vs. Deep-Space IAU Constellations (~24\u00b0 offset)`,
        formula: sunIauName
          ? `30\u00b0 ${sun.name.toUpperCase()} SIGN \u2194 IAU ${sunIauName.toUpperCase()} STARS`
          : `30\u00b0 ${sun.name.toUpperCase()} SEASONAL BAND \u2194 FIXED STARS`,
        spokenText: ch2b0Spoken,
        zoom: 1.95,
        focus: "natal:Sun",
        checkpoint: "chapter",
        layerMode: "birth",
        observationIso: birthIsoUtc,
        rotateToLons: [sun.eclLonDeg],
        collar: {
          mode: "degree_tracker",
          accent: "gold",
          activeBody: "Sun",
          activeSign: sun.name,
          signName: sun.name,
          eclLonDeg: sun.eclLonDeg,
          degEcl: sun.eclLonDeg,
          readoutText: `\u25C6 ${sun.name.toUpperCase()} SUN \u00b7 ${formatDegArcmin(sun.degInSign)}`,
          badge: sunIauName
            ? `${sun.name.toUpperCase()} SIGN \u2194 IAU ${sunIauName.toUpperCase()}`
            : `${sun.name.toUpperCase()} SIGN \u2194 REAL STARS`,
        },
        clockSpec: {
          mode: "birth",
          kicker: "PRECESSION SPLIT",
          dateLabel: formatIsoUpper(prof.dateStr),
          subLabel: sunIauName
            ? `30\u00b0 ${sun.name} Band over IAU ${sunIauName}`
            : `~24\u00b0 Seasonal vs. Constellation Offset`,
        },
        stage: {
          mode: "birth",
          revealStage: 1,
          natalAlpha: 1.0,
          natalBodies: ["Sun"],
          rotateToLons: [sun.eclLonDeg],
          showEclipticClock: true,
          veilMode: "spotlight",
          dimBackground: true,
        },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.34 },
        spotlight: {
          focusedNatalBodies: ["Sun"],
          focusedNatalLabel: "Natal Sun",
          showEclipticTrack: true,
        },
        tropicalWedges: [
          { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.50 },
        ],
        iauConstellations: sunIauName ? [sunIauName] : [],
        iauBodyRefs: [{ body: "Sun", isNatal: true }],
        truthClaims: [
          { kind: "placement", body: "Sun", isNatal: true, claimedSign: sun.name },
        ],
        esotericDiagram: {
          kind: "three_wheels_arcana",
          data: {
            activeRing: "precession_split",
            tropicalSign: sun.name,
            iauName: sunIauName || "Background Stars",
            title: "Seasonal Sign vs. Real Stars",
            subtitle: "~24\u00b0 Axial Precession Offset",
          },
        },
        interactiveAction: ch2Interactive,
      }),
      mkBeat("fs_ch2", 1, !isNoon && rising ? {
        atFrac: 0.52,
        estSec: 17.5,
        anchorPhrase: "Now add Earth",
        stepTitle: "12 Local Houses",
        chalk: `24h Earth Spin Locked: ${rising.name} Rising on East Horizon \u00b7 ${sun.name} Sun in House ${sunHouse || 1}`,
        formula: `ASC ${rising.name.toUpperCase()} \u00b7 SUN IN HOUSE ${sunHouse || 1}`,
        spokenText: ch2b1Spoken,
        zoom: 1.45,
        focus: "natal:Sun",
        checkpoint: "step",
        layerMode: "houses",
        observationIso: birthIsoUtc,
        rotateToLons: [rising.eclLonDeg],
        collar: {
          mode: "houses_dial",
          activeHouse: sunHouse || 1,
          rotating: false,
          timeUnknown: false,
          latDeg: toFiniteNumberOrNull(prof.latDeg),
          badge: `${rising.name.toUpperCase()} RISING \u00b7 HOUSE ${sunHouse || 1}`,
        },
        clockSpec: {
          mode: "birth",
          kicker: "BIRTH HORIZON LOCKED",
          dateLabel: formatIsoUpper(prof.dateStr),
          subLabel: `${rising.name} Rising \u00b7 House ${sunHouse || 1}`,
        },
        stage: {
          mode: "houses",
          risingOnEast: true,
          activeHouse: sunHouse || 1,
          natalBodies: ["Sun", "Rising"],
          rotateToLons: [rising.eclLonDeg],
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          activeHouse: sunHouse || 1,
          focusedNatalBodies: ["Sun", "Rising"],
          houseHighlightBodies: ["Sun"],
          showEclipticTrack: true,
        },
        tropicalWedges: [
          { eclLonDeg: rising.eclLonDeg, signName: rising.name, tone: "gold", alpha: 0.42 },
          { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.48 },
        ],
        esotericDiagram: {
          kind: "houses_arcana",
          data: {
            activeHouse: sunHouse || 1,
            title: `House ${sunHouse || 1} \u00b7 ${rising.name} Rising`,
            subtitle: "Earth’s 24h Spin Anchored to Birth Minute",
          },
        },
        interactiveAction: ch2Interactive,
      } : {
        atFrac: 0.52,
        estSec: 17.5,
        anchorPhrase: "Now add Earth",
        stepTitle: "Noon Chart Honesty",
        chalk: "Noon Chart Honesty: Exact birth minute required to lock the 12 local Houses",
        formula: "NOON CHART \u00b7 HOUSES HONESTLY VEILED",
        spokenText: ch2b1Spoken,
        zoom: 1.35,
        focus: "natal:Sun",
        checkpoint: "step",
        layerMode: "birth",
        observationIso: birthIsoUtc,
        rotateToLons: [sun.eclLonDeg],
        collar: {
          mode: "degree_tracker",
          activeBody: "Sun",
          activeSign: sun.name,
          signName: sun.name,
          eclLonDeg: sun.eclLonDeg,
          degEcl: sun.eclLonDeg,
          timeUnknown: true,
          badge: "NOON CHART \u00b7 HOUSES VEILED",
        },
        clockSpec: {
          mode: "birth",
          kicker: "NOON CHART HONESTY",
          dateLabel: formatIsoUpper(prof.dateStr),
          subLabel: "Add Birth Minute to Unlock Houses",
        },
        stage: {
          mode: "birth",
          revealStage: 1,
          natalBodies: ["Sun"],
          rotateToLons: [sun.eclLonDeg],
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          focusedNatalBodies: ["Sun"],
          showEclipticTrack: true,
        },
        tropicalWedges: [
          { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.48 },
        ],
        esotericDiagram: {
          kind: "three_wheels_arcana",
          data: {
            activeRing: "houses_locked",
            isNoon: true,
            title: "Noon Chart Honesty",
            subtitle: "Exact Birth Minute Unlocks Houses",
          },
        },
        interactiveAction: ch2Interactive,
      }),
    ],
  };

  // ===========================================================================
  // CHAPTER 3 — `3 · LIVE TRANSIT` (`fs_ch3`, 2 beats, ~36s)
  // ===========================================================================
  const leadTransit = selectLeadPersonalTransit(r24, r7, r30, isNoon);
  if (!leadTransit) {
    throw new Error(`first_sky_interactive: could not resolve a verified personal transit for ${picked.dateOnly}.`);
  }

  const whyExplained = explainReadingItem(leadTransit);
  const whyData = {
    title: whyExplained.title,
    geometrySummary: whyExplained.geometrySummary,
    traditionSummary: voice.enforceCopyPronouns(whyExplained.traditionSummary),
    primaryPassages: whyExplained.primaryPassages,
    citations: whyExplained.citations,
  };

  const fromBody = leadTransit.transitBodyName || leadTransit.transitPlanet;
  const toNatalBody = normalizeNatalBodyName(leadTransit.natalBodyName || leadTransit.natalBody);
  const fromLonDeg = strictMod360(
    leadTransit.isExactPeakInWindow
      ? (leadTransit.peakTransitLonDeg ?? leadTransit.transitLonDeg)
      : leadTransit.transitLonDeg
  );
  const leadTransitSign = leadTransit.isExactPeakInWindow
    ? (leadTransit.peakSign || leadTransit.transitSign)
    : leadTransit.transitSign;
  const toLonDeg = strictMod360(leadTransit.natalLonDeg);
  const leadAngleDeg = toFiniteNumberOrNull(leadTransit.angleDeg) ?? 0;
  const exactDeltaDeg = computeEclipticDeltaDeg(fromLonDeg, toLonDeg);
  const beamOrbDeg = exactDeltaDeg !== null
    ? Number(Math.abs(exactDeltaDeg - leadAngleDeg).toFixed(2))
    : (toFiniteNumberOrNull(leadTransit.peakOrbDeg ?? leadTransit.orbDeg) ?? 0);
  const curOrbVal = toFiniteNumberOrNull(leadTransit.currentOrbDeg ?? leadTransit.orbDeg) ?? beamOrbDeg;
  const motionLabel = leadTransit.currentMotionState || leadTransit.motionState || "Active";
  const transitObsIso = leadTransit.isoUtc || leadTransit.timestamp?.isoUtc || picked.isoUtc;
  const transitDateUpper = formatIsoUpper(transitObsIso);
  const isFutureTransitJump = transitObsIso !== picked.isoUtc;
  // Beat 0 & Beat 1 both display the sky AT `transitObsIso` (the exact peak date when jumped),
  // so narrate and display `beamOrbDeg` (orb AT `transitObsIso`), never a stale orb from days earlier!
  const displayedOrbDeg = isFutureTransitJump ? beamOrbDeg : curOrbVal;
  const hingeFromDeg = leadAngleDeg === 0 ? 18 : 0;

  const rawFocus = String(
    leadTransit.interpretation?.practicalFocus
    || leadTransit.interpretation?.summary
    || leadTransit.summary
    || ""
  ).trim();
  const safeFocusSentence = neutralizeLiveBodyPossessive(
    voice.enforceCopyPronouns(rawFocus),
    fromBody,
    toNatalBody,
    voice.cleanFirst
  );

  const ch3b0Spoken = `Instead of memorizing dozens of abstract rules, inspect the single strongest transit active for ${picked.dateShort}: watch the Brass Compass measure ${Math.round(leadAngleDeg)} degrees between live ${fromBody} and ${voice.poss} birth ${toNatalBody}, forming a ${leadTransit.aspectName}.`;
  const ch3b1Spoken = neutralizeLiveBodyPossessive(
    `Now see that live beam directly on the sky at ${displayedOrbDeg.toFixed(1)} degrees separation (${motionLabel.toLowerCase()}). ${safeFocusSentence} Open “Why This?” anytime to verify the exact sky geometry and classical source passages behind every line.`,
    fromBody,
    toNatalBody,
    voice.cleanFirst
  );

  const ch3Interactive = {
    prompt: "Inspect the geometry and classical citations behind this transit:",
    whyData,
    buttons: [
      { id: "show_why", label: "\u2726 Why This? (Proof & Sources)", action: "toggle_why_drawer" },
      { id: "replay_compass", label: "\u2316 Measure on Compass", action: "replay_compass" },
    ],
  };

  const ch3Narration = [voice.enforceCopyPronouns(ch3b0Spoken), voice.enforceCopyPronouns(ch3b1Spoken)].join(" ");

  const ch3Step = {
    clipId: "fs_ch3",
    title: `LIVE TRANSIT \u00b7 ${fromBody.toUpperCase()} ${leadTransit.aspectName.toUpperCase()} ${toNatalBody.toUpperCase()}`,
    estSec: 36,
    caption: ch3Narration,
    narrationScript: ch3Narration,
    audioSource: makeFirstSkyAudioSource("fs_ch3"),
    beats: [
      mkBeat("fs_ch3", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "watch the Brass Compass",
        stepTitle: "Brass Compass Aspect Hinge",
        chalk: neutralizeLiveBodyPossessive(
          `Brass Compass: Live ${fromBody} ${leadTransit.aspectSymbol || ""} ${voice.poss} birth ${toNatalBody} (${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName})`,
          fromBody,
          toNatalBody,
          voice.cleanFirst
        ),
        formula: `${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName.toUpperCase()} \u00b7 LIVE ${fromBody.toUpperCase()} \u2192 BIRTH ${toNatalBody.toUpperCase()}`,
        spokenText: ch3b0Spoken,
        aspectName: leadTransit.aspectName,
        aspectAngle: leadAngleDeg,
        zoom: 1.0,
        focus: "center",
        checkpoint: "chapter",
        layerMode: "portal",
        observationIso: transitObsIso,
        collar: {
          mode: "aspect_vernier",
          angleDeg: leadAngleDeg,
          divisor: leadAngleDeg > 0 ? Math.round(360 / leadAngleDeg) : 1,
          aspectName: leadTransit.aspectName,
          badge: `${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName.toUpperCase()} \u00b7 ${fromBody.toUpperCase()} \u2192 ${toNatalBody.toUpperCase()}`,
        },
        portal: {
          kind: "aspect_hinge",
          storyStage: String(leadTransit.aspectName).toLowerCase(),
          fromAngleDeg: hingeFromDeg,
          angleDeg: leadAngleDeg,
          glideSec: 1.6,
          goldLabel: `\u25C6 ${voice.possUp} BIRTH ${toNatalBody.toUpperCase()}${leadTransit.natalSign ? ` \u00b7 ${leadTransit.natalSign.toUpperCase()}` : ""}`,
          blueLabel: `\u25CE LIVE ${fromBody.toUpperCase()}${leadTransitSign ? ` \u00b7 ${leadTransitSign.toUpperCase()}` : ""}`,
          footTitle: `${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName.toUpperCase()}`,
          footSub: `${motionLabel} \u00b7 ${displayedOrbDeg.toFixed(1)}\u00b0 orb`,
        },
        clockSpec: {
          mode: "live",
          kicker: "BRASS COMPASS",
          dateLabel: transitDateUpper,
          subLabel: `${fromBody} ${leadTransit.aspectName} ${toNatalBody}`,
        },
        stage: {
          mode: "aspect",
          drawLiveCompass: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          focusedTransitName: fromBody,
          focusedNatalLabel: `Natal ${toNatalBody}`,
          focusedNatalBodies: [toNatalBody],
          showEclipticTrack: true,
        },
        esotericDiagram: {
          kind: "aspect_arcana",
          data: {
            angleDeg: leadAngleDeg,
            fromAngleDeg: hingeFromDeg,
            aspectName: leadTransit.aspectName,
            orbDeg: displayedOrbDeg,
            fromBody,
            toNatalBody,
            title: `${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName}`,
            subtitle: `Live ${fromBody} \u2192 Birth ${toNatalBody}`,
          },
        },
        interactiveAction: ch3Interactive,
      }),
      mkBeat("fs_ch3", 1, {
        atFrac: 0.48,
        estSec: 17.5,
        anchorPhrase: "Now see that live beam",
        stepTitle: "Live Transit Beam & Sources",
        chalk: neutralizeLiveBodyPossessive(
          `${transitDateUpper}: Live ${fromBody} (${leadTransitSign || ""}) ${leadTransit.aspectName} ${voice.poss} birth ${toNatalBody} (${displayedOrbDeg.toFixed(1)}\u00b0 orb \u00b7 ${motionLabel})`,
          fromBody,
          toNatalBody,
          voice.cleanFirst
        ),
        formula: `LIVE ${fromBody.toUpperCase()} ${leadTransit.aspectSymbol || ""} BIRTH ${toNatalBody.toUpperCase()} \u00b7 ${displayedOrbDeg.toFixed(1)}\u00b0 ORB`,
        spokenText: ch3b1Spoken,
        aspectName: leadTransit.aspectName,
        aspectAngle: leadAngleDeg,
        zoom: 1.0,
        focus: "center",
        checkpoint: "step",
        layerMode: "dual_transit",
        observationIso: transitObsIso,
        isFutureRealDate: isFutureTransitJump,
        rotateToLons: [fromLonDeg, toLonDeg],
        realDate: {
          iso: transitObsIso,
          dateLabel: transitDateUpper,
          subline: `${fromBody} ${leadTransit.aspectName} ${toNatalBody} (${displayedOrbDeg.toFixed(1)}\u00b0 orb)`,
          liveBody: fromBody,
          natalShort: `${toNatalBody}${leadTransit.natalSign ? ` ${leadTransit.natalSign}` : ""}`,
          aspectName: leadTransit.aspectName,
          aspectAngle: leadAngleDeg,
          orbDeg: beamOrbDeg,
          isExactPeak: Boolean(leadTransit.isExactPeakInWindow),
          natalLon: toLonDeg,
        },
        collar: {
          mode: "aspect_vernier",
          angleDeg: leadAngleDeg,
          divisor: leadAngleDeg > 0 ? Math.round(360 / leadAngleDeg) : 1,
          aspectName: leadTransit.aspectName,
          badge: `LIVE BEAM \u00b7 ${fromBody.toUpperCase()} ${leadTransit.aspectSymbol || ""} ${toNatalBody.toUpperCase()}`,
        },
        clockSpec: {
          mode: "real_date",
          kicker: "LIVE TRANSIT PROOF",
          dateLabel: transitDateUpper,
          subLabel: `${motionLabel} \u00b7 ${displayedOrbDeg.toFixed(1)}\u00b0 orb \u00b7 ${whyData.citations.length} citations`,
        },
        stage: {
          mode: "aspect",
          revealStage: 3,
          drawLiveCompass: true,
          spotlight: true,
          forceCyanRings: true,
          useDailyTransitBeam: true,
          natalAlpha: 1.0,
          animateBeams: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          focusedTransitName: fromBody,
          focusedNatalLabel: `Natal ${toNatalBody}`,
          focusedNatalBodies: [toNatalBody],
          showEclipticTrack: true,
        },
        tropicalWedges: [
          ...(leadTransitSign ? [{ eclLonDeg: fromLonDeg, signName: leadTransitSign, tone: "cyan", alpha: 0.42 }] : []),
          ...(leadTransit.natalSign ? [{ eclLonDeg: toLonDeg, signName: leadTransit.natalSign, tone: "gold", alpha: 0.45 }] : []),
        ],
        aspectBeam: {
          fromBody,
          fromLonDeg,
          fromSign: leadTransitSign || "",
          toNatalBody,
          toLonDeg,
          toSign: leadTransit.natalSign || "",
          aspectName: leadTransit.aspectName,
          angleDeg: leadAngleDeg,
          orbDeg: beamOrbDeg,
          directionality: motionLabel,
        },
        esotericDiagram: {
          kind: "aspect_arcana",
          data: {
            angleDeg: leadAngleDeg,
            fromAngleDeg: leadAngleDeg,
            aspectName: leadTransit.aspectName,
            orbDeg: beamOrbDeg,
            fromBody,
            toNatalBody,
            title: `${Math.round(leadAngleDeg)}\u00b0 ${leadTransit.aspectName}`,
            subtitle: `${motionLabel} \u00b7 Ephemeris & Source Proof`,
          },
        },
        interactiveAction: ch3Interactive,
      }),
    ],
  };

  // ===========================================================================
  // CHAPTER 4 — `4 · TIME HORIZONS` (`fs_ch4`, 2 beats, ~34s)
  // ===========================================================================
  const sameDayLunations = picked.dayNoonJdUtc
    ? scanLunationEvents(picked.dayNoonJdUtc, 30, natalChart, catalogs, {
        tzOffsetStr: obsTzOffsetStr,
        ianaTz: obsIanaTz,
      })
    : [];
  const nextLunation = sameDayLunations[0] || r30.sections?.lunations?.[0] || r7.sections?.lunations?.[0] || null;
  const lunationIso = nextLunation?.timestamp?.isoUtc || nextLunation?.isoUtc || picked.isoUtc;
  const lunationDateUpper = formatIsoUpper(lunationIso);
  const lunationDateShort = formatIsoShort(lunationIso);
  const lunationHouse = !isNoon ? toFiniteNumberOrNull(nextLunation?.house) : null;
  const lunationLonDeg = strictMod360(nextLunation?.moonLonDeg ?? nextLunation?.transitLonDeg);
  const shortLunationLabel = nextLunation
    ? `${nextLunation.phaseName} (${lunationDateShort})`
    : "Next Lunation";

  const horizonSnapshots = {
    "24h": buildHorizonSnapshot(r24, voice.enforceCopyPronouns),
    "7d": buildHorizonSnapshot(r7, voice.enforceCopyPronouns),
    "30d": buildHorizonSnapshot(r30, voice.enforceCopyPronouns),
  };

  const lunationDetailPhrase = nextLunation
    ? `${nextLunation.phaseName} in ${nextLunation.sign || "the zodiac"} on ${lunationDateShort}${nextLunation.lunarDistance?.kind === "perigee" ? " near perigee" : ""}${lunationHouse !== null ? ` activating ${voice.poss} Whole-Sign House ${lunationHouse}` : ""}`
    : `upcoming lunar quarter in the next thirty days`;

  const ch4b0Spoken = `A sky reading depends on the timescale you choose: compare twenty-four-hour, seven-day, and thirty-day horizons side by side. Looking ahead across thirty days, the next major lunar milestone is the ${lunationDetailPhrase}.`;
  const ch4b1Spoken = `Now slew forward to ${lunationDateShort}. Notice the two rhythms working together: the fast Moon shifts signs every two and a half days to spark brief daily turns, while slow outer planets like Jupiter and Saturn anchor multi-month seasons.`;

  const ch4Interactive = {
    prompt: "Switch time horizons or jump the sky forward to the next lunation:",
    horizonSnapshots,
    buttons: [
      { id: "horizon_24h", label: "24h", action: "preview_horizon", horizon: "24h" },
      { id: "horizon_7d", label: "7 Days", action: "preview_horizon", horizon: "7d" },
      { id: "horizon_30d", label: "30 Days", action: "preview_horizon", horizon: "30d" },
      {
        id: "jump_lunation",
        label: `\u23E9 Jump to ${shortLunationLabel}`,
        action: "jump_to_date",
        iso: lunationIso,
        labelText: nextLunation?.title || shortLunationLabel,
      },
    ],
  };

  const ch4Narration = [voice.enforceCopyPronouns(ch4b0Spoken), voice.enforceCopyPronouns(ch4b1Spoken)].join(" ");

  const ch4Step = {
    clipId: "fs_ch4",
    title: "TIME HORIZONS \u00b7 24H \u00b7 7D \u00b7 30D & NEXT LUNATION",
    estSec: 34,
    caption: ch4Narration,
    narrationScript: ch4Narration,
    audioSource: makeFirstSkyAudioSource("fs_ch4"),
    beats: [
      mkBeat("fs_ch4", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "timescale you choose",
        stepTitle: "30-Day Horizon & Next Lunation",
        chalk: nextLunation
          ? `Next Lunation: ${nextLunation.phaseName} in ${nextLunation.sign || ""} (${lunationDateShort})${lunationHouse !== null ? ` \u00b7 House ${lunationHouse}` : ""}`
          : "Compare 24h, 7d, and 30d Horizons on One Instrument",
        formula: `24H \u00b7 7D \u00b7 30D \u00b7 ${shortLunationLabel.toUpperCase()}`,
        spokenText: ch4b0Spoken,
        zoom: 1.0,
        focus: "center",
        checkpoint: "chapter",
        layerMode: "live",
        observationIso: picked.isoUtc,
        collar: {
          mode: "pace_compare",
          activeFocus: "both",
          badge: "24H \u00b7 7D \u00b7 30D TIME HORIZONS",
        },
        clockSpec: {
          mode: "live",
          kicker: "30-DAY HORIZON",
          dateLabel: picked.dateUpper,
          subLabel: `Next: ${shortLunationLabel}`,
        },
        stage: {
          mode: "live",
          focusPlanet: "Moon",
          showEclipticClock: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          focusedTransitName: "Moon",
          focusedTransitNames: ["Moon", "Jupiter", "Saturn"],
          showEclipticTrack: true,
        },
        esotericDiagram: {
          kind: "pace_arcana",
          data: {
            focus: "both",
            bodies: ["Moon", "Jupiter", "Saturn"],
          },
        },
        interactiveAction: ch4Interactive,
      }),
      mkBeat("fs_ch4", 1, {
        atFrac: 0.50,
        estSec: 17.0,
        anchorPhrase: "Now slew forward",
        stepTitle: "Slew Forward to Next Lunation",
        chalk: `Slew Forward (${lunationDateUpper}): Fast Moon (27d) vs. Slow Outer Planets (Jupiter 12y \u00b7 Saturn 29y)`,
        formula: `SLEW \u00b7 ${lunationDateUpper} \u00b7 FAST MOON VS. OUTER PLANETS`,
        spokenText: ch4b1Spoken,
        zoom: 1.0,
        focus: "center",
        checkpoint: "step",
        layerMode: "live",
        observationIso: lunationIso,
        rotateToLons: lunationLonDeg !== null ? [lunationLonDeg] : [],
        realDate: {
          iso: lunationIso,
          dateLabel: lunationDateUpper,
          subline: nextLunation?.title || shortLunationLabel,
          liveBody: "Moon",
          aspectName: null,
          aspectAngle: null,
          isStationEvent: true,
        },
        collar: {
          mode: "pace_compare",
          activeFocus: "both",
          badge: `LUNATION \u00b7 ${lunationDateUpper}`,
        },
        clockSpec: {
          mode: "real_date",
          kicker: "NEXT LUNATION SLEW",
          dateLabel: lunationDateUpper,
          subLabel: nextLunation?.title || shortLunationLabel,
        },
        stage: {
          mode: "live",
          focusPlanet: "Moon",
          showEclipticClock: true,
          veilMode: "zodiac_belt",
          dimBackground: true,
        },
        spotlight: {
          focusedTransitName: "Moon",
          focusedTransitNames: ["Moon", "Jupiter", "Saturn"],
          showEclipticTrack: true,
        },
        tropicalWedges: lunationLonDeg !== null && nextLunation?.sign
          ? [{ eclLonDeg: lunationLonDeg, signName: nextLunation.sign, tone: "cyan", alpha: 0.42 }]
          : [],
        esotericDiagram: {
          kind: "pace_arcana",
          data: {
            focus: "outer",
            bodies: ["Moon", "Jupiter", "Saturn"],
          },
        },
        interactiveAction: ch4Interactive,
      }),
    ],
  };

  // ===========================================================================
  // CHAPTER 5 — `5 · YOUR INSTRUMENT` (`fs_ch5`, 2 beats, ~32s)
  // ===========================================================================
  const rimBeacon = selectBelowHorizonPlanet(truthSnapshot, { tone: "cyan" });
  const ch5b0ObsIso = rimBeacon?.shiftedObservationIso || picked.isoUtc;
  const activeShower = global7.sections?.meteorShowers?.[0]
    || globalNow.sections?.meteorShowers?.[0]
    || null;
  const nakedAboveList = (globalNow.sections?.visiblePlanets || [])
    .filter((p) => p && p.aboveHorizon && p.nakedEye);
  const glareCount = nakedAboveList.filter(
    (p) => Boolean(p.daytimeGlare) || /daytime glare/i.test(String(p.observingStatus || ""))
  ).length;

  const visibleSummaryClause = nakedAboveList.length > 0
    ? (glareCount === nakedAboveList.length
        ? `${nakedAboveList.length} naked-eye Solar System ${nakedAboveList.length === 1 ? "body sits" : "bodies sit"} above the local horizon (currently in daytime glare)`
        : `${nakedAboveList.length} naked-eye Solar System ${nakedAboveList.length === 1 ? "body sits" : "bodies sit"} above the local horizon right now`)
    : `all local horizon rise and set times update in real time`;
  const showerClause = activeShower
    ? `, alongside the ${activeShower.name} meteor shower window`
    : "";
  const rimBeaconClause = rimBeacon
    ? ` Planets currently below Earth’s curve — such as live ${rimBeacon.bodyName} at ${Math.round(rimBeacon.altDeg)} degrees altitude — glow along the outer brass Rim Beacon so nothing disappears.`
    : ` Planets currently below Earth’s curve glow along the outer brass Rim Beacon so nothing disappears.`;

  const ch5b0Spoken = `Pathfindr keeps two worlds cleanly distinct: Personal Astrology for ${voice.poss} chart, and Global Sky Weather for pure positional astronomy — ${visibleSummaryClause}${showerClause}.${rimBeaconClause} Every calculation runs one hundred percent on-device so personal birth details never leave this browser.`;

  const ch5b1Spoken = `The instrument is ready for ${voice.subject}: swap archival engraving themes, jump straight into ${voice.poss} live reading for ${picked.dateShort}, or compare this interactive tour side by side against the original seven-chapter course.`;

  const ch5Interactive = {
    prompt: "Take the controls on the live instrument:",
    buttons: [
      { id: "cycle_theme", label: "\u2726 Try Plate Themes", action: "cycle_theme" },
      { id: "open_live_reading", label: "\u2726 Open Live Reading", action: "exit_to_reading" },
      {
        id: "compare_original",
        label: "Compare vs. Original Tour",
        action: "launch_template",
        templateId: "intro_astrology_course",
      },
    ],
  };

  const ch5Narration = [voice.enforceCopyPronouns(ch5b0Spoken), voice.enforceCopyPronouns(ch5b1Spoken)].join(" ");

  const ch5Step = {
    clipId: "fs_ch5",
    title: "TWO WORLDS \u00b7 RIM BEACONS & ON-DEVICE PRIVACY",
    estSec: 32,
    caption: ch5Narration,
    narrationScript: ch5Narration,
    audioSource: makeFirstSkyAudioSource("fs_ch5"),
    beats: [
      mkBeat("fs_ch5", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "keeps two worlds",
        stepTitle: "Global Sky Weather & Rim Beacons",
        chalk: rimBeacon
          ? `Global Sky Weather (Pure Astronomy) \u00b7 Rim Beacon: live ${rimBeacon.bodyName} (${Math.round(rimBeacon.altDeg)}\u00b0 alt) \u00b7 100% On-Device`
          : "Global Sky Weather (Pure Astronomy) \u00b7 Outer Rim Beacons \u00b7 100% On-Device Privacy",
        formula: activeShower
          ? `SKY WEATHER \u00b7 ${activeShower.name.toUpperCase()} \u00b7 ON-DEVICE PRIVACY`
          : `SKY WEATHER \u00b7 RIM BEACONS \u00b7 ON-DEVICE PRIVACY`,
        spokenText: ch5b0Spoken,
        zoom: 1.0,
        focus: "center",
        checkpoint: "chapter",
        layerMode: "live",
        observationIso: ch5b0ObsIso,
        demoRimBeacon: rimBeacon || false,
        collar: {
          mode: "dual_layer",
          phase: "live",
          activeLayer: "live",
          liveLabel: rimBeacon ? `RIM BEACON \u00b7 ${rimBeacon.bodyName.toUpperCase()}` : "GLOBAL SKY WEATHER",
          birthLabel: "100% ON-DEVICE PRIVACY",
          badge: "PURE ASTRONOMY \u00b7 RIM BEACONS",
        },
        clockSpec: {
          mode: "live",
          kicker: "GLOBAL SKY WEATHER",
          dateLabel: picked.dateUpper,
          subLabel: activeShower ? `${activeShower.name} Active \u00b7 On-Device` : "Pure Astronomy \u00b7 On-Device",
        },
        stage: {
          mode: "live",
          focusPlanet: rimBeacon?.bodyName || skySpot.bodyName,
          veilMode: "spotlight",
          dimBackground: true,
        },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.36 },
        spotlight: {
          focusedTransitName: rimBeacon?.bodyName || skySpot.bodyName,
          showEclipticTrack: true,
        },
        esotericDiagram: {
          kind: "rim_beacon_arcana",
          data: {
            beacon: rimBeacon
              ? { bodyName: rimBeacon.bodyName, altDeg: rimBeacon.altDeg, role: "live" }
              : null,
          },
        },
        interactiveAction: ch5Interactive,
      }),
      mkBeat("fs_ch5", 1, {
        atFrac: 0.54,
        estSec: 17.0,
        anchorPhrase: "The instrument is ready",
        stepTitle: "Interactive Launchpad",
        chalk: `Ready for ${picked.dateShort}: Plate Themes \u00b7 Live Daily Reading \u00b7 Original 7-Chapter Comparison`,
        formula: "THEMES \u00b7 LIVE READING \u00b7 7-CHAPTER COMPARISON",
        spokenText: ch5b1Spoken,
        zoom: 1.0,
        focus: "center",
        checkpoint: "step",
        layerMode: "intro",
        observationIso: picked.isoUtc,
        collar: {
          mode: "dual_layer",
          phase: "birth",
          activeLayer: "birth",
          birthLabel: `\u25C6 ${sun.name.toUpperCase()} SUN \u00b7 ${moon.name.toUpperCase()} MOON`,
          liveLabel: `\u25CE ${picked.dateUpper}`,
          badge: "LIVE INSTRUMENT READY",
        },
        clockSpec: {
          mode: "live",
          kicker: "LIVE INSTRUMENT",
          dateLabel: picked.dateUpper,
          subLabel: "100% On-Device Ephemeris",
        },
        stage: {
          mode: "intro",
          revealStage: 0,
          natalBodies: ["Sun", "Moon"],
          veilMode: "spotlight",
          dimBackground: true,
        },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.38 },
        spotlight: {
          focusedNatalBodies: ["Sun", "Moon"],
          showEclipticTrack: true,
        },
        esotericDiagram: {
          kind: "dual_sky_arcana",
          data: {
            arcana: "ARCANA X \u00b7 LAUNCHPAD",
            title: "Live Sky Instrument",
            subtitle: "Themes \u00b7 Reading \u00b7 Full Course",
            bodies: ["Sun", "Moon"],
          },
        },
        interactiveAction: ch5Interactive,
      }),
    ],
  };

  // Assemble the 5 V4 lessons (chapters)
  const lessons = [
    {
      id: `fs_ch1_${signature}`,
      mode: FIRST_SKY_TEMPLATE_ID,
      label: "1 \u00b7 YOUR SKY",
      shortTitle: "YOUR SKY",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: picked.dateOnly,
      timeUnknown: isNoon,
      steps: [ch1Step],
    },
    {
      id: `fs_ch2_${signature}`,
      mode: FIRST_SKY_TEMPLATE_ID,
      label: "2 \u00b7 STARS VS SIGNS",
      shortTitle: "STARS VS SIGNS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: picked.dateOnly,
      timeUnknown: isNoon,
      steps: [ch2Step],
    },
    {
      id: `fs_ch3_${signature}`,
      mode: FIRST_SKY_TEMPLATE_ID,
      label: "3 \u00b7 LIVE TRANSIT",
      shortTitle: "LIVE TRANSIT",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: picked.dateOnly,
      timeUnknown: isNoon,
      steps: [ch3Step],
    },
    {
      id: `fs_ch4_${signature}`,
      mode: FIRST_SKY_TEMPLATE_ID,
      label: "4 \u00b7 TIME HORIZONS",
      shortTitle: "TIME HORIZONS",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: picked.dateOnly,
      timeUnknown: isNoon,
      steps: [ch4Step],
    },
    {
      id: `fs_ch5_${signature}`,
      mode: FIRST_SKY_TEMPLATE_ID,
      label: "5 \u00b7 YOUR INSTRUMENT",
      shortTitle: "YOUR INSTRUMENT",
      kind: "natal_transits",
      personalized: true,
      chartSignature: signature,
      dateStr: picked.dateOnly,
      timeUnknown: isNoon,
      steps: [ch5Step],
    },
  ];

  // Fail-closed Tier 4/5 SceneDirective verification on ALL 5 chapters
  for (const lesson of lessons) {
    verifyLessonDirectives(lesson, truthSnapshot, { displayName: effectiveName, catalogs });
  }

  // Build structured chartFacts matching guide-qa-gate.cjs schema
  const moonIauName = truthSnapshot?.natalByName?.Moon?.astronomical?.iauName || moon?.iauHostName || null;
  const sunDegVal = toFiniteNumberOrNull(sun?.degInSign);
  const moonDegVal = toFiniteNumberOrNull(moon?.degInSign);
  const risingDegVal = !isNoon && rising ? toFiniteNumberOrNull(rising?.degInSign) : null;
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
  const verifiedDates = [];
  for (const l of lessons) {
    for (const s of l.steps || []) {
      for (const b of s.beats || []) {
        if (b?.realDate?.iso && b?.realDate?.liveBody) {
          const aspName = typeof b.realDate.aspectName === "string" && b.realDate.aspectName.trim()
            ? b.realDate.aspectName.trim()
            : null;
          const isStationEvent = Boolean(b.realDate.isStationEvent === true || !aspName);
          let transitSign = b.sceneDirective?.aspectBeam?.fromSign || null;
          let transitDeg = null;
          const beamFromLon = strictMod360(b.sceneDirective?.aspectBeam?.fromLonDeg);
          if (beamFromLon !== null) {
            const bz = eclipticLonToZodiac(beamFromLon);
            if (!transitSign && bz?.name) transitSign = bz.name;
            if (bz && Number.isFinite(bz.degInSign)) transitDeg = Math.floor(bz.degInSign);
          }
          if (!transitSign || transitDeg === null) {
            const isoMs = toFiniteNumberOrNull(Date.parse(String(b.realDate.iso)));
            if (isoMs !== null) {
              const jdU = isoMs / 86400000.0 + 2440587.5;
              const dtS = toFiniteNumberOrNull(computeDeltaTSec(jdU)) ?? 69.2;
              const tLon = strictMod360(computeBodyEclipticLonDeg(b.realDate.liveBody, jdU + dtS / 86400.0));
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
            natalBodyName: isStationEvent ? null : (b.sceneDirective?.aspectBeam?.toNatalBody || toNatalBody || null),
            aspectName: aspName,
            angleDeg: toFiniteNumberOrNull(b.realDate.aspectAngle),
            orbDeg: isStationEvent ? null : toFiniteNumberOrNull(b.realDate.orbDeg ?? b.sceneDirective?.aspectBeam?.orbDeg),
            isExactPeak: Boolean(b.realDate.isExactPeak === true),
            isStationEvent,
          });
        }
      }
    }
  }
  const natalBodies = {};
  const natalRetrogrades = [];
  const planetSignFields = {};
  for (const bodyName of PLANET_NAMES) {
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
      planetSignFields[`${lower}Sign`] = signName;
      planetSignFields[`${lower}Deg`] = degVal !== null ? `${Math.floor(degVal)}\u00b0` : null;
      if (isRx) natalRetrogrades.push(bodyName);
    }
  }
  const mcPlacement = !isNoon ? (natalChart?.midheaven || natalChart?.mcSign || null) : null;
  const mcDegVal = !isNoon && mcPlacement ? toFiniteNumberOrNull(mcPlacement.degInSign) : null;
  const liveSky = {};
  const liveRetrogrades = [];
  for (const bodyName of PLANET_NAMES) {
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
  const moonHouse = !isNoon
    ? toFiniteNumberOrNull(moon?.house ?? placements.find((p) => p.name === "Moon")?.house)
    : null;
  const chartFacts = {
    displayName: effectiveName,
    ...planetSignFields,
    sunSign: sun.name,
    sunDeg: sunDegVal !== null ? `${Math.floor(sunDegVal)}\u00b0` : null,
    sunHouse: !isNoon && sunHouse !== null ? Math.round(sunHouse) : null,
    sunIauHost: sunIauName || sun?.iauHostName || null,
    moonSign: moon.name,
    moonDeg: moonDegVal !== null ? `${Math.floor(moonDegVal)}\u00b0` : null,
    moonHouse: !isNoon && moonHouse !== null ? Math.round(moonHouse) : null,
    moonIauHost: moonIauName,
    risingSign: !isNoon && rising ? rising.name : null,
    risingDeg: risingDegVal !== null ? `${Math.floor(risingDegVal)}\u00b0` : null,
    mcSign: !isNoon && mcPlacement?.name ? mcPlacement.name : null,
    mcDeg: mcDegVal !== null ? `${Math.floor(mcDegVal)}\u00b0` : null,
    natalBodies,
    natalRetrogrades,
    liveSky,
    liveRetrogrades,
    timeUnknown: isNoon,
    elementTally,
    verifiedDates,
  };

  const rawCourse = {
    schemaVersion: FIRST_SKY_SCHEMA_VERSION,
    engineVersion: FIRST_SKY_ENGINE_VERSION,
    mode: FIRST_SKY_TEMPLATE_ID,
    title: "Leda’s Interactive First Sky",
    readingFor,
    chartSignature: signature,
    displayName: effectiveName,
    dateStr: picked.dateOnly,
    observationIso: picked.isoUtc,
    timeUnknown: isNoon,
    chartFacts,
    cusps,
    sect: isNoon ? null : sect,
    profection: isNoon ? null : profection,
    leadTransitSummary: {
      id: leadTransit.id,
      fromBody,
      toNatalBody,
      aspectName: leadTransit.aspectName,
      angleDeg: leadAngleDeg,
      orbDeg: curOrbVal,
      motionState: motionLabel,
    },
    horizonSnapshots,
    lessons,
    lessonCount: lessons.length,
    stepCount: lessons.length,
    estTotalSec: lessons.reduce((acc, l) => acc + l.steps.reduce((s, st) => s + (st.estSec || 0), 0), 0),
  };

  if (typeof enforceLawsFn === "function") {
    return enforceLawsFn(rawCourse, {
      natalChart,
      birthProfile: prof,
      readingFor,
    });
  }

  return applyCameraAndMentionLaws(rawCourse, { natalChart, isNoon });
}
