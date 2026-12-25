/**
 * Map of the Heavens — Modular, Production-Grade Personalized Story Engine
 * ========================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Central modular architecture for compiling ANY personalized astrology course,
 * bite-size educational episode (e.g., `cusp_explainer`), or future custom reading
 * through ONE unified, fail-closed pipeline:
 *
 *   1. Modular Template Registry (`registerEpisodeTemplate`, `listEpisodeTemplates`,
 *      `compileEpisode`, `compileGuidedCourse`)
 *   2. Code-First Astronomical Truth (`computeBirthChart`, `computeVerifiedTruthSnapshot`,
 *      `detectChartCusps`, `collectElementPlacements`)
 *   3. Mechanical Mention Binding (`buildBeatMentionLedger`) — strictly separating
 *      LIVE transiting bodies from NATAL birth placements so the Sky Map, Exterior
 *      Collar, Natal Magic Square, Clock, and Esoteric Tarot Plate stay 100% synced
 *   4. Hard Engine Invariants applied uniformly to EVERY beat of EVERY chapter:
 *      - Locked `camera.zoom === 1.0` (Pathfindr circle is NEVER sliced off!)
 *      - Distinct real Station Direct resumption date/phase on Ch IV Step 2
 *      - Complete Four-Element natal placement lists (including MC/Rising when time known)
 *      - Zodiac-only constellation discipline on astrology chapters
 *      - Pronoun personalization (`"self"` vs `"other"`)
 *      - Fail-closed `buildSceneDirectiveBeat` + `enforceTruthVeto` (Laws 1–4 + Zero PII)
 */

import { computeBirthChart, eclipticLonToZodiac } from "../ephemeris/astrology.js";
import { computeBodyEclipticLonDeg, computeDeltaTSec } from "../ephemeris/ephemeris.js";
import { computeTropicalWedgeSpec } from "../render/sky-demo-layer.js";
import { toFiniteNumberOrNull, mod360 } from "../ephemeris/compass-engine.js";
import { computeVerifiedTruthSnapshot } from "../ephemeris/truth-engine.js";
import { buildPersonalizedChartAndAppTour } from "../ui/personal-guide-compiler.js";
import { resolveTimezoneForDate } from "../ui/world-location-picker.js";
import { buildSceneDirectiveBeat, verifyLessonDirectives } from "../ui/scene-directive.js";
import {
  buildDailyLedaLesson,
  buildMonthlyLedaLesson,
  buildNatalIntroLesson,
  computeAnonymousChartSignature,
} from "../ui/leda-personalization.js";
import {
  FULL_DISC_LOCKED_MODES,
  MAX_GUIDED_APERTURE_ZOOM,
  buildBeatMentionLedger,
  collectElementPlacements,
  detectChartCusps,
  formatCuspDistanceSpoken,
  formatDegArcmin,
  signToIauConstellation,
} from "./celestial-rules.js";
import {
  FIRST_SKY_TEMPLATE_ID,
  buildFirstSkyInteractiveEpisode,
} from "./first-sky-episode.js";

export const STORY_ENGINE_VERSION = "2.1.0";

const MONTH_ABBR = Object.freeze([
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
]);

function formatJdUpper(jdUtc) {
  const safeJd = toFiniteNumberOrNull(jdUtc);
  if (safeJd === null) return "STATION DIRECT";
  const ms = Math.round((safeJd - 2440587.5) * 86400000.0);
  if (!Number.isFinite(ms)) return "STATION DIRECT";
  const d = new Date(ms);
  return `${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/**
 * Scan forward from a retrograde date (`rxJdUtc`) to find the real ephemeris date
 * when the planet's daily ecliptic motion flips from negative (℞) back to positive
 * (Station Direct) using exact `jdTt` (`jdUtc + ΔT/86400`) and sub-day bisection!
 * Returns `null` if the planet does not station direct within `maxDays` (Law 1:
 * NEVER fabricate `startJd + 90`!).
 */
export function findRealStationDirectDate(planetName, rxJdUtc, maxDays = 165) {
  const startJd = toFiniteNumberOrNull(rxJdUtc);
  if (!planetName || startJd === null) return null;
  const lonAtJdUtc = (jdUtc) => {
    const dtDays = (toFiniteNumberOrNull(computeDeltaTSec(jdUtc)) ?? 69.2) / 86400.0;
    return computeBodyEclipticLonDeg(planetName, jdUtc + dtDays);
  };
  const wrap180 = (d) => {
    let x = d;
    if (x > 180) x -= 360;
    if (x < -180) x += 360;
    return x;
  };
  let prevLon = lonAtJdUtc(startJd);
  let sawRetro = false;
  for (let d = 1; d <= maxDays; d++) {
    const jd = startJd + d;
    const lon = lonAtJdUtc(jd);
    const delta = wrap180(lon - prevLon);
    if (delta < -0.0005) {
      sawRetro = true;
    } else if (sawRetro && delta >= 0) {
      // Sub-day bisection over [jd - 1, jd] to pinpoint instantaneous velocity = 0
      let lo = jd - 1.0;
      let hi = jd;
      const eps = 0.02;
      for (let iter = 0; iter < 16; iter++) {
        const mid = 0.5 * (lo + hi);
        const vMid = wrap180(lonAtJdUtc(mid + eps) - lonAtJdUtc(mid - eps));
        if (vMid < 0) lo = mid;
        else hi = mid;
      }
      const exactJdUtc = 0.5 * (lo + hi);
      const exactLon = mod360(lonAtJdUtc(exactJdUtc));
      const ms = Math.round((exactJdUtc - 2440587.5) * 86400000.0);
      const iso = `${new Date(ms).toISOString().slice(0, 19)}Z`;
      return {
        jdUtc: exactJdUtc,
        iso,
        dateUpper: formatJdUpper(exactJdUtc),
        eclLonDeg: exactLon,
      };
    }
    prevLon = lon;
  }
  return null;
}

/**
 * Normalize EVERY beat across ALL lessons through the canonical Story Engine laws:
 *   1. Lock `camera.zoom = 1.0` & `sceneDirective.camera.zoom = 1.0` (unclipped circle!)
 *   2. Populate real Station Direct date on Ch IV Step 2 so Step 1 (℞) & Step 2 (Direct)
 *      are visibly and chronologically distinct!
 *   3. Attach ALL real natal placements (including MC/Rising when time known) to Ch VI
 *      Elements beats so Map + Magic Square + Header counts match 100%!
 *   4. Compute and attach canonical `beat.mentions` via `buildBeatMentionLedger`!
 *   5. Enforce zodiac-only constellation discipline on astrology beats (no random clutter).
 */
/**
 * Engine-Level Pronoun Coherence Law (`readingFor === "other"` with named person):
 * Eliminates leaked second-person possessives ("your birth Sun", "your House 7",
 * "YOUR SUN", "uniquely yours") across narration, chalk, formula, and collar copy
 * so "BY NAME" readings address the chart owner consistently across ALL 7 chapters!
 */
function enforceOtherModePronouns(text, displayName) {
  if (typeof text !== "string" || !text || !displayName) return text;
  const clean = String(displayName).trim().split(/\s+/)[0];
  if (!clean) return text;
  const poss = /s$/i.test(clean) ? `${clean}\u2019` : `${clean}\u2019s`;
  const possUp = poss.toUpperCase();
  // Shield viewer-owned hardware/UI nouns ("your device", "your screen", etc.) from third-person rewrite
  const shielded = [];
  const protectedText = text.replace(
    /\b(your)\s+(device|screen|browser|camera|phone|microphone|speaker|headphone|tap|click|settings)\b/gi,
    (m) => {
      const idx = shielded.length;
      shielded.push(m);
      return `__VIEWER_NOUN_${idx}__`;
    }
  );
  const replaced = protectedText
    .replace(/\bBACK TO YOUR SUN\b/g, `BACK TO ${possUp} SUN`)
    .replace(/\bYOUR SUN\b/g, `${possUp} SUN`)
    .replace(/\bYOUR BIRTH\b/g, `${possUp} BIRTH`)
    .replace(/\bYOUR CHART\b/g, `${possUp} CHART`)
    .replace(/\bYOUR HOUSE\b/g, `${possUp} HOUSE`)
    .replace(/\bYOUR MAP\b/g, `${possUp} MAP`)
    .replace(/\bYOUR SKY\b/g, `${possUp} SKY`)
    .replace(/\bYOUR\b/g, possUp)
    .replace(/\bYOURS\b/g, possUp)
    .replace(/\buniquely yours\b/gi, `uniquely ${poss}`)
    .replace(/\bbalancing you with\b/gi, `balancing ${clean} with`)
    .replace(/\byours\b/gi, poss)
    .replace(/\byour\b/g, poss)
    .replace(/\bYour\b/g, poss);
  return replaced.replace(/__VIEWER_NOUN_(\d+)__/g, (_, i) => shielded[Number(i)] || "");
}

export function enforceEngineLawsOnCourse(
  course,
  { natalChart, birthProfile, readingFor = "other", truthSnapshot = null, observerLocation = null, catalogs = null }
) {
  const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
  const rxEv = course?.showcaseTransits?.retrogradeEvent || null;
  const stationDirInfo = rxEv?.planet && rxEv?.jdUtc
    ? findRealStationDirectDate(rxEv.planet, rxEv.jdUtc)
    : null;
  const cusps = detectChartCusps(natalChart, { thresholdDeg: 1.5, timeUnknown: isNoon });
  const ownerFirstName = String(course?.displayName || birthProfile?.firstName || "").trim();
  const applyOtherPronouns = readingFor === "other" && Boolean(ownerFirstName);

  for (let lIdx = 0; lIdx < (course.lessons || []).length; lIdx++) {
    const lesson = course.lessons[lIdx];
    let lessonDirectiveMutated = false;
    for (let sIdx = 0; sIdx < (lesson.steps || []).length; sIdx++) {
      const step = lesson.steps[sIdx];
      if (applyOtherPronouns) {
        if (step.narrationScript) step.narrationScript = enforceOtherModePronouns(step.narrationScript, ownerFirstName);
        if (step.caption) step.caption = enforceOtherModePronouns(step.caption, ownerFirstName);
        if (step.title) step.title = enforceOtherModePronouns(step.title, ownerFirstName);
      }
      for (let bIdx = 0; bIdx < (step.beats || []).length; bIdx++) {
        const beat = step.beats[bIdx];
        if (applyOtherPronouns) {
          if (beat.chalk) beat.chalk = enforceOtherModePronouns(beat.chalk, ownerFirstName);
          if (beat.formula) beat.formula = enforceOtherModePronouns(beat.formula, ownerFirstName);
          if (beat.spokenText) beat.spokenText = enforceOtherModePronouns(beat.spokenText, ownerFirstName);
          if (beat.anchorPhrase) beat.anchorPhrase = enforceOtherModePronouns(beat.anchorPhrase, ownerFirstName);
        }

        // Law A: Locked Outer Brass Rim + Smooth Internal Aperture Lens Zoom (1.0x -> 2.1x)!
        // Full-wheel modes lock to 1.0x; spotlight beats smoothly zoom INSIDE the clipped circular
        // aperture while the 4 horizons & outer brass rim stay 100% locked (`rimLocked: true`).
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

        // Law D1: Real distinct Station Direct resumption date, sky observationIso, & collar degree on Ch IV Step 2!
        if (beat.stage?.mode === "retrograde" && beat.stage?.clampPhase === "station_dir" && stationDirInfo) {
          const rxPlanetName = beat.stage.planetName || beat.stage.retrogradePlanet || rxEv?.planet || "Jupiter";
          const sdZod = eclipticLonToZodiac(stationDirInfo.eclLonDeg);
          beat.stage.planetName = rxPlanetName;
          beat.stage.retrogradePlanet = rxPlanetName;
          beat.stage.signName = sdZod?.name || beat.stage.signName || rxEv?.sign || "";
          beat.stage.retrogradeSign = beat.stage.signName;
          beat.stage.stationDirectDateLabel = stationDirInfo.dateUpper;
          beat.stage.stationDirectIso = stationDirInfo.iso;
          beat.stage.stationDirectLonDeg = stationDirInfo.eclLonDeg;
          beat.realDate = {
            ...(beat.realDate || {}),
            iso: stationDirInfo.iso,
            dateLabel: stationDirInfo.dateUpper,
            liveBody: rxPlanetName,
            aspectName: "Direct",
            aspectAngle: null,
            isStationEvent: true,
          };
          if (course?.chartFacts && Array.isArray(course.chartFacts.verifiedDates)) {
            const sdIsoDate = String(stationDirInfo.iso || "").slice(0, 10);
            const alreadyBacked = course.chartFacts.verifiedDates.some(
              (vd) =>
                vd &&
                vd.isoDate === sdIsoDate &&
                vd.transitPlanet === rxPlanetName &&
                String(vd.aspectName || "").trim().toLowerCase() === "direct"
            );
            if (sdIsoDate && !alreadyBacked) {
              course.chartFacts.verifiedDates.push({
                isoDate: sdIsoDate,
                transitPlanet: rxPlanetName,
                transitSign: sdZod?.name || beat.stage.signName || null,
                transitDeg: sdZod && Number.isFinite(sdZod.degInSign) ? Math.floor(sdZod.degInSign) : null,
                natalBodyName: null,
                aspectName: "Direct",
                isStationEvent: true,
                orbDeg: null,
              });
            }
          }
          if (beat.sceneDirective) {
            beat.sceneDirective.observationIso = stationDirInfo.iso;
            const sdWedge = computeTropicalWedgeSpec(stationDirInfo.eclLonDeg, {
              signName: beat.stage.signName,
              tone: "gold",
              alpha: 0.34,
            });
            if (sdWedge) {
              beat.sceneDirective.tropicalWedges = [sdWedge];
            }
            if (!beat.sceneDirective.demoRimBeacon) {
              beat.sceneDirective.rotateToLons = [Number(stationDirInfo.eclLonDeg.toFixed(3))];
            }
            lessonDirectiveMutated = true;
          }
          if (beat.collar) {
            beat.collar = {
              ...beat.collar,
              rxPhase: "station_dir",
              lonDeg: stationDirInfo.eclLonDeg,
              eclLonDeg: stationDirInfo.eclLonDeg,
              degEcl: stationDirInfo.eclLonDeg,
              degInSign: Math.floor(stationDirInfo.eclLonDeg % 30),
              isRetrograde: false,
              motionDir: "prograde",
              signName: beat.stage.signName,
              activeSign: beat.stage.signName,
              badge: `STATION DIRECT · ${rxPlanetName.toUpperCase()} (${stationDirInfo.dateUpper})`,
            };
          }
          beat.clockSpec = {
            ...(beat.clockSpec || {}),
            mode: "retrograde",
            iso: stationDirInfo.iso,
            kicker: "STATION DIRECT",
            dateLabel: stationDirInfo.dateUpper,
            subLabel: `${rxPlanetName} pauses & glides forward`,
          };
        }

        // Law D3: Complete Element natal placements (including MC/Rising when birth time is known)
        if (beat.stage?.mode === "elements") {
          const elName = beat.stage.element || beat.collar?.element || null;
          if (elName) {
            const fullPlacements = collectElementPlacements(natalChart, elName, { timeUnknown: isNoon });
            beat.stage.elementPlacements = fullPlacements;
            beat.stage.veilMode = "zodiac_belt";
            beat.stage.dimBackground = true;
            if (beat.sceneDirective?.clutterDim) {
              beat.sceneDirective.clutterDim.veilMode = "zodiac_belt";
              beat.sceneDirective.clutterDim.dimBackgroundStars = true;
            }
          }
        }

        // Law E: Canonical reconciled Mention Ledger (strict live vs natal separation)
        beat.mentions = buildBeatMentionLedger(beat, step, natalChart, { timeUnknown: isNoon });
        beat.engineVersion = STORY_ENGINE_VERSION;
      }
    }
    if (lessonDirectiveMutated && lesson?.steps?.length) {
      let resolvedTruth = truthSnapshot || course?.truthSnapshot || null;
      if (!resolvedTruth) {
        const effProf = birthProfile || natalChart?.profile || null;
        const obsDate = lesson.dateStr || course?.dateStr || "2026-12-18";
        const obsCoords = resolveObserverCoords(observerLocation, effProf, obsDate);
        if (effProf) {
          resolvedTruth = computeVerifiedTruthSnapshot({
            birthProfile: effProf,
            observationDate: obsDate,
            latDeg: obsCoords.latDeg,
            lonDeg: obsCoords.lonDeg,
            tzOffsetStr: obsCoords.tzOffsetStr,
            catalogs,
            majorOnly: true,
          });
        }
      }
      verifyLessonDirectives(lesson, resolvedTruth, {
        displayName: ownerFirstName,
        catalogs,
        throwOnVeto: true,
      });
    }
  }

  return {
    ...course,
    engineVersion: STORY_ENGINE_VERSION,
    readingFor,
    cusps,
    stationDirectEvent: stationDirInfo,
  };
}

// ---------------------------------------------------------------------------
// Modular Episode Template Registry
// ---------------------------------------------------------------------------

const _episodeTemplates = new Map();

/**
 * Register a reusable modular episode template (`(ctx) => CompiledEpisode`).
 * Enables building bite-size educational lessons (Cusps, Houses, Moon Phases,
 * Solar Returns, etc.) on the EXACT same engine, renderer, Magic Square, Clock,
 * Collar, Tarot Plate, and Story Verifier!
 */
export function registerEpisodeTemplate(templateId, builderFn) {
  const id = String(templateId || "").trim();
  if (!id || typeof builderFn !== "function") {
    throw new Error("registerEpisodeTemplate requires a non-empty templateId and builder function.");
  }
  _episodeTemplates.set(id, builderFn);
}

export function listEpisodeTemplates() {
  return [..._episodeTemplates.keys()];
}

function resolveObserverCoords(observerLocation, prof, dateStr) {
  const latDeg = toFiniteNumberOrNull(observerLocation?.latDeg) ?? toFiniteNumberOrNull(prof?.latDeg);
  const lonDeg = toFiniteNumberOrNull(observerLocation?.lonDeg) ?? toFiniteNumberOrNull(prof?.lonDeg);
  const ianaTz = observerLocation?.ianaTz || prof?.ianaTz || null;
  const dateOnly = typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateStr)
    ? dateStr.slice(0, 10)
    : "2026-12-18";
  const resolvedTz = lonDeg !== null ? resolveTimezoneForDate(ianaTz, dateOnly, lonDeg, "12:00:00") : null;
  const tzOffsetStr = resolvedTz?.tzOffsetStr || observerLocation?.tzOffsetStr || prof?.tzOffsetStr || "+00:00";
  return { latDeg, lonDeg, tzOffsetStr };
}

/**
 * Built-In Modular Template 1: `intro_astrology_course`
 * Complete 7-chapter (19-step) Personalized Intro to Astrology & Pathfindr App Tour.
 */
registerEpisodeTemplate("intro_astrology_course", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    dailyBrief = null,
    nowDateStr = null,
    observerLocation = null,
    catalogs = null,
  } = ctx;

  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(birthProfile || {}, catalogs);

  const rawCourse = buildPersonalizedChartAndAppTour({
    displayName,
    readingFor,
    birthProfile,
    natalChart,
    dailyBrief,
    nowDateStr,
    observerLocation,
    catalogs,
  });

  return enforceEngineLawsOnCourse(rawCourse, {
    natalChart,
    birthProfile: birthProfile || natalChart?.profile,
    readingFor,
    observerLocation,
    catalogs,
  });
});

/**
 * Built-In Modular Template 2: `cusp_explainer`
 * Bite-size personalized micro-lesson proving the engine's modularity on edge cases:
 * Detects the chart's closest real astronomical sign-boundary cusp (e.g. Elena's
 * Mars at 0°42' Pisces, Rowan's MC at 29°49' Leo, Kenji's Jupiter at 0°00' Pisces)
 * and teaches why mathematically a planet ALWAYS sits cleanly inside ONE sign —
 * never "halfway between two signs" — while honoring the threshold transition!
 */
registerEpisodeTemplate("cusp_explainer", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    nowDateStr = "2026-12-18",
    observerLocation = null,
    catalogs = null,
  } = ctx;

  const prof = birthProfile || providedChart?.profile || {
    dateStr: "1992-03-28",
    timeStr: "19:20:00",
    tzOffsetStr: "-04:00",
    latDeg: 40.6782,
    lonDeg: -73.9442,
    label: "Brooklyn, NY",
  };
  const natalChart = providedChart && providedChart.sunSign
    ? providedChart
    : computeBirthChart(prof, catalogs);
  const isNoon = Boolean(prof.timeUnknown || natalChart.timeUnknown || !natalChart.risingSign);
  const signature = computeAnonymousChartSignature(prof);
  const obsCoords = resolveObserverCoords(observerLocation, prof, nowDateStr);
  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: nowDateStr,
    latDeg: obsCoords.latDeg,
    lonDeg: obsCoords.lonDeg,
    tzOffsetStr: obsCoords.tzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const cusps = detectChartCusps(natalChart, { thresholdDeg: 1.5, timeUnknown: isNoon });
  // Pick closest real cusp if present, otherwise inspect the natal planet closest to any 30° sign boundary!
  let focusCusp = cusps[0] || null;
  if (!focusCusp) {
    const allSorted = detectChartCusps(natalChart, { thresholdDeg: 15.0, timeUnknown: isNoon });
    focusCusp = allSorted[0] || {
      body: "Sun",
      isAngle: false,
      sign: natalChart.sunSign.name,
      neighborSign: "Aries",
      side: "entering",
      degInSign: natalChart.sunSign.degInSign,
      degFormatted: formatDegArcmin(natalChart.sunSign.degInSign),
      eclLonDeg: natalChart.sunSign.eclLonDeg,
      boundaryLonDeg: Math.floor(natalChart.sunSign.eclLonDeg / 30) * 30,
      distanceToBoundaryDeg: natalChart.sunSign.degInSign,
      distanceArcmin: Math.round(natalChart.sunSign.degInSign * 60),
      cuspPairLabel: `${natalChart.sunSign.name} Gate`,
      truthStatement: `Sun sits cleanly inside ${natalChart.sunSign.name} at ${formatDegArcmin(natalChart.sunSign.degInSign)}.`,
    };
  }

  const isSelf = readingFor === "self" || !displayName;
  const poss = isSelf ? "your" : `${displayName}’s`;
  const ownerMid = isSelf ? "your" : `${displayName}’s`;
  const ownerCap = isSelf ? "Your" : `${displayName}’s`;
  const hasTightCusp = cusps.length > 0;
  const distSpoken = formatCuspDistanceSpoken(focusCusp.distanceArcmin);

  const s1Script = hasTightCusp
    ? `People born near a sign change often wonder if they are "on the cusp" — half one sign, half the next. Look at ${poss} real birth chart: ${ownerMid} ${focusCusp.body} sits at ${focusCusp.degFormatted} ${focusCusp.sign}, ${distSpoken} from the ${focusCusp.cuspPairLabel} boundary.`
    : `Ever hear someone say they are "on the cusp" between two zodiac signs? Let’s check ${poss} real sky geometry on the Pathfindr instrument. ${ownerCap} closest placement to a boundary is ${focusCusp.body} at ${focusCusp.degFormatted} ${focusCusp.sign}.`;

  const s2Script = `Here is the clean astronomical rule: every zodiac sign is an exact thirty-degree gate on the golden ecliptic circle. The moment a planet crosses zero degrees and zero arcminutes, it belongs mathematically to one definite sign — so ${poss} ${focusCusp.body} is truly in ${focusCusp.sign}, not split in half, even while sitting right beside the ${focusCusp.neighborSign} threshold.`;

  const mkBeat = (clipId, bIdx, { anchorPhrase, chalk, formula, checkpoint, spokenText }) => {
    const beat = {
      beatId: `${clipId}_b${bIdx}`,
      atFrac: bIdx === 0 ? 0.0 : 0.48,
      estSec: bIdx === 0 ? 0.0 : 9.0,
      anchorPhrase,
      chalk,
      formula,
      spokenText,
      camera: { zoom: 1.0, focus: "center", easeSec: 1.15 },
      collar: {
        mode: "dual_layer",
        phase: "birth",
        activeLayer: "birth",
        activeSign: focusCusp.sign,
        birthLabel: `◆ ${focusCusp.body.toUpperCase()} · ${focusCusp.degFormatted} ${focusCusp.sign.toUpperCase()}`,
        liveLabel: `THRESHOLD · ${focusCusp.cuspPairLabel.toUpperCase()}`,
        badge: focusCusp.cuspPairLabel.toUpperCase(),
      },
      portal: { kind: "off" },
      clockSpec: {
        mode: "birth",
        kicker: "BIRTH CUSP GATE",
        dateLabel: "BIRTH SKY",
        subLabel: `${focusCusp.body} ${focusCusp.degFormatted} ${focusCusp.sign}`,
      },
      stage: {
        mode: "cusp_gate",
        cusp: focusCusp,
        signName: focusCusp.sign,
        natalBodies: [focusCusp.body],
        veilMode: "zodiac_belt",
        dimBackground: true,
        showEclipticClock: true,
        rotateToLons: [focusCusp.eclLonDeg],
      },
      esotericDiagram: {
        kind: "cusp_arcana",
        data: { cusp: focusCusp },
      },
    };
    beat.sceneDirective = buildSceneDirectiveBeat(
      {
        beatId: beat.beatId,
        checkpoint,
        layerMode: "birth",
        camera: beat.camera,
        rotateToLons: [focusCusp.eclLonDeg],
        clutterDim: { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.35 },
        spotlight: {
          focusedNatalBodies: [focusCusp.body],
          showEclipticTrack: true,
          showZodiacWheelDivisions: true,
        },
        tropicalWedges: [
          { eclLonDeg: focusCusp.eclLonDeg, signName: focusCusp.sign, tone: "gold", alpha: 0.48, showGates: true },
        ],
        chalk,
        formula,
        spokenText,
        displayName,
      },
      truthSnapshot,
      { catalogs, displayName }
    );
    beat.mentions = buildBeatMentionLedger(beat, { title: "Cusps Decoded" }, natalChart, { timeUnknown: isNoon });
    beat.engineVersion = STORY_ENGINE_VERSION;
    return beat;
  };

  const cuspDateIso = typeof nowDateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(nowDateStr)
    ? nowDateStr.slice(0, 10)
    : "2026-12-18";
  const cuspMonthBucket = cuspDateIso.slice(0, 7);

  const step1 = {
    clipId: "cusp_m1_1",
    title: `CUSPS DECODED · ${focusCusp.cuspPairLabel.toUpperCase()}`,
    estSec: 18,
    caption: s1Script,
    narrationScript: s1Script,
    audioSource: {
      kind: "on_demand_tts",
      cacheKey: `${signature}:${cuspMonthBucket}:cusp_explainer:cusp_m1_1`,
    },
    beats: [
      mkBeat("cusp_m1_1", 0, {
        anchorPhrase: "sign change",
        chalk: `${focusCusp.cuspPairLabel}: ${focusCusp.body} at ${focusCusp.degFormatted} ${focusCusp.sign}`,
        formula: `${focusCusp.body.toUpperCase()} · ${focusCusp.degFormatted} ${focusCusp.sign.toUpperCase()}`,
        checkpoint: "chapter",
        spokenText: s1Script,
      }),
    ],
  };

  const step2 = {
    clipId: "cusp_m1_2",
    title: "THE EXACT 30° SIGN GATE",
    estSec: 18,
    caption: s2Script,
    narrationScript: s2Script,
    audioSource: {
      kind: "on_demand_tts",
      cacheKey: `${signature}:${cuspMonthBucket}:cusp_explainer:cusp_m1_2`,
    },
    beats: [
      mkBeat("cusp_m1_2", 0, {
        anchorPhrase: "thirty-degree gate",
        chalk: `Exact 0°00' Gate: ${focusCusp.body} belongs cleanly to ${focusCusp.sign} (${distSpoken} from ${focusCusp.neighborSign})`,
        formula: `0°00' BOUNDARY · ${focusCusp.sign.toUpperCase()} CONFIRMED`,
        checkpoint: "step",
        spokenText: s2Script,
      }),
    ],
  };

  const lesson = {
    id: `cusp_explainer_${signature}`,
    mode: "cusp_explainer",
    label: "MICRO-LESSON · CUSPS",
    shortTitle: "CUSPS",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: cuspDateIso,
    timeUnknown: isNoon,
    steps: [step1, step2],
  };

  verifyLessonDirectives(lesson, truthSnapshot, { displayName, catalogs });

  return {
    schemaVersion: "4.0.0",
    engineVersion: STORY_ENGINE_VERSION,
    mode: "cusp_explainer",
    readingFor,
    chartSignature: signature,
    displayName,
    dateStr: cuspDateIso,
    timeUnknown: isNoon,
    chartFacts: buildCompactChartFacts({ natalChart, birthProfile: prof, displayName, lessons: [lesson] }),
    cusps,
    focusCusp,
    lessons: [lesson],
    lessonCount: 1,
    stepCount: 2,
    estTotalSec: 36,
  };
});

/**
 * Built-In Modular Template 3: `houses_vs_constellations`
 * Owner-requested modular engine stress-test episode explaining the exact mechanical
 * distinction between:
 *   1. 88 Fixed IAU Star Constellations (Astronomy / deep-space J2000 star regions)
 *   2. 12 Equal 30° Tropical Zodiac Signs (Seasonal Earth-tilt bands from 0° Aries Equinox)
 *   3. 12 Local Horizon Houses (Earth's 24-hour spin anchored to exact birth minute & place)
 *
 * Stress-tests Locked-Rim Internal Aperture Zoom (1.0x -> 1.95x), simultaneous
 * `three_wheels_arcana` chalkboard diagrams, Law 3 precession honesty, 24h Earth-spin
 * timelapse, Noon-Chart honesty (Kenji), and all 12 StoryVerifier Laws!
 */
registerEpisodeTemplate("houses_vs_constellations", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    nowDateStr = "2026-12-18",
    observerLocation = null,
    catalogs = null,
  } = ctx;

  const prof = birthProfile || providedChart?.profile || {
    dateStr: "1994-10-14",
    timeStr: "07:35:00",
    tzOffsetStr: "-04:00",
    latDeg: 40.7128,
    lonDeg: -74.006,
    label: "New York, NY",
  };
  const natalChart = providedChart && providedChart.sunSign
    ? providedChart
    : computeBirthChart(prof, catalogs);
  const isNoon = Boolean(prof.timeUnknown || natalChart.timeUnknown || !natalChart.risingSign);
  const signature = computeAnonymousChartSignature(prof);
  const snapshotIso = typeof nowDateStr === "string" && /^\d{4}-\d{2}-\d{2}/.test(nowDateStr)
    ? nowDateStr.slice(0, 10)
    : "2026-12-18";
  const snapshotYear = toFiniteNumberOrNull(snapshotIso.slice(0, 4)) ?? 2026;
  const obsCoords = resolveObserverCoords(observerLocation, prof, snapshotIso);

  const truthSnapshot = computeVerifiedTruthSnapshot({
    birthProfile: prof,
    observationDate: snapshotIso,
    latDeg: obsCoords.latDeg,
    lonDeg: obsCoords.lonDeg,
    tzOffsetStr: obsCoords.tzOffsetStr,
    catalogs,
    majorOnly: true,
  });

  const sun = natalChart.sunSign;
  const moon = natalChart.moonSign;
  const rising = !isNoon ? natalChart.risingSign : null;
  const sunHouse = !isNoon ? toFiniteNumberOrNull(sun?.house ?? natalChart.placements?.find((p) => p.name === "Sun")?.house) : null;
  const moonHouse = !isNoon ? toFiniteNumberOrNull(moon?.house ?? natalChart.placements?.find((p) => p.name === "Moon")?.house) : null;
  const sunTruth = truthSnapshot?.natalByName?.Sun || null;
  const sunIauName = sunTruth?.astronomical?.iauName || null;
  const sunIauMatchesSign = sunIauName
    ? sunIauName.toLowerCase() === String(signToIauConstellation(sun.name) || "").toLowerCase()
    : false;

  const cleanNameHvc = String(displayName || "").trim();
  const isSelf = readingFor === "self" || !cleanNameHvc;
  const poss = isSelf ? "your" : `${cleanNameHvc}\u2019s`;
  const ownerCap = isSelf ? "Your" : `${cleanNameHvc}\u2019s`;
  const introLead = isSelf && cleanNameHvc
    ? `${cleanNameHvc}, many people wonder what separates Houses, Zodiac Signs, and Star Constellations — they are actually three separate wheels stacked over the exact same sky.`
    : `Many people wonder what separates Houses, Zodiac Signs, and Star Constellations — they are actually three separate wheels stacked over the exact same sky.`;

  const s1Script = [
    introLead,
    `Start with the outermost wheel: the eighty-eight fixed deep-space star groups mapped by astronomers, like Orion${sunIauName ? ` and ${sunIauName}` : ""}, which have uneven borders and never divide the sky into neat thirty-degree slices.`,
  ].join(" ");

  const obsLatHvc = toFiniteNumberOrNull(prof?.latDeg);
  const isSouthHemiHvc = obsLatHvc !== null && obsLatHvc < 0;
  const equinoxPhrase = isSouthHemiHvc ? "Earth’s March Equinox (Autumn Equinox in the Southern Hemisphere)" : "Earth’s March Equinox";
  const s2PrecessionClause = sunIauName && !sunIauMatchesSign
    ? `Look closely through the lens at ${poss} birth Sun at ${formatDegArcmin(sun.degInSign)} ${sun.name} and ${poss} ${moon.name} Moon: ${poss} ${sun.name} Sun sits cleanly inside the golden thirty-degree ${sun.name} seasonal band, while the real background stars glowing behind it belong to the constellation ${sunIauName} due to Earth’s slow axial wobble.`
    : `Look closely through the lens at ${poss} birth Sun at ${formatDegArcmin(sun.degInSign)} ${sun.name} and ${poss} ${moon.name} Moon: ${poss} ${sun.name} Sun sits inside the golden thirty-degree ${sun.name} seasonal band anchored to ${equinoxPhrase}, distinct from the uneven star boundaries behind it.`;
  const s2Script = [
    `The middle wheel holds the twelve equal thirty-degree seasonal Zodiac Signs, measured from zero degrees Aries at the March Equinox.`,
    s2PrecessionClause,
  ].join(" ");

  const s3LockedClause = !isNoon && rising
    ? `Lock that spin to ${poss} exact birth minute: ${rising.name} rises on the eastern horizon as House 1, placing ${poss} ${sun.name} Sun inside House ${sunHouse || 1} and ${poss} ${moon.name} Moon inside House ${moonHouse || 1}.`
    : `Because ${poss} exact birth minute is unknown, this Noon chart keeps ${poss} ${sun.name} Sun and ${moon.name} Moon grounded while the twelve local Houses stay respectfully veiled instead of guessing which sign was rising on the eastern horizon.`;
  const s3Script = [
    `Finally, the innermost wheel is the twelve local Houses: because Earth spins once every twenty-four hours, all twelve signs and fixed star constellations sweep through every local House room once each day.`,
    s3LockedClause,
  ].join(" ");

  const mkHvcBeat = (clipId, bIdx, cfg) => {
    const beat = {
      beatId: `${clipId}_b${bIdx}`,
      atFrac: cfg.atFrac,
      estSec: cfg.estSec,
      anchorPhrase: cfg.anchorPhrase,
      chalk: cfg.chalk,
      formula: cfg.formula,
      spokenText: cfg.spokenText,
      camera: {
        zoom: cfg.zoom ?? 1.0,
        focus: cfg.focus || "center",
        easeSec: cfg.easeSec ?? 1.25,
        easeCurve: "quint",
        rimLocked: true,
      },
      collar: cfg.collar,
      portal: { kind: "off" },
      clockSpec: cfg.clockSpec,
      stage: cfg.stage,
      esotericDiagram: {
        kind: "three_wheels_arcana",
        data: cfg.diagramData,
      },
    };
    beat.sceneDirective = buildSceneDirectiveBeat(
      {
        beatId: beat.beatId,
        checkpoint: cfg.checkpoint || "step",
        layerMode: cfg.layerMode || "ecliptic",
        camera: beat.camera,
        rotateToLons: cfg.rotateToLons || [],
        clutterDim: cfg.clutterDim || { dimBackgroundStars: true, veilMode: "zodiac_belt", starDimFactor: 0.34 },
        spotlight: cfg.spotlight || { showEclipticTrack: true },
        tropicalWedges: cfg.tropicalWedges || [],
        iauConstellations: cfg.iauConstellations || [],
        iauBodyRefs: cfg.iauBodyRefs || [],
        chalk: cfg.chalk,
        formula: cfg.formula,
        spokenText: cfg.spokenText,
        displayName,
      },
      truthSnapshot,
      { catalogs, displayName }
    );
    beat.mentions = buildBeatMentionLedger(beat, { title: cfg.stepTitle || "Three Wheels" }, natalChart, { timeUnknown: isNoon });
    beat.engineVersion = STORY_ENGINE_VERSION;
    return beat;
  };

  const hvcMonthBucket = snapshotIso.slice(0, 7);

  const step1 = {
    clipId: "hvc_m1_1",
    title: "THREE WHEELS · STARS VS. SIGNS VS. HOUSES",
    estSec: 24,
    caption: s1Script,
    narrationScript: s1Script,
    audioSource: {
      kind: "on_demand_tts",
      cacheKey: `${signature}:${hvcMonthBucket}:houses_vs_constellations:hvc_m1_1`,
    },
    beats: [
      mkHvcBeat("hvc_m1_1", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "three separate wheels",
        chalk: "Houses (24h Spin) · Signs (30° Seasons) · Constellations (88 Star Regions)",
        formula: "88 STARS · 12 SIGNS · 12 LOCAL HOUSES",
        spokenText: "Many people wonder what separates Houses, Zodiac Signs, and Star Constellations — they are actually three separate wheels stacked over the exact same sky.",
        zoom: 1.0,
        focus: "center",
        checkpoint: "chapter",
        layerMode: "ecliptic",
        collar: {
          mode: "dual_layer",
          phase: "birth",
          activeLayer: "birth",
          birthLabel: "\u25C6 THREE WHEELS · 88 STARS · 12 SIGNS · 12 HOUSES",
          badge: "THREE CELESTIAL WHEELS",
        },
        clockSpec: { mode: "live", kicker: "SKY OVERVIEW", dateLabel: formatJdUpper(dateToJdUtcSafe(snapshotIso)), subLabel: "Three Stacked Reference Wheels" },
        stage: { mode: "ecliptic", showEclipticClock: true, showZodiacWheelDivisions: true, veilMode: "zodiac_belt", dimBackground: true },
        spotlight: { showEclipticTrack: true, showZodiacWheelDivisions: true },
        diagramData: { activeRing: "all", title: "Three Stacked Wheels", subtitle: "Stars · Signs · Local Houses" },
      }),
      mkHvcBeat("hvc_m1_1", 1, {
        atFrac: 0.48,
        estSec: 11.5,
        anchorPhrase: "deep-space star groups",
        chalk: `WHEEL 1 · 88 Fixed IAU Constellations (Astronomy: Orion${sunIauName ? ` & ${sunIauName}` : ""})`,
        formula: "WHEEL 1 · 88 IAU STAR CONSTELLATIONS (FIXED DEEP SPACE)",
        spokenText: `Start with the outermost wheel: the eighty-eight fixed deep-space star groups mapped by astronomers, like Orion${sunIauName ? ` and ${sunIauName}` : ""}.`,
        zoom: 1.65,
        focus: sunIauName ? `constellation:${sunIauName}` : "center",
        checkpoint: "step",
        layerMode: "live",
        collar: { mode: "precession_dial", phase: "stars", year: snapshotYear, badge: "WHEEL 1 · 88 IAU CONSTELLATIONS" },
        clockSpec: { mode: "live", kicker: "ASTRONOMY · J2000", dateLabel: formatJdUpper(dateToJdUtcSafe(snapshotIso)), subLabel: "Fixed Deep-Space Star Regions" },
        stage: { mode: "live", veilMode: "spotlight", dimBackground: true, highlightConstellations: sunIauName ? [sunIauName, "Orion"] : ["Orion"] },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.38 },
        iauConstellations: sunIauName ? [sunIauName, "Orion"] : ["Orion"],
        diagramData: { activeRing: "constellations", title: "88 IAU Constellations", subtitle: "Unequal Deep-Space Star Groups" },
      }),
    ],
  };

  const step2 = {
    clipId: "hvc_m1_2",
    title: "WHEEL 2 · SEASONAL SIGNS VS. REAL STARS",
    estSec: 24,
    caption: s2Script,
    narrationScript: s2Script,
    audioSource: {
      kind: "on_demand_tts",
      cacheKey: `${signature}:${hvcMonthBucket}:houses_vs_constellations:hvc_m1_2`,
    },
    beats: [
      mkHvcBeat("hvc_m1_2", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "twelve equal thirty-degree",
        chalk: isSouthHemiHvc
          ? "WHEEL 2 · 12 Equal 30° Tropical Zodiac Signs anchored at 0° Aries (March Equinox · Southern Autumn)"
          : "WHEEL 2 · 12 Equal 30° Tropical Zodiac Signs anchored at 0° Aries (March Equinox)",
        formula: "WHEEL 2 · 12 × 30° SEASONAL ZODIAC BANDS",
        spokenText: "The middle wheel holds the twelve equal thirty-degree seasonal Zodiac Signs, measured from zero degrees Aries at the March Equinox.",
        zoom: 1.0,
        focus: "center",
        checkpoint: "step",
        layerMode: "precession",
        collar: { mode: "precession_dial", phase: "equinox", year: snapshotYear, badge: "WHEEL 2 · 12 × 30° TROPICAL SIGNS" },
        clockSpec: { mode: "precession", endYear: snapshotYear, kicker: "SEASONAL EQUINOX", dateLabel: `${snapshotYear} CE · 0° ♈`, subLabel: "12 Equal 30° Zodiac Bands" },
        stage: { mode: "precession", timeTravel: false, showEclipticClock: true, showZodiacWheelDivisions: true, veilMode: "zodiac_belt", dimBackground: true },
        spotlight: { showEclipticTrack: true, showZodiacWheelDivisions: true },
        tropicalWedges: [{ eclLonDeg: 15, signName: "Aries", tone: "gold", alpha: 0.45 }],
        diagramData: { activeRing: "signs", title: "12 Tropical Signs", subtitle: "Exact 30° Seasonal Ecliptic Bands" },
      }),
      mkHvcBeat("hvc_m1_2", 1, {
        atFrac: 0.46,
        estSec: 11.0,
        anchorPhrase: "birth Sun",
        chalk: `${ownerCap} Sun: Golden 30° ${sun.name} Sign${sunIauName ? ` over IAU ${sunIauName} stars` : ""}`,
        formula: `BIRTH ☉ · ${formatDegArcmin(sun.degInSign)} ${sun.name.toUpperCase()}${sunIauName ? ` · IAU ${sunIauName.toUpperCase()}` : ""}`,
        spokenText: s2PrecessionClause,
        zoom: 1.95,
        focus: "natal:Sun",
        checkpoint: "midpoint",
        layerMode: "birth",
        rotateToLons: [sun.eclLonDeg],
        collar: { mode: "degree_tracker", activeBody: "Sun", activeSign: sun.name, signName: sun.name, eclLonDeg: sun.eclLonDeg, degEcl: sun.eclLonDeg, badge: `${sun.name.toUpperCase()} SIGN ↔ REAL STARS` },
        clockSpec: { mode: "birth", kicker: "PRECESSION SPLIT", dateLabel: "BIRTH SKY", subLabel: `${sun.name} 30° Band${sunIauName ? ` vs IAU ${sunIauName}` : ""}` },
        stage: { mode: "birth", revealStage: 1, natalAlpha: 1.0, natalBodies: ["Sun"], rotateToLons: [sun.eclLonDeg], showEclipticClock: true, veilMode: "spotlight", dimBackground: true },
        clutterDim: { dimBackgroundStars: true, veilMode: "spotlight", starDimFactor: 0.34 },
        spotlight: { focusedNatalBodies: ["Sun"], focusedNatalLabel: "Natal Sun", showEclipticTrack: true },
        tropicalWedges: [{ eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.50 }],
        iauConstellations: sunIauName ? [sunIauName] : [],
        iauBodyRefs: [{ body: "Sun", isNatal: true }],
        diagramData: { activeRing: "precession_split", tropicalSign: sun.name, iauName: sunIauName || "Background Stars", title: "Sign Band vs. Star Group", subtitle: "~24° Axial Precession Offset" },
      }),
    ],
  };

  const step3 = {
    clipId: "hvc_m1_3",
    title: "WHEEL 3 · EARTH’S 24-HOUR SPIN (12 HOUSES)",
    estSec: 24,
    caption: s3Script,
    narrationScript: s3Script,
    audioSource: {
      kind: "on_demand_tts",
      cacheKey: `${signature}:${hvcMonthBucket}:houses_vs_constellations:hvc_m1_3`,
    },
    beats: [
      mkHvcBeat("hvc_m1_3", 0, {
        atFrac: 0.0,
        estSec: 0.0,
        anchorPhrase: "Earth spins once",
        chalk: "WHEEL 3 · 12 Local Houses: All 12 signs & star groups sweep through all 12 rooms daily",
        formula: "24H EARTH SPIN · 12 LOCAL HORIZON ROOMS",
        spokenText: "Finally, the innermost wheel is the twelve local Houses: because Earth spins once every twenty-four hours, all twelve signs and fixed star constellations sweep through every local House room once each day.",
        zoom: 1.0,
        focus: "center",
        checkpoint: "step",
        layerMode: isNoon ? "ecliptic" : "houses",
        collar: isNoon
          ? { mode: "degree_tracker", activeBody: "Sun", activeSign: sun.name, signName: sun.name, eclLonDeg: sun.eclLonDeg, degEcl: sun.eclLonDeg, timeUnknown: true, badge: "WHEEL 3 · 24H EARTH SPIN" }
          : { mode: "houses_dial", rotating: true, timeUnknown: false, latDeg: toFiniteNumberOrNull(prof.latDeg), badge: "WHEEL 3 · 24H EARTH SPIN" },
        clockSpec: { mode: "earth_spin_24h", kicker: "24H EARTH SPIN", subLabel: "12 Signs Pass Every House Daily" },
        stage: { mode: isNoon ? "ecliptic" : "houses", earthSpinTimelapse24h: true, showEclipticClock: true, veilMode: "zodiac_belt", dimBackground: true },
        spotlight: { showEclipticTrack: true, showZodiacWheelDivisions: true },
        diagramData: { activeRing: "houses_spin", isNoon, title: "24-Hour Earth Spin", subtitle: "Local Horizon Defines the 12 Houses" },
      }),
      mkHvcBeat("hvc_m1_3", 1, !isNoon && rising ? {
        atFrac: 0.45,
        estSec: 10.8,
        anchorPhrase: "exact birth minute",
        chalk: `${ownerCap} Birth Minute: ${rising.name} Rising (East) locks ${sun.name} Sun in House ${sunHouse || 1}`,
        formula: `ASC ${rising.name.toUpperCase()} · ☉ ${sun.name.toUpperCase()} IN HOUSE ${sunHouse || 1}`,
        spokenText: s3LockedClause,
        zoom: 1.45,
        focus: "natal:Sun",
        checkpoint: "step",
        layerMode: "houses",
        rotateToLons: [rising.eclLonDeg],
        collar: { mode: "houses_dial", activeHouse: sunHouse || 1, rotating: false, timeUnknown: false, latDeg: toFiniteNumberOrNull(prof.latDeg), badge: `${rising.name.toUpperCase()} RISING · HOUSE ${sunHouse || 1}` },
        clockSpec: { mode: "birth", kicker: "BIRTH HORIZON LOCKED", dateLabel: "BIRTH SKY", subLabel: `${rising.name} Rising · House ${sunHouse || 1}` },
        stage: { mode: "houses", risingOnEast: true, activeHouse: sunHouse || 1, natalBodies: ["Sun", "Rising"], rotateToLons: [rising.eclLonDeg], veilMode: "zodiac_belt", dimBackground: true },
        spotlight: { activeHouse: sunHouse || 1, focusedNatalBodies: ["Sun", "Rising"], houseHighlightBodies: ["Sun"], showEclipticTrack: true },
        tropicalWedges: [
          { eclLonDeg: rising.eclLonDeg, signName: rising.name, tone: "gold", alpha: 0.42 },
          { eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.48 },
        ],
        diagramData: { activeRing: "houses_locked", activeHouse: sunHouse || 1, isNoon: false, title: `Locked House ${sunHouse || 1}`, subtitle: `${rising.name} Rising on East Horizon` },
      } : {
        atFrac: 0.45,
        estSec: 10.8,
        anchorPhrase: "exact birth minute",
        chalk: "Noon Chart Honesty: Without an exact birth minute, local Houses stay veiled",
        formula: "NOON CHART · BIRTH SUN & SIGNS VERIFIED · HOUSES VEILED",
        spokenText: s3LockedClause,
        zoom: 1.35,
        focus: "natal:Sun",
        checkpoint: "step",
        layerMode: "birth",
        rotateToLons: [sun.eclLonDeg],
        collar: { mode: "degree_tracker", activeBody: "Sun", activeSign: sun.name, signName: sun.name, eclLonDeg: sun.eclLonDeg, degEcl: sun.eclLonDeg, timeUnknown: true, badge: "NOON CHART · HOUSES REQUIRE BIRTH MINUTE" },
        clockSpec: { mode: "birth", kicker: "NOON CHART HONESTY", dateLabel: "BIRTH SKY", subLabel: "Houses Veiled (Time Unknown)" },
        stage: { mode: "birth", revealStage: 1, natalBodies: ["Sun"], rotateToLons: [sun.eclLonDeg], veilMode: "zodiac_belt", dimBackground: true },
        spotlight: { focusedNatalBodies: ["Sun"], showEclipticTrack: true },
        tropicalWedges: [{ eclLonDeg: sun.eclLonDeg, signName: sun.name, tone: "gold", alpha: 0.48 }],
        diagramData: { activeRing: "houses_locked", isNoon: true, title: "Noon Chart Honesty", subtitle: "Add Birth Minute to Unlock Houses" },
      }),
    ],
  };

  const lesson = {
    id: `houses_vs_constellations_${signature}`,
    mode: "houses_vs_constellations",
    label: "MICRO-LESSON · THREE WHEELS",
    shortTitle: "HOUSES VS. STARS",
    kind: "natal_transits",
    personalized: true,
    chartSignature: signature,
    dateStr: snapshotIso,
    timeUnknown: isNoon,
    steps: [step1, step2, step3],
  };

  verifyLessonDirectives(lesson, truthSnapshot, { displayName, catalogs });

  return enforceEngineLawsOnCourse({
    schemaVersion: "4.0.0",
    engineVersion: STORY_ENGINE_VERSION,
    mode: "houses_vs_constellations",
    readingFor,
    chartSignature: signature,
    displayName,
    dateStr: snapshotIso,
    timeUnknown: isNoon,
    chartFacts: buildCompactChartFacts({ natalChart, birthProfile: prof, displayName, lessons: [lesson] }),
    lessons: [lesson],
    lessonCount: 1,
    stepCount: 3,
    estTotalSec: 72,
  }, { natalChart, birthProfile: prof, readingFor, truthSnapshot, observerLocation, catalogs });
});

registerEpisodeTemplate(FIRST_SKY_TEMPLATE_ID, (ctx = {}) =>
  buildFirstSkyInteractiveEpisode(ctx, { enforceLawsFn: enforceEngineLawsOnCourse })
);

function buildCompactChartFacts({ natalChart, birthProfile, displayName = "", lessons = [] }) {
  const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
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
  const MAJOR_ASPECT_LOWER = new Set(["conjunction", "sextile", "square", "trine", "opposition"]);
  const verifiedDates = [];
  for (const l of lessons) {
    for (const s of l.steps || []) {
      for (const b of s.beats || []) {
        if (b?.realDate?.iso && b?.realDate?.liveBody) {
          const aspectName = typeof b.realDate.aspectName === "string" && b.realDate.aspectName.trim()
            ? b.realDate.aspectName.trim()
            : null;
          const aspectLower = aspectName ? aspectName.toLowerCase() : "";
          const isStationEvent = Boolean(
            b.realDate.isStationEvent === true ||
            !aspectName ||
            !MAJOR_ASPECT_LOWER.has(aspectLower)
          );
          const orbDeg = toFiniteNumberOrNull(b.sceneDirective?.aspectBeam?.orbDeg ?? b.realDate.orbDeg);
          const angleDeg = toFiniteNumberOrNull(b.sceneDirective?.aspectBeam?.angleDeg ?? b.realDate.aspectAngle);
          verifiedDates.push({
            isoDate: String(b.realDate.iso).slice(0, 10),
            transitPlanet: b.realDate.liveBody,
            natalBodyName: b.sceneDirective?.aspectBeam?.toNatalBody || null,
            aspectName,
            angleDeg,
            orbDeg,
            isExactPeak: Boolean(b.realDate.isExactPeak === true),
            isStationEvent,
          });
        }
      }
    }
  }
  const sunDegVal = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
  const moonDegVal = toFiniteNumberOrNull(natalChart?.moonSign?.degInSign);
  const risingDegVal = !isNoon ? toFiniteNumberOrNull(natalChart?.risingSign?.degInSign) : null;
  return {
    displayName: String(displayName || "").trim(),
    sunSign: natalChart?.sunSign?.name || "Aries",
    sunDeg: sunDegVal !== null ? `${Math.floor(sunDegVal)}\u00b0` : null,
    sunIauHost: natalChart?.sunSign?.iauHostName || null,
    moonSign: natalChart?.moonSign?.name || "Taurus",
    moonDeg: moonDegVal !== null ? `${Math.floor(moonDegVal)}\u00b0` : null,
    moonIauHost: natalChart?.moonSign?.iauHostName || null,
    risingSign: isNoon ? null : (natalChart?.risingSign?.name || null),
    risingDeg: risingDegVal !== null ? `${Math.floor(risingDegVal)}\u00b0` : null,
    timeUnknown: isNoon,
    elementTally,
    verifiedDates,
  };
}

function wrapLedaLessonAsEpisode(
  lesson,
  { mode, displayName = "", readingFor = "other", birthProfile, natalChart, observerLocation = null, catalogs = null }
) {
  const estTotalSec = Math.round((lesson.steps || []).reduce((acc, s) => acc + (toFiniteNumberOrNull(s.estSec) ?? 0), 0));
  const rawCourse = {
    schemaVersion: "4.0.0",
    engineVersion: STORY_ENGINE_VERSION,
    mode,
    readingFor,
    chartSignature: lesson.chartSignature,
    displayName: String(displayName || "").trim(),
    dateStr: lesson.dateStr,
    timeUnknown: Boolean(lesson.timeUnknown),
    headlineTransit: lesson.headlineTransit || null,
    chartFacts: lesson.chartFacts || buildCompactChartFacts({ natalChart, birthProfile, displayName, lessons: [lesson] }),
    lessons: [lesson],
    lessonCount: 1,
    stepCount: (lesson.steps || []).length,
    estTotalSec,
  };
  return enforceEngineLawsOnCourse(rawCourse, {
    natalChart,
    birthProfile: birthProfile || natalChart?.profile,
    readingFor,
    observerLocation,
    catalogs,
  });
}

registerEpisodeTemplate("daily_leda", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    dailyBrief = null,
    personalReading = null,
    nowDateStr = null,
    observerLocation = null,
    catalogs = null,
  } = ctx;
  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(birthProfile || {}, catalogs);
  const lesson = buildDailyLedaLesson({
    birthProfile,
    natalChart,
    dailyBrief,
    personalReading,
    nowDateStr,
    observerLocation,
    displayName,
    catalogs,
  });
  return wrapLedaLessonAsEpisode(lesson, {
    mode: "daily_leda",
    displayName,
    readingFor,
    birthProfile,
    natalChart,
  });
});

registerEpisodeTemplate("monthly_leda", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    outlook = null,
    nowDateStr = null,
    observerLocation = null,
    catalogs = null,
  } = ctx;
  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(birthProfile || {}, catalogs);
  const lesson = buildMonthlyLedaLesson({
    birthProfile,
    natalChart,
    outlook,
    nowDateStr,
    observerLocation,
    displayName,
    catalogs,
  });
  return wrapLedaLessonAsEpisode(lesson, {
    mode: "monthly_leda",
    displayName,
    readingFor,
    birthProfile,
    natalChart,
  });
});

registerEpisodeTemplate("natal_intro", (ctx = {}) => {
  const {
    displayName = "",
    readingFor = "other",
    birthProfile = null,
    natalChart: providedChart = null,
    nowDateStr = null,
    observerLocation = null,
    catalogs = null,
  } = ctx;
  const natalChart = providedChart && providedChart.sunSign && providedChart.moonSign
    ? providedChart
    : computeBirthChart(birthProfile || {}, catalogs);
  const lesson = buildNatalIntroLesson({
    birthProfile,
    natalChart,
    nowDateStr,
    observerLocation,
    displayName,
    catalogs,
  });
  return wrapLedaLessonAsEpisode(lesson, {
    mode: "natal_intro",
    displayName,
    readingFor,
    birthProfile,
    natalChart,
  });
});

function dateToJdUtcSafe(isoDateStr) {
  const ms = Date.parse(`${String(isoDateStr || "2026-12-18").slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(ms) ? (ms / 86400000.0 + 2440587.5) : 2461393.0;
}

/**
 * Compile any registered modular episode or course by template ID.
 */
export function compileEpisode(templateId, context = {}) {
  const builder = _episodeTemplates.get(templateId);
  if (!builder) {
    throw new Error(`Unknown StoryEngine template "${templateId}". Registered: ${listEpisodeTemplates().join(", ")}`);
  }
  return builder(context);
}

/**
 * Convenience entry point for the flagship 7-chapter Personalized Intro Course.
 */
export function compileGuidedCourse(context = {}) {
  return compileEpisode("intro_astrology_course", context);
}
