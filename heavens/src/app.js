/**
 * Map of the Heavens — Illuminated Esoteric Tarot Folio & Interactive Sky Controller
 * ==================================================================================
 * Primary Default View:
 *   - 16x20 Engraved Celestial Poster Plate (`frame = "plate"`) in Nocturne Foil
 *     (`AHSOKA_HOLO`), Zenith orthographic camera, rock-steady labels.
 *   - Fine-lettered engraved NATAL CHART cartouche directly on the 16x20 poster plate
 *     between bottom-left `STARS VISIBLE` and bottom-right Location/LST Colophon.
 *   - Illuminated Tarot Left & Right Margin Folios strictly OUTSIDE the poster neatline
 *     with inline gutter expansion (zero shrouding over the poster!) and standalone
 *     `@media print` WebGL snapshot support.
 */

import { ENTITY_SLOTS, MAUI_BENCHMARK, SHEET } from "./contracts.js";
import { ASPECT_EXPLAINERS } from "./data/astrology-primer.js";
import { getDailyIconicSkyLocation } from "./data/iconic-skies.js";
import {
  CONSENSUS_SIGNS,
  buildSkyFormulaBreakdown,
  computeAspectDirectionality,
} from "./data/astro-consensus-matrix.js";
import {
  UI_LEXICON,
  describeNatalAspect,
  formatPosterNatalCopy,
} from "./data/esoteric-lexicon.js";
import { loadCatalogs } from "./ephemeris/catalog-loader.js";
import {
  buildPrecessionNutationMatrix,
  classifyLunarPhase,
  computeBodyEclipticLonDeg,
  computeDeltaTSec,
  computeSkyState,
  computeSolarSystem,
  computeTimeState,
  eclipticLonLatToJ2000Vec,
  meanObliquityDeg,
  trueObliquityDeg,
} from "./ephemeris/ephemeris.js";
import {
  computeEclipticDeltaDeg,
  evaluateCompassAnchor,
  evaluateCompassMeasurement,
  findCompassAspectForDelta,
  findIauConstellationForJ2000Vec,
  isAstrologicalTarget,
  isConstellationTarget,
  j2000VecToEquatorial,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "./ephemeris/compass-engine.js";
import { computeVerifiedTruthSnapshot } from "./ephemeris/truth-engine.js";
import * as astrologyApi from "./ephemeris/astrology.js";
import {
  DEFAULT_BIRTH_PROFILE,
  SHOWCASE_PERSONAS,
  OUTLOOK_RANGES,
  ZODIAC_SIGNS,
  computeBirthChart,
  computeDailyNatalBrief,
  sampleMultiplePlanetTransitPaths,
  samplePlanetTransitPath,
  scanOutlookAlerts,
} from "./ephemeris/astrology.js";
import { createLayoutRenderer } from "./layout/layout-renderer.js";
import { createHeavensEngine } from "./render/engine.js";
import { createSkySightController } from "./sky-sight/controller.js";
import {
  ROMAN_NUMERALS,
  createConstellationInspector,
  extractTargetDetail,
} from "./ui/constellation-inspector.js";
import {
  svgBodyGlyph,
  svgSkyVeilGlyph,
  svgTempoAstrolabe,
  svgUiGlyph,
} from "./ui/esoteric-glyphs.js";
import {
  createSoundEngine,
  spawnTapRipple,
} from "./ui/sound-engine.js";
import {
  ACTION_TYPES,
  createHeavensStateBus,
} from "./ui/state-bus.js";
import {
  PLANET_CANONICAL_GLYPHS,
  renderInstrumentClockHtml,
  renderNatalMagicSquareHtml,
  resolvePlanetHex,
} from "./ui/magic-square.js";
import {
  compileEpisode,
  compileGuidedCourse,
  listEpisodeTemplates,
} from "./engine/story-engine.js";
import { evaluateEngineFrame } from "./engine/frame-evaluator.js";
import { renderEsotericTarotPlateHtml } from "./engine/esoteric-tarot-diagrams.js";
import { verifyCompiledStoryEndToEnd } from "./engine/story-verifier.js";
import { createStearnsMargins } from "./ui/stearns-margins.js";
import { createDesktopInstruments } from "./ui/desktop-instruments.js";
import { createMobileInstruments } from "./ui/mobile-instruments.js";
import { createNatalWheelController } from "./ui/natal-wheel-view.js";
import {
  TEXT_SCALE_PRESETS,
  resolveTextScalePreset,
  createTextScaleController,
} from "./ui/text-scale.js";
import {
  attachWorldLocationPicker,
  buildLocationProfile,
  getIanaOffsetMinAtUtc,
  resolveTimezoneForDate,
  findOfflineNearestCityProfile,
  reverseGeocodeLocation,
  searchWorldwideLocations,
} from "./ui/world-location-picker.js";
import {
  createDuneShowingController,
  formatDuneShowtimePill,
  parseDuneShowingFromUrl,
} from "./ui/dune-showing.js";
import {
  attachCelestialDatePicker,
  attachCelestialTimePicker,
} from "./ui/celestial-date-picker.js";
import {
  createEntitlementController,
  createPwaController,
  getMaxSavedBirthCharts,
  isNativeCapacitor,
  isNativeIOS,
} from "./ui/entitlements.js";
import { createHeavensCommerceStudio } from "./ui/commerce-studio.js";
import { createHeavensAccountDrawer } from "./ui/account-drawer.js";
import {
  captureInviteCodeFromLocation,
  clearPendingGuestBirthProfile,
  consumePendingBirthAfterAuth,
  consumePendingGuestBirthProfile,
  createHeavensMembershipVeils,
  peekPendingGuestBirthProfile,
  stashPendingGuestBirthProfile,
} from "./ui/membership-veils.js";
import {
  renderGuidedDivider,
  renderGuidedMiniDiagram,
  renderLegendIcon,
} from "./ui/guided-tour-board.js";

const GUIDED_FINALE_COPY = Object.freeze({
  kicker: "PERSONAL BRIEFING COMPLETE",
  title: "YOUR LIVE SKY IS READY",
  caption: "Your guided Leda sky briefing is complete. Tap any planet, constellation, or active transit below to keep exploring your live chart.",
});
import {
  applyApertureClip,
  createGuidedCameraController,
  isClientPointOutsideAperture,
} from "./ui/guided-camera.js";
import {
  COLLAR_DISC_R,
  COLLAR_VIEWBOX_SIZE,
  renderExteriorInstrumentCollar,
  renderInCircleMechanicalPortal,
} from "./ui/guided-instrument-collar.js";
import { initHeavensAnalytics, trackHeavensEvent } from "./ui/analytics.js";
import {
  SAVED_CLIENTS_STORAGE_KEY,
  clearAllSavedBirthCharts,
  clearLocalBirthProfile,
  createOnboardingTourController,
  deleteSavedBirthChart,
  loadLocalBirthProfile,
  loadSavedBirthCharts,
  saveLocalBirthProfile,
  shouldAutoLaunchOnboarding,
  upsertSavedBirthChart,
} from "./ui/onboarding-tour.js";
import {
  LEDA_SESSION_MODES,
  createPersonalizedLedaAdapter,
} from "./ui/leda-personalization.js";
import {
  buildPersonalizedChartAndAppTour,
  applyAlignedBeatsToStep,
} from "./ui/personal-guide-compiler.js";
import {
  createPersonalGuideClient,
  resolveHeavensApiUrl,
} from "./ui/personal-guide-client.js";
import { createCalendarJournalController } from "./ui/calendar-journal.js";
import { parseDateStrParts } from "./ephemeris/solar-lunar-calendar.js";

const MAX_ATLAS_STACK = 10;
const SIDEREAL_DRIFT_DEG_PER_SOLAR_DAY = 0.98564736629;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ALL_PLANET_IDS = [
  ENTITY_SLOTS.PLANET_IDS.Moon,
  ENTITY_SLOTS.PLANET_IDS.Mercury,
  ENTITY_SLOTS.PLANET_IDS.Venus,
  ENTITY_SLOTS.PLANET_IDS.Mars,
  ENTITY_SLOTS.PLANET_IDS.Jupiter,
  ENTITY_SLOTS.PLANET_IDS.Saturn,
];

const SPEED_STEPS = [
  { mult: 0.5,  label: "0.5\u00d7" },
  { mult: 1.0,  label: "1\u00d7"   },
  { mult: 2.0,  label: "2\u00d7"   },
  { mult: 4.0,  label: "4\u00d7"   },
  { mult: 8.0,  label: "8\u00d7"   },
  { mult: 16.0, label: "16\u00d7"  },
];

const SKY_VEIL_ORDER = ["figures", "veiled", "stars", "planets", "focus"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function format12HourHm(hour24, minute) {
  const h = ((Number(hour24) % 24) + 24) % 24;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(minute)} ${suffix}`;
}

function computeLiveLocalClock(ianaTz, lonDeg = 0) {
  const now = new Date();
  let yyyy = now.getUTCFullYear();
  let mm = now.getUTCMonth() + 1;
  let dd = now.getUTCDate();
  let hh = now.getUTCHours();
  let mi = now.getUTCMinutes();
  let ss = now.getUTCSeconds();

  let usedIntl = false;
  if (ianaTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: ianaTz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      });
      const parts = Object.fromEntries(
        fmt.formatToParts(now).map((p) => [p.type, p.value])
      );
      if (parts.year && parts.month && parts.day) {
        yyyy = Number(parts.year);
        mm = Number(parts.month);
        dd = Number(parts.day);
        hh = Number(parts.hour ?? 0) % 24;
        mi = Number(parts.minute ?? 0);
        ss = Number(parts.second ?? 0);
        usedIntl = true;
      }
    } catch {
      usedIntl = false;
    }
  }

  if (!usedIntl) {
    const approxOffMin = Math.round(lonDeg / 15) * 60;
    const shifted = new Date(now.getTime() + approxOffMin * 60000);
    yyyy = shifted.getUTCFullYear();
    mm = shifted.getUTCMonth() + 1;
    dd = shifted.getUTCDate();
    hh = shifted.getUTCHours();
    mi = shifted.getUTCMinutes();
    ss = shifted.getUTCSeconds();
  }

  const dateStr = `${yyyy}-${pad2(mm)}-${pad2(dd)}`;
  const timeStr = `${pad2(hh)}:${pad2(mi)}:${pad2(ss)}`;
  const minuteOfDay = Math.max(0, Math.min(1439.5, hh * 60 + mi + ss / 60));
  const tz = resolveTimezoneForDate(ianaTz, dateStr, lonDeg, timeStr);
  return {
    dateStr,
    minuteOfDay,
    tzOffsetStr: tz.tzOffsetStr,
    tzLabel: tz.tzLabel,
  };
}

function jdUtcToLocalParts(jdUtc, tzOffsetMin) {
  const localMs = (jdUtc - 2440587.5) * 86400000.0 + tzOffsetMin * 60000.0;
  const d = new Date(localMs);
  const yyyy = d.getUTCFullYear();
  const mm = pad2(d.getUTCMonth() + 1);
  const dd = pad2(d.getUTCDate());
  const hhNum = d.getUTCHours();
  const miNum = d.getUTCMinutes();
  const hh = pad2(hhNum);
  const mi = pad2(miNum);
  const ss = pad2(d.getUTCSeconds());
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${hh}:${mi}:${ss}`,
    displayHm: `${hh}:${mi}`,
    display12h: format12HourHm(hhNum, miNum),
    displayDate: `${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}, ${yyyy}`,
  };
}

function resolveDynamicTzAtJd(profile, baseTime, jdUtc) {
  const fallbackOffMin = toFiniteNumberOrNull(baseTime?.tzOffsetMin) ?? 0;
  const fallbackOffStr = profile?.tzOffsetStr || "+00:00";
  const fallbackLabel = profile?.tzLabel || "UTC";
  const ianaTz = profile?.ianaTz;
  if (!ianaTz || !Number.isFinite(jdUtc)) {
    return { tzOffsetMin: fallbackOffMin, tzOffsetStr: fallbackOffStr, tzLabel: fallbackLabel };
  }
  const utcDate = new Date((jdUtc - 2440587.5) * 86400000.0);
  const exactOffMin = getIanaOffsetMinAtUtc(ianaTz, utcDate);
  if (exactOffMin === null || exactOffMin === fallbackOffMin) {
    return { tzOffsetMin: fallbackOffMin, tzOffsetStr: fallbackOffStr, tzLabel: fallbackLabel };
  }
  const sign = exactOffMin < 0 ? "-" : "+";
  const absM = Math.abs(Math.round(exactOffMin));
  const tzOffsetStr = `${sign}${pad2(Math.floor(absM / 60))}:${pad2(absM % 60)}`;
  let tzLabel = fallbackLabel;
  try {
    const shortFmt = new Intl.DateTimeFormat("en-US", {
      timeZone: ianaTz,
      timeZoneName: "short",
    });
    const lbl = shortFmt.formatToParts(utcDate).find((p) => p.type === "timeZoneName")?.value || "";
    if (lbl && !lbl.startsWith("GMT")) {
      tzLabel = lbl;
    } else {
      tzLabel = tzOffsetStr === "+00:00" ? "UTC" : `UTC${tzOffsetStr.replace(":00", "")}`;
    }
  } catch {
    tzLabel = fallbackLabel;
  }
  return { tzOffsetMin: exactOffMin, tzOffsetStr, tzLabel };
}

function formatBirthPlateDate(dateStr) {
  const [y, m, d] = String(dateStr || "1994-10-14").split("-").map(Number);
  const mon = MONTHS_SHORT[Math.max(0, Math.min(11, (m || 1) - 1))] || "Oct";
  return `${mon.toUpperCase()} ${d || 1}, ${y || 2000}`;
}

let cachedTonightPlateKey = "";
let cachedTonightPlateSummary = null;

function formatSignedDmsCompact(deg, posHem, negHem) {
  const safeDeg = toFiniteNumberOrNull(deg);
  if (safeDeg === null) return "\u2014";
  const hem = safeDeg >= 0 ? posHem : negHem;
  const abs = Math.abs(safeDeg);
  const totalMin = Math.round(abs * 60);
  const d = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${d}\u00b0${String(m).padStart(2, "0")}' ${hem}`;
}

function signForLonDeg(lonDeg) {
  const safeLon = toFiniteNumberOrNull(lonDeg);
  if (safeLon === null) return null;
  const norm = ((safeLon % 360) + 360) % 360;
  const idx = Math.floor(norm / 30) % 12;
  const deg = Math.floor(norm - idx * 30);
  const meta = ZODIAC_SIGNS[idx] || { name: "Aries", element: "Fire" };
  return { name: meta.name, element: meta.element || "Fire", deg };
}

function moonPhaseNameFromState(moonBody) {
  if (!moonBody) return "Lunar Phase";
  const pctRaw = toFiniteNumberOrNull(moonBody.phasePct);
  const fracRaw = toFiniteNumberOrNull(moonBody.phaseFrac);
  const effFrac = fracRaw !== null ? fracRaw : (pctRaw !== null ? pctRaw / 100.0 : null);
  if (effFrac === null) return "Lunar Phase";
  const waxing = (moonBody.phaseWaxing ?? moonBody.waxing ?? moonBody.isWaxing) !== false;
  const phaseLabel = classifyLunarPhase(effFrac, waxing);
  if (!phaseLabel) return "Lunar Phase";
  if (phaseLabel === "New Moon" || phaseLabel === "Full Moon") return phaseLabel;
  const pct = Math.round(pctRaw !== null ? pctRaw : effFrac * 100.0);
  return `${phaseLabel} ${pct}%`;
}

function buildPlateTonightSummary(skyState, profile) {
  if (!skyState || !Array.isArray(skyState.planets)) return null;
  const dateStr = skyState.dateStr || "2026-12-15";
  const rawTimeStr = String(skyState.timeStr || "00:00:00");
  const tMatch = /^(\d{1,2}):(\d{2})/.exec(rawTimeStr);
  const timeBucket = tMatch
    ? `${pad2(parseInt(tMatch[1], 10))}:${Math.floor(parseInt(tMatch[2], 10) / 10)}0`
    : "00:00";
  const locShort = String(profile?.titleLocation || profile?.locationName || "LOCAL SKY").toUpperCase();
  const latDeg = toFiniteNumberOrNull(profile?.latDeg ?? skyState.latDeg) ?? MAUI_BENCHMARK.latDeg;
  const lonDeg = toFiniteNumberOrNull(profile?.lonDeg ?? skyState.lonDeg) ?? MAUI_BENCHMARK.lonDeg;
  const cacheKey = `${dateStr}|${timeBucket}|${locShort}|${latDeg.toFixed(2)}|${lonDeg.toFixed(2)}`;
  if (cacheKey === cachedTonightPlateKey && cachedTonightPlateSummary) {
    return cachedTonightPlateSummary;
  }

  const byName = new Map();
  for (const p of skyState.planets) {
    if (p?.name) byName.set(p.name, p);
  }
  const sun = byName.get("Sun");
  const moon = byName.get("Moon");
  const sunZ = signForLonDeg(sun?.eclLonDeg);
  const moonZ = signForLonDeg(moon?.eclLonDeg);
  const phaseTxt = moonPhaseNameFromState(moon);

  const fmtBody = (glyph, name) => {
    const b = byName.get(name);
    const lon = toFiniteNumberOrNull(b?.eclLonDeg);
    if (!b || lon === null) return null;
    const z = signForLonDeg(lon);
    const rx = b.isRetrograde ? " \u211E" : "";
    return `${glyph} ${name} ${z.name}${rx}`;
  };

  const personalParts = [
    fmtBody("\u263F", "Mercury"),
    fmtBody("\u2640", "Venus"),
    fmtBody("\u2642", "Mars"),
    fmtBody("\u2643", "Jupiter"),
    fmtBody("\u2644", "Saturn"),
  ].filter(Boolean);

  const outerParts = [
    fmtBody("\u2645", "Uranus"),
    fmtBody("\u2646", "Neptune"),
    fmtBody("\u2647", "Pluto"),
  ].filter(Boolean);

  const elemCounts = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  for (const name of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    const b = byName.get(name);
    const lon = toFiniteNumberOrNull(b?.eclLonDeg);
    if (b && lon !== null) {
      const el = signForLonDeg(lon).element;
      if (el in elemCounts) elemCounts[el]++;
    }
  }
  const jd = Math.floor(toFiniteNumberOrNull(skyState.timeState?.jdUtc) ?? 2461390);
  const coordStr = `${formatSignedDmsCompact(latDeg, "N", "S")} \u00b7 ${formatSignedDmsCompact(lonDeg, "E", "W")}`;

  const bigThreeParts = [];
  if (sunZ) bigThreeParts.push(`\u2609 Sun ${sunZ.name} ${sunZ.deg}\u00b0`);
  if (moonZ) bigThreeParts.push(`\u263E Moon ${moonZ.name} ${moonZ.deg}\u00b0`);
  bigThreeParts.push(phaseTxt);
  const summary = {
    header: "EPHEMERIS",
    birthLine: `${formatBirthPlateDate(dateStr)} \u00b7 ${locShort} \u00b7 ${coordStr}`,
    bigThreeLine: bigThreeParts.join(" \u00b7 "),
    planetsLine: personalParts.join(" \u00b7 "),
    outerLine: `${outerParts.join(" \u00b7 ")} \u00b7 Julian Day ${jd}`,
    housesLine: `Sky Balance \u00b7 Fire ${elemCounts.Fire} \u00b7 Earth ${elemCounts.Earth} \u00b7 Air ${elemCounts.Air} \u00b7 Water ${elemCounts.Water}`,
  };

  cachedTonightPlateKey = cacheKey;
  cachedTonightPlateSummary = summary;
  return summary;
}

function buildPlateNatalSummary(natalChart, birthProfile, { isGuestIntro = false } = {}) {
  if (!natalChart) return null;
  const hhmm = String(birthProfile.timeStr || "12:00:00").slice(0, 5);
  const locShort = String(birthProfile.titleLocation || birthProfile.locationName || "BIRTH").toUpperCase();
  const posterCopy = formatPosterNatalCopy(natalChart);
  const birthLine = isGuestIntro
    ? "ENTER THE SKY TO INSCRIBE YOUR OWN BIRTH CHART"
    : `${formatBirthPlateDate(birthProfile.dateStr)} \u00b7 ${hhmm} ${birthProfile.tzLabel || ""} \u00b7 ${locShort}`;

  if (posterCopy) {
    return {
      header: posterCopy.header,
      subheader: posterCopy.subheader,
      birthLine,
      bigThreeLine: posterCopy.triadLine,
      planetsLine: posterCopy.personalLine,
      outerLine: posterCopy.outerLine,
      housesLine: posterCopy.elementLine,
      elementLine: posterCopy.elementLine,
      glossaryLine: posterCopy.glossaryKeyCompact || posterCopy.glossaryKey,
    };
  }

  const sun = natalChart.sunSign;
  const moon = natalChart.moonSign;
  const asc = natalChart.risingSign;
  return {
    header: UI_LEXICON.poster.natalHeader,
    subheader: UI_LEXICON.poster.natalSubheader,
    birthLine,
    bigThreeLine: `Core ${sun.name} ${sun.degFormatted} \u00b7 Inner ${moon.name} ${moon.degFormatted} \u00b7 Rising ${asc.name} ${asc.degFormatted}`,
    planetsLine: "",
    outerLine: "",
    housesLine: "",
    glossaryLine: UI_LEXICON.poster.glossaryKeyCompact,
  };
}

function entityDisplayName(entityIndex, catalogs) {
  if (entityIndex === ENTITY_SLOTS.MILKY_WAY) return "Milky Way";
  if (entityIndex === ENTITY_SLOTS.ECLIPTIC) return "Ecliptic";
  if (entityIndex === ENTITY_SLOTS.EQUATOR) return "Celestial Equator";
  if (entityIndex === ENTITY_SLOTS.MERIDIAN) return "Local Meridian";
  if (entityIndex === ENTITY_SLOTS.ZENITH) return "Zenith";
  if (entityIndex === ENTITY_SLOTS.POLE_STAR) return "Pole Star";
  for (const [name, idx] of Object.entries(ENTITY_SLOTS.PLANET_IDS)) {
    if (idx === entityIndex) return name;
  }
  const con = catalogs.constellationByEntity?.get(entityIndex);
  if (con) return con.name || con.iauCode;
  return `Target #${entityIndex}`;
}

function isEntityBelowHorizon(entityIndex, skyState, catalogs) {
  if (!skyState) return false;
  const bodies = skyState.planets || [];
  for (const [name, idx] of Object.entries(ENTITY_SLOTS.PLANET_IDS)) {
    if (idx === entityIndex) {
      if (name === "Sun" && !skyState.showSun) return true;
      const b = bodies.find((item) => item.name === name);
      if (b) return !b.visible || (b.altDeg ?? -1) < 0;
    }
  }
  const con = catalogs.constellationByEntity?.get(entityIndex);
  if (con && con.centroidJ2000 && skyState.skyMatrix) {
    const M = skyState.skyMatrix;
    const [ex, ey, ez] = con.centroidJ2000;
    const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;
    return enuZ < -0.15;
  }
  return false;
}

function resolveEntityIdToken(token, catalogs) {
  const raw = String(token || "").trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  const lower = raw.toLowerCase();
  if (lower === "milky_way" || lower === "milkyway") return ENTITY_SLOTS.MILKY_WAY;
  if (lower === "ecliptic") return ENTITY_SLOTS.ECLIPTIC;
  if (lower === "equator") return ENTITY_SLOTS.EQUATOR;
  if (lower === "meridian") return ENTITY_SLOTS.MERIDIAN;
  if (lower === "zenith") return ENTITY_SLOTS.ZENITH;
  if (lower === "polaris" || lower === "pole_star" || lower === "polestar") return ENTITY_SLOTS.POLE_STAR;
  for (const [name, idx] of Object.entries(ENTITY_SLOTS.PLANET_IDS)) {
    if (name.toLowerCase() === lower) return idx;
  }
  for (const c of catalogs.meta?.constellations || []) {
    if (
      c.iauCode?.toLowerCase() === lower ||
      c.abbr?.toLowerCase() === lower ||
      c.name?.toLowerCase() === lower
    ) {
      return c.entityIndex;
    }
  }
  return null;
}

function parsePresetParam(raw) {
  const up = String(raw || "ASA_SMITH_1850").toUpperCase();
  if (up === "ARCHIVAL" || up === "ASA_SMITH_1850") return "ASA_SMITH_1850";
  if (up === "GILDED" || up === "GILDED_OBSIDIAN" || up === "OBSIDIAN") return "GILDED_OBSIDIAN";
  if (up === "INDIGO" || up === "AHSOKA" || up === "AHSOKA_HOLO") return "AHSOKA_HOLO";
  if (up === "ROSE" || up === "PINK" || up === "ROSE_AMETHYST" || up === "ARCHIVAL_ROSE") return "ROSE_AMETHYST";
  if (up === "COSMIC_ROSE") return "COSMIC_ROSE";
  if (up === "DUNE" || up === "ARRAKIS" || up === "DUNE_TAROT") return "DUNE_TAROT";
  if (up === "EMERALD" || up === "SAGE" || up === "CELESTIAL_EMERALD" || up === "ARCHIVAL_SAGE") return "CELESTIAL_EMERALD";
  if (up === "COSMIC_EMERALD") return "COSMIC_EMERALD";
  if (up === "SKY" || up === "BLUE" || up === "LIGHT_BLUE" || up === "SKY_BLUE" || up === "AZURE" || up === "CERULEAN" || up === "CELESTIAL_SKY" || up === "ARCHIVAL_SKY") return "CELESTIAL_SKY";
  if (up === "SUN" || up === "YELLOW" || up === "LIGHT_YELLOW" || up === "SOLAR" || up === "CITRINE" || up === "ARCHIVAL_SUN" || up === "CELESTIAL_SUN") return "ARCHIVAL_SUN";
  return "ASA_SMITH_1850";
}

function buildSearchIndex(catalogs) {
  const items = [];
  for (const name of ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]) {
    const isOuter = name === "Uranus" || name === "Neptune" || name === "Pluto";
    items.push({
      kind: "planet",
      bodyKey: name,
      label: name,
      meta: name === "Moon" || name === "Sun" ? "Luminary" : (isOuter ? "Outer Planet" : "Planet"),
      searchKey: `${name}`.toLowerCase(),
      entityIndex: ENTITY_SLOTS.PLANET_IDS[name],
    });
  }
  items.push(
    { kind: "feature", label: "Milky Way", meta: "Galactic Band", searchKey: "milky way galaxy", entityIndex: ENTITY_SLOTS.MILKY_WAY },
    { kind: "feature", label: "Ecliptic", meta: "Solar Path", searchKey: "ecliptic zodiac", entityIndex: ENTITY_SLOTS.ECLIPTIC },
    { kind: "feature", label: "Celestial Equator", meta: "Great Circle", searchKey: "celestial equator", entityIndex: ENTITY_SLOTS.EQUATOR },
  );
  for (const c of catalogs.meta?.constellations || []) {
    items.push({
      kind: "constellation",
      label: c.name,
      meta: `Constellation \u00b7 ${c.iauCode}`,
      searchKey: `${c.name} ${c.iauCode}`.toLowerCase(),
      entityIndex: c.entityIndex,
    });
  }
  for (const ns of catalogs.meta?.namedStars || []) {
    if (!ns.name) continue;
    const con = catalogs.constellationByEntity?.get(ns.entityIndex);
    items.push({
      kind: "star",
      label: ns.name,
      meta: `Star in ${con?.name || ns.con} \u00b7 m ${Number(ns.mag).toFixed(1)}`,
      searchKey: `${ns.name} ${ns.con} ${con?.name || ""}`.toLowerCase(),
      entityIndex: ns.entityIndex,
      starIndex: ns.starIndex,
    });
  }
  return items;
}

async function main() {
  const params = new URLSearchParams(window.location.search);
  const cleanMode = params.get("clean") === "1";
  const isStudioRender = params.get("studioRender") === "1";
  const studioSafeTopPx = Math.max(0, Math.min(96, Number(params.get("studioSafeTop") || 0) || 0));
  const isShopMode = (params.get("mode") || "").toLowerCase() === "shop";
  if (cleanMode) document.body.classList.add("is-clean");
  if (isShopMode) document.body.classList.add("is-shop-mode");
  if (isStudioRender) {
    document.body.classList.add("is-studio-render");
    const applyStudioRenderStyle = (safeTop) => {
      let styleEl = document.getElementById("studio-render-style");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "studio-render-style";
        document.head.appendChild(styleEl);
      }
      const topPad = Math.max(0, Number(safeTop) || 0);
      const effectiveTop = topPad > 0 ? topPad : 10;
      styleEl.textContent = `
        body.is-studio-render #pathfindr-consent-modal,
        body.is-studio-render .pf-consent-root,
        body.is-studio-render #loading-veil,
        body.is-studio-render #leda-welcome-card,
        body.is-studio-render .leda-guide-card,
        body.is-studio-render .leda-intro-card,
        body.is-studio-render #onboarding-overlay,
        body.is-studio-render #heavens-onboarding-overlay,
        body.is-studio-render [id*="onboarding"],
        body.is-studio-render [class*="onboarding"],
        body.is-studio-render #guided-tour-overlay,
        body.is-studio-render #birth-quick-ribbon,
        body.is-studio-render .birth-quick-ribbon,
        body.is-studio-render #dune-showing-bar,
        body.is-studio-render .dune-showing-bar,
        body.is-studio-render #dune-showing-modal,
        body.is-studio-render [id*="dune-showing"],
        body.is-studio-render [class*="dune-showing"],
        body.is-studio-render [id*="dune-banner"],
        body.is-studio-render [class*="dune-banner"],
        body.is-studio-render .place-finish-popover,
        body.is-studio-render #share-toast,
        body.is-studio-render #sample-birth-banner,
        body.is-studio-render .sample-birth-banner {
          display: none !important;
          opacity: 0 !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
        body.is-studio-render #mobile-crown,
        body.is-studio-render #mobile-crown.mobile-crown {
          padding-top: ${effectiveTop}px !important;
          padding-left: 14px !important;
          padding-right: 14px !important;
          box-sizing: border-box !important;
          overflow: visible !important;
        }
        body.is-studio-render #mobile-crown .mobile-crown-row {
          overflow: visible !important;
          padding-left: 4px !important;
          padding-right: 4px !important;
        }
        body.is-studio-render #mobile-chalk-top-readout,
        body.is-studio-render #mobile-chalk-top-readout.mobile-chalk-top-readout {
          top: ${effectiveTop + 48}px !important;
        }
        body.is-studio-render #mobile-chalk-stage-bar,
        body.is-studio-render #mobile-chalk-stage-bar.mobile-chalk-stage-bar {
          top: ${effectiveTop + 92}px !important;
        }
        body.is-studio-render #mobile-focus-whisper,
        body.is-studio-render #mobile-focus-whisper.mobile-focus-whisper {
          top: ${effectiveTop + 140}px !important;
        }
        body.is-studio-render #mobile-edge-timeline,
        body.is-studio-render #mobile-edge-timeline.mobile-edge-timeline {
          top: ${effectiveTop + 184}px !important;
        }
        body.is-studio-render #top-bar {
          padding-left: 16px !important;
          padding-right: 16px !important;
          box-sizing: border-box !important;
        }
      `;
    };
    applyStudioRenderStyle(studioSafeTopPx);
    window.__applyStudioRenderStyle = applyStudioRenderStyle;
  }

  const initialDuneShowing = parseDuneShowingFromUrl(params);
  const initialPreset = params.has("preset")
    ? parsePresetParam(params.get("preset"))
    : (initialDuneShowing ? "DUNE_TAROT" : "ASA_SMITH_1850");
  const viewParam = (params.get("view") || "").toLowerCase();
  const showIntroOverlayParam = params.get("intro") === "1" || params.get("tarotIntro") === "1";
  const isExplicitTarotCardView = viewParam === "tarot" || params.get("card") === "1";
  const initialView = viewParam === "macro3q" ? "macro3q" : "zenith";
  const initialFrame = params.has("frame")
    ? (params.get("frame") === "stage" ? "stage" : "plate")
    : ((isExplicitTarotCardView || showIntroOverlayParam) ? "plate" : "stage");
  const initialMode = ["local", "birth", "outlook"].includes((params.get("mode") || "").toLowerCase())
    ? params.get("mode").toLowerCase()
    : "local";
  const isBenchmarkMode = params.get("benchmark") === "1";
  const hasOffsetParam = params.has("offsetMin");
  const initialOffsetParam = Number(params.get("offsetMin") || 0) || 0;
  const isolateParam = params.get("isolate") || "";

  // Entitlements controller: enforce paywall gate by default in production;
  // allow ?paywall=0 ONLY on localhost/127.0.0.1 for local dev, and always keep
  // gate disabled during headless studioRender / benchmark captures.
  const isLocalDevHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location?.hostname || "");
  const enforcePaywallGate =
    isStudioRender || isBenchmarkMode
      ? false
      : (params.get("paywall") === "1"
          ? true
          : !(isLocalDevHost && params.get("paywall") === "0"));
  const heavensEntitlements = createEntitlementController({ enforceGate: enforcePaywallGate });
  window.__HEAVENS_ENTITLEMENTS__ = heavensEntitlements;

  // Free Stargazer ($0) unlocked defaults vs Early Access ($3 one-time) gated features
  const FREE_PLATE_PRESETS = new Set(["ASA_SMITH_1850"]);
  const FREE_SKY_VEILS = new Set(["figures", "veiled"]);
  const FREE_TIMELINE_SPANS = new Set(["6h", "24h"]);
  let heavensCommerceStudio = null;
  let heavensMembershipVeils = null;
  let guestAllowedSampleBirth = false;
  let themePreviewPresetId = null;
  let themePreviewMode = null; // "hover" | "tap"
  let themePreviewTimer = null;
  let themePreviewHoverPaused = false;
  const THEME_TAP_PREVIEW_MS = 10000;

  function openUpgradeDrawer(lockInfo = null) {
    if (isStudioRender || isBenchmarkMode) return;
    heavensMembershipVeils?.openUpgrade?.(lockInfo || null);
  }

  function requirePaidFeature(featureKey, extraInfo = null) {
    return heavensEntitlements.requireFeature(featureKey, (info) => {
      openUpgradeDrawer({ ...info, ...(extraInfo || {}) });
    });
  }

  function isAuthSignedInNow() {
    const auth = typeof window !== "undefined" ? window.PathfindrAuth : null;
    return Boolean(auth?.currentUser || auth?.isLoggedIn?.());
  }

  function requiresBirthAccountGate({ bypassGate = false, intent = "birth_mode" } = {}) {
    // Guests may freely cast, view, and explore their 1 personal on-device Birth Sky chart
    // without leaving the screen or hitting a login wall. Additional charts (+ button beyond 1)
    // remain gated behind Early Access (`unlimited_profiles` via canAddAnotherBirthChart).
    if (bypassGate || isStudioRender || isBenchmarkMode || !heavensEntitlements.getState().gateEnforced) {
      return false;
    }
    if (intent === "birth_mode" || intent === "edit_birth" || intent === "first_birth") {
      return false;
    }
    const auth = typeof window !== "undefined" ? window.PathfindrAuth : null;
    if (auth?.currentUser || auth?.isLoggedIn?.()) {
      return false;
    }
    return false;
  }

  // DOM References
  const stageEl = document.getElementById("stage");
  const posterSlotEl = document.getElementById("poster-viewport-slot");
  const canvas = document.getElementById("heavens-canvas");
  const posterPrintImage = document.getElementById("poster-print-image");
  const loadingVeil = document.getElementById("loading-veil");

  const mobileCrownEl = document.getElementById("mobile-crown");
  const mobileBirthRibbonSlot = document.getElementById("mobile-birth-ribbon-slot");
  const mobileFolioNavEl = document.getElementById("mobile-folio-nav");
  const mobileFoliosEl = document.getElementById("mobile-folios");
  const btnMobileSearchToggle = document.getElementById("btn-mobile-search-toggle");
  const btnMobileIndex = document.getElementById("btn-mobile-index");
  const btnMobileStickyIndex = document.getElementById("btn-mobile-sticky-index");
  const mobileIndexBackdrop = document.getElementById("mobile-index-backdrop");
  const mobileIndexSheet = document.getElementById("mobile-index-sheet");
  const btnMobileIndexClose = document.getElementById("btn-mobile-index-close");
  const btnIndexSearch = document.getElementById("btn-index-search");
  const btnIndexFilterAll = document.getElementById("btn-index-filter-all");
  const btnIndexFilterPlanets = document.getElementById("btn-index-filter-planets");
  const btnIndexFilterRx = document.getElementById("btn-index-filter-rx");
  const btnIndexFilterNatal = document.getElementById("btn-index-filter-natal");
  const mobileSearchBar = document.getElementById("mobile-search-bar");
  const mobileSkySearchInput = document.getElementById("mobile-sky-search");
  const mobileSearchResultsEl = document.getElementById("mobile-search-results");
  const btnMobileChronoBirth6h = document.getElementById("btn-mobile-chrono-birth6h");

  const quickPresetBtns = Array.from(document.querySelectorAll("[data-quick-preset]"));
  const folioJumpBtns = Array.from(document.querySelectorAll("[data-folio-jump]"));
  const mobileTabBtns = Array.from(document.querySelectorAll("[data-mobile-tab]"));
  const timelineSpanBtns = Array.from(document.querySelectorAll("[data-timeline-span]"));
  const btnMobileAspectsToggle = document.getElementById("btn-mobile-aspects-toggle");
  const mobileAspectsSep = document.getElementById("mobile-aspects-sep");
  const btnPlacePrintPlate = document.getElementById("btn-place-print-plate");
  const btnTopGuide = document.getElementById("btn-top-guide");
  const btnLaunchGuidedTour = document.getElementById("btn-launch-guided-tour");
  const guidedTourOverlay = document.getElementById("guided-tour-overlay");
  const guidedTourLessonsEl = document.getElementById("guided-tour-lessons");
  const guidedWhisperCueEl = document.getElementById("guided-whisper-cue");
  const btnGuidedSignInVoice = document.getElementById("btn-guided-signin-voice");
  const guidedDockDividerHost = document.getElementById("guided-dock-divider-host");
  const guidedBoardEl = document.getElementById("guided-board");
  const guidedCaptionKickerEl = document.getElementById("guided-caption-kicker");
  const guidedCaptionTitleEl = document.getElementById("guided-caption-title");
  const guidedCaptionTextEl = document.getElementById("guided-caption-text");
  const guidedChalkNotesEl = document.getElementById("guided-chalk-notes");
  const guidedChalkLineEl = document.getElementById("guided-chalk-line");
  const guidedFormulaLineEl = document.getElementById("guided-formula-line");
  const guidedLegendStripEl = document.getElementById("guided-legend-strip");
  const guidedMiniDiagramEl = document.getElementById("guided-mini-diagram");
  const guidedScrubberRowEl = document.getElementById("guided-scrubber-row");
  const guidedScrubberEl = document.getElementById("guided-scrubber");
  const guidedScrubberFillEl = document.getElementById("guided-scrubber-fill");
  const guidedScrubberTicksEl = document.getElementById("guided-scrubber-ticks");
  const guidedScrubberThumbEl = document.getElementById("guided-scrubber-thumb");
  const guidedTimeCurEl = document.getElementById("guided-time-cur");
  const guidedTimeDurEl = document.getElementById("guided-time-dur");
  const guidedStepDotsEl = document.getElementById("guided-step-dots");
  const btnGuidedMusic = document.getElementById("btn-guided-music");
  const guidedMusicLabel = document.getElementById("guided-music-label");
  const btnGuidedVoice = document.getElementById("btn-guided-voice");
  const guidedVoiceLabel = document.getElementById("guided-voice-label");
  const guidedVoiceWaves = document.getElementById("guided-voice-waves");
  const btnGuidedFullscreen = document.getElementById("btn-guided-fullscreen");
  const guidedFullscreenLabel = document.getElementById("guided-fullscreen-label");
  const btnGuidedExit = document.getElementById("btn-guided-exit");
  const guidedInstrumentClockEl = document.getElementById("guided-instrument-clock");
  const guidedMagicSquareHostEl = document.getElementById("guided-magic-square-host");
  const guidedGeometryReadoutEl = document.getElementById("guided-geometry-readout");
  const guidedTarotPlateEl = document.getElementById("guided-tarot-plate");
  const guidedMobileChalkboardPlateEl = document.getElementById("guided-mobile-chalkboard-plate");
  const btnGuidedCuspEpisode = document.getElementById("btn-guided-cusp-episode");
  const btnGuidedHvcEpisode = document.getElementById("btn-guided-hvc-episode");
  const btnGuidedPrev = document.getElementById("btn-guided-prev");
  const btnGuidedPlay = document.getElementById("btn-guided-play");
  const btnGuidedNext = document.getElementById("btn-guided-next");
  if (guidedDockDividerHost) {
    guidedDockDividerHost.innerHTML = renderGuidedDivider();
  }

  const topBarEl = document.getElementById("top-bar");
  const studioRailEl = document.getElementById("studio-rail");
  const stVeilPlateEl = document.getElementById("st-veil-plate");
  const stReadingPlateEl = document.getElementById("st-reading-plate");
  const stKeyPlateEl = document.getElementById("st-key-plate");
  const stPrimerPlateEl = document.getElementById("st-primer-plate");
  const stTransitsPlateEl = document.getElementById("st-transits-plate");
  const stMiniInsetPlateEl = document.getElementById("st-mini-inset-plate");
  const stNatalPlateEl = document.getElementById("st-natal-plate");

  const leftMarginEl = document.getElementById("stearns-left");
  const rightMarginEl = document.getElementById("stearns-right");

  const btnMenu = document.getElementById("btn-menu");
  const btnMenuClose = document.getElementById("btn-menu-close");
  const menuModeTag = document.getElementById("menu-mode-tag");
  const menuBackdrop = document.getElementById("menu-backdrop");

  const tabDrawerSurvey = document.getElementById("tab-drawer-survey");
  const tabDrawerNatal = document.getElementById("tab-drawer-natal");
  const drawerSurveyBody = document.getElementById("drawer-survey-body");
  const drawerNatalHost = document.getElementById("drawer-natal-host");
  const rightScrollHost = document.getElementById("stearns-right-scroll");
  const rightContentNode = document.getElementById("stearns-right-content");

  const topModeBtns = {
    local: document.getElementById("top-mode-local"),
    birth: document.getElementById("top-mode-birth"),
    outlook: document.getElementById("top-mode-outlook"),
  };
  const mobileModeBtns = Array.from(document.querySelectorAll("[data-mobile-mode]"));
  const btnTopLocation = document.getElementById("btn-top-location");
  const topLocationLabel = document.getElementById("top-location-label");
  const btnMobileLocation = document.getElementById("btn-mobile-location");
  const mobileLocationLabel = document.getElementById("mobile-location-label");
  const btnPrintPlate = document.getElementById("btn-print-plate");

  const placeFinishPopover = document.getElementById("place-finish-popover");
  const btnClosePlacePopover = document.getElementById("btn-close-place-popover");

  const skyVeilBtns = Array.from(document.querySelectorAll("[data-sky-veil]"));
  const skyVeilCaption = document.getElementById("sky-veil-caption");

  const birthQuickRibbon = document.getElementById("birth-quick-ribbon");
  const birthRibbonMeta = document.getElementById("birth-ribbon-meta");
  const btnRibbonPlay6h = document.getElementById("btn-ribbon-play6h");
  const btnRibbonEdit = document.getElementById("btn-ribbon-edit");
  const btnRibbonTonight = document.getElementById("btn-ribbon-tonight");

  const skySearchInput = document.getElementById("sky-search");
  const searchResultsEl = document.getElementById("search-results");
  const drawerSkySearchInput = document.getElementById("drawer-sky-search");
  const drawerSearchResultsEl = document.getElementById("drawer-search-results");
  const btnDrawerLocation = document.getElementById("btn-drawer-location");
  const btnDrawerOutlook = document.getElementById("btn-drawer-outlook");

  const stInsetHead = document.getElementById("st-inset-head");
  const stInsetCanvasTrigger = document.getElementById("st-inset-canvas-trigger");
  const btnToggleInsetExpand = document.getElementById("btn-toggle-inset-expand");
  const stMiniNatalStamp = document.getElementById("st-mini-natal-stamp");
  const btnCloseBirthEditor = document.getElementById("btn-close-birth-editor");
  const btnToggleNatalExpand = document.getElementById("btn-toggle-natal-expand");
  const btnOpenLocationZoom = document.getElementById("btn-open-location-zoom");
  const btnMiniPrefocusNatal = document.getElementById("btn-mini-prefocus-natal");
  const btnMiniBirth6h = document.getElementById("btn-mini-birth-6h");

  // Compact-Viewport Tarot Overlay (Transits Ledger & narrow gutter fallback)
  const zoomOverlayEl = document.getElementById("stearns-zoom-overlay");
  const btnZoomClose = document.getElementById("btn-zoom-close");
  const zoomPanes = {
    inset: document.getElementById("zoom-pane-inset"),
    natal: document.getElementById("zoom-pane-natal"),
    outlook: document.getElementById("zoom-pane-outlook"),
  };

  const skyLocationInput = document.getElementById("sky-location-input");
  const skyLocationResults = document.getElementById("sky-location-results");
  const btnPrefocusNatal = document.getElementById("btn-prefocus-natal");
  const btnSwitchBirthQuick = document.getElementById("btn-switch-birth-quick");
  const dailyNatalHeadline = document.getElementById("daily-natal-headline");

  const birthDateInput = document.getElementById("birth-date");
  const birthTimeInput = document.getElementById("birth-time");
  attachCelestialDatePicker(birthDateInput, {
    minYear: 1920,
    maxYear: 2026,
    defaultDate: "1994-10-14",
    compact: true,
    ariaLabel: "Birth date sliders and direct selectors",
  });
  attachCelestialTimePicker(birthTimeInput, {
    defaultTime: "12:00",
    compact: true,
    ariaLabel: "Birth time sliders and direct selectors",
  });
  const birthLocationInput = document.getElementById("birth-location-input");
  const birthLocationResults = document.getElementById("birth-location-results");
  const btnPlayBirth6h = document.getElementById("btn-play-birth-6h");
  const btnBirthBig3 = document.getElementById("btn-birth-big3");
  const btnBirthToTonight = document.getElementById("btn-birth-to-tonight");

  const rangeBtns = Array.from(document.querySelectorAll("[data-range]"));
  const outlookSummaryEl = document.getElementById("outlook-summary");
  const outlookAlertsEl = document.getElementById("outlook-alerts");
  const inlineOutlookSummaryEl = document.getElementById("inline-outlook-summary");
  const inlineOutlookAlertsEl = document.getElementById("inline-outlook-alerts");
  const btnCloseInlineTransits = document.getElementById("btn-close-inline-transits");

  const btnAtlasClear = document.getElementById("btn-atlas-clear");
  const btnTriadRight = document.getElementById("st-btn-triad");

  const btnPlanetsOnly = document.getElementById("btn-planets-only");
  const btnRxOnly = document.getElementById("btn-rx-only");
  const btnNatalToday = document.getElementById("btn-natal-today");
  const btnShowAll = document.getElementById("btn-show-all");

  const btnArchival = document.getElementById("btn-archival");
  const btnGilded = document.getElementById("btn-gilded");
  const btnAhsoka = document.getElementById("btn-ahsoka");
  const btnRose = document.getElementById("btn-rose");
  const btnDune = document.getElementById("btn-dune");
  const btnEmerald = document.getElementById("btn-emerald");
  const btnSky = document.getElementById("btn-sky");
  const btnSun = document.getElementById("btn-sun");
  const duneShowingSummaryEl = document.getElementById("dune-showing-summary");
  const btnDuneShowingOpen = document.getElementById("btn-dune-showing-open");
  let activeDuneShowing = null;
  const btnFramePlate = document.getElementById("btn-frame-plate");
  const btnFrameStage = document.getElementById("btn-frame-stage");
  const btnZenith = document.getElementById("btn-zenith");
  const btnMacro3q = document.getElementById("btn-macro3q");

  const btnFullscreen = document.getElementById("btn-fullscreen");
  const btnExitFullscreen = document.getElementById("btn-exit-fullscreen");
  const btnDossierClose = document.getElementById("btn-dossier-close");

  const focusTray = document.getElementById("focus-tray");
  const focusChips = document.getElementById("focus-chips");
  const focusClear = document.getElementById("focus-clear");

  // Bottom Esoteric Chronometer
  const btnPlay = document.getElementById("btn-play");
  const playGlyph = document.getElementById("play-glyph");
  const pauseGlyph = document.getElementById("pause-glyph");
  const timeScrubber = document.getElementById("time-scrubber");
  const vernierTrackEl = document.getElementById("vernier-track");
  const vernierNeedle = document.getElementById("vernier-needle");
  const vernierMinLabel = document.getElementById("vernier-min-label");
  const vernierMaxLabel = document.getElementById("vernier-max-label");
  const timeReadout = document.getElementById("time-readout");
  const btnSpeedDown = document.getElementById("btn-speed-down");
  const btnSpeedUp = document.getElementById("btn-speed-up");
  const btnSpeedCycle = document.getElementById("btn-speed-cycle");
  const speedAstrolabeHost = document.getElementById("speed-astrolabe-host");
  const speedReadout = document.getElementById("speed-readout");

  // Interactive On-Map Sky Demo Stage Strip
  const skyDemoStageEl = document.getElementById("sky-demo-stage");
  const skyDemoKickerEl = document.getElementById("sky-demo-kicker");
  const skyDemoTitleEl = document.getElementById("sky-demo-title");
  const skyDemoChipsEl = document.getElementById("sky-demo-chips");
  const skyDemoNarrationEl = document.getElementById("sky-demo-narration");
  const btnSkyDemoPlay = document.getElementById("btn-sky-demo-play");
  const btnSkyDemoClose = document.getElementById("btn-sky-demo-close");

  const tBoot0 = performance.now();

  // 1. Load binary J2000 catalogs + metadata
  const catalogs = await loadCatalogs("./data");
  const searchIndex = buildSearchIndex(catalogs);

  // 2. Create Three.js Engine (Poster Mode + AHSOKA_HOLO + Rock-Steady Labels!)
  let webglRecoveryBannerEl = null;
  let webglRestoreHideTimer = null;

  function ensureWebglRecoveryBanner() {
    if (webglRecoveryBannerEl && webglRecoveryBannerEl.isConnected) return webglRecoveryBannerEl;
    const existing = document.getElementById("heavens-webgl-recovery-banner");
    if (existing) {
      webglRecoveryBannerEl = existing;
      return existing;
    }
    const banner = document.createElement("aside");
    banner.id = "heavens-webgl-recovery-banner";
    banner.className = "webgl-recovery-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    banner.hidden = true;
    const msg = document.createElement("span");
    msg.className = "webgl-recovery-banner__msg";
    msg.textContent = "Graphics context paused — restoring celestial plate\u2026";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "webgl-recovery-banner__btn";
    btn.textContent = "Reload Sky";
    btn.addEventListener("click", () => window.location.reload());
    banner.appendChild(msg);
    banner.appendChild(btn);
    document.body.appendChild(banner);
    webglRecoveryBannerEl = banner;
    return banner;
  }

  function showWebglRecoveryBanner(message, { autoHideMs = 0 } = {}) {
    if (webglRestoreHideTimer) {
      clearTimeout(webglRestoreHideTimer);
      webglRestoreHideTimer = null;
    }
    const banner = ensureWebglRecoveryBanner();
    const msgEl = banner.querySelector(".webgl-recovery-banner__msg");
    if (msgEl && message) msgEl.textContent = message;
    banner.hidden = false;
    if (autoHideMs > 0) {
      webglRestoreHideTimer = setTimeout(() => {
        banner.hidden = true;
        webglRestoreHideTimer = null;
      }, autoHideMs);
    }
  }

  const engine = createHeavensEngine({
    canvas,
    catalogs,
    layoutBuilder: createLayoutRenderer,
    initialPreset,
    onContextLost: () => {
      document.body.classList.add("is-webgl-context-lost");
      showWebglRecoveryBanner("Graphics context paused — restoring celestial plate\u2026");
    },
    onContextRestored: () => {
      document.body.classList.remove("is-webgl-context-lost");
      if (webglRecoveryBannerEl) {
        webglRecoveryBannerEl.hidden = true;
      }
      if (webglRestoreHideTimer) {
        clearTimeout(webglRestoreHideTimer);
        webglRestoreHideTimer = null;
      }
      requestAnimationFrame(() => {
        engine.resize();
        syncGuidedOrreryBounds?.();
        engine.renderOnce(0);
      });
    },
  });
  engine.setLayoutMode(initialFrame);
  engine.setFocusedOrbitEnabled(false);

  // 3. Load genuine EB Garamond fonts
  const fontStatus = await engine.initFonts("./assets/fonts");

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const soundEngine = createSoundEngine();
  const skipIntroParam = !showIntroOverlayParam;
  let isTarotIntro = showIntroOverlayParam
    && !cleanMode
    && !isStudioRender
    && !isShopMode
    && !isBenchmarkMode
    && !isolateParam;
  let appView = isTarotIntro
    ? "tarot"
    : (isExplicitTarotCardView
        ? "tarot"
        : (viewParam === "wheel"
            ? "wheel"
            : ((viewParam === "3d" || viewParam === "relief3d" || initialView === "macro3q") ? "relief3d" : "sky")));
  let showWheelOverlay = params.get("wheelOverlay") === "1";
  let wheelRingMode = initialMode === "birth" ? "natal" : "biwheel";
  let natalWheelController = null;
  const natalWheelStageEl = document.getElementById("natal-wheel-stage");
  let activeMobileSheet = null; // null | "reading" | "aspects" | "chart" | "skykey" | "time" | "views"
  let activeFsPanel = null; // null | "reading" | "chart" | "ephemeris" | "place"
  let fsReturnPanelId = null; // Origin panel to return to when exiting a nested Reading detail in FS mode
  let activeMode = initialMode;
  let skyVeilMode = "veiled";
  let previousVeilBeforePreview = null;
  let lastCompassArcLabelSig = "";
  let lastFocusPinBusSig = "";
  let placePopoverOpen = false;
  let outlookRangeId = "weekly";
  let timelineSpan = initialMode === "birth" ? "6h" : (initialMode === "outlook" ? "7d" : "24h");
  let local6hAnchorMin = null;
  let mobileActiveTab = "now"; // "now" | "chart"
  let showMyAspectsOnSky = !cleanMode && !isBenchmarkMode && !isolateParam && initialMode !== "birth";
  let menuOpen = false;
  let mobileIndexOpen = false;
  let drawerPane = "survey"; // "survey" | "natal" (used only in drawer mode!)
  let isFullScreenMode = false;
  let activePresetId = initialPreset;
  let skySight = null;
  let skySightReturnSnapshot = null;
  let isGuidedTourOpen = false;
  let activeGuidedLessons = [];
  let isPrintStudioOpen = false;
  const printStudioState = {
    showPlanets: true,
    showNatal: true,
    prevFullScreen: false,
    prevLayoutMode: "plate",
    prevMobileBroadsheet: false,
    wasPlaying: false,
  };
  let isFsPureSky = false;
  let savedMobileScrollY = 0;
  let wasMobileBeforeFullscreen = false;
  let activeFilter = "none";
  let preFocusNatalInLocal = false;
  let speedIndex = 0; // Calm poetic 0.5x default pace for continuous looping sky!

  let currentView = initialView;
  let zenithZoom = params.has("zoom") ? Number(params.get("zoom")) : 1.0;
  let zenithPanX = Number(params.get("panX") || 0);
  let zenithPanY = Number(params.get("panY") || 0);
  let macroAz = 0, macroEl = 0, macroDist = 1.0;

  let atlasStack = [];
  let inspectedEntityIndex = null;
  const selectedSkyKeyEntities = new Set();
  let suppressReadingContextSwitch = false;
  let desktopInstruments = null;
  let mobileInstruments = null;
  let isApplyingMobileUndo = false;

  function captureMobileUndoSnapshot() {
    return {
      presetId: activePresetId,
      mode: activeMode === "birth" ? "birth" : "local",
      skyVeil: skyVeilMode,
      showLivePlanets: Boolean(showMyAspectsOnSky && showCyanMarkers),
      showNatalGold: Boolean(showMyAspectsOnSky && showGoldMarkers),
      showAspects: Boolean(showMyAspectsOnSky && showAspectBeams),
      showWheelOverlay: Boolean(showWheelOverlay),
      appView,
      zoom: toFiniteNumberOrNull(zenithZoom) ?? 1.0,
      bearingDeg: toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0,
      readingMode: stearnsMargins?.getReadingMode?.() || "personal",
      offsetMin: toFiniteNumberOrNull(renderedOffset) ?? 0,
      focusedEntity: Number.isInteger(inspectedEntityIndex) ? inspectedEntityIndex : null,
    };
  }

  function recordMobileUndoSnapshot() {
    if (isApplyingMobileUndo || !mobileInstruments) return;
    mobileInstruments.recordUndoSnapshot?.(captureMobileUndoSnapshot());
  }

  function syncMobileApertureCollar() {
    if (!mobileInstruments || !isMobileViewport()) return;
    const ap = engine.getApertureState?.();
    if (ap) mobileInstruments.syncApertureCollar?.(ap);
  }
  let userManuallyPickedLocation = false;
  let lastFocusChipsSig = "";
  let lastPlaybackUiSyncMs = 0;
  let lastPlaybackVisMask = "";

  const dailyIconicLoc = isBenchmarkMode ? null : getDailyIconicSkyLocation(new Date());
  const initialLiveClock = isBenchmarkMode
    ? null
    : computeLiveLocalClock(
        dailyIconicLoc?.ianaTz || "Pacific/Honolulu",
        toFiniteNumberOrNull(dailyIconicLoc?.lonDeg) ?? MAUI_BENCHMARK.lonDeg
      );

  let localProfile = isBenchmarkMode
    ? {
        label: "Maui, Hawai\u02BBi",
        locationName: MAUI_BENCHMARK.locationName,
        titleLocation: MAUI_BENCHMARK.titleLocation,
        latDeg: MAUI_BENCHMARK.latDeg,
        lonDeg: MAUI_BENCHMARK.lonDeg,
        ianaTz: "Pacific/Honolulu",
        dateStr: MAUI_BENCHMARK.dateStr,
        timeStr: MAUI_BENCHMARK.timeStr,
        tzOffsetStr: MAUI_BENCHMARK.tzOffsetStr,
        tzLabel: MAUI_BENCHMARK.tzLabel,
      }
    : {
        label: dailyIconicLoc?.label || "Maui, Hawai\u02BBi",
        locationName: dailyIconicLoc?.locationName || MAUI_BENCHMARK.locationName,
        titleLocation: dailyIconicLoc?.titleLocation || MAUI_BENCHMARK.titleLocation,
        latDeg: toFiniteNumberOrNull(dailyIconicLoc?.latDeg) ?? MAUI_BENCHMARK.latDeg,
        lonDeg: toFiniteNumberOrNull(dailyIconicLoc?.lonDeg) ?? MAUI_BENCHMARK.lonDeg,
        ianaTz: dailyIconicLoc?.ianaTz || "Pacific/Honolulu",
        dateStr: initialLiveClock.dateStr,
        timeStr: "00:00:00",
        tzOffsetStr: initialLiveClock.tzOffsetStr,
        tzLabel: initialLiveClock.tzLabel,
      };
  let localBaseTime = computeTimeState(
    localProfile.dateStr,
    localProfile.timeStr,
    localProfile.tzOffsetStr,
    localProfile.lonDeg
  );

  let lastLocalMinuteOfDay = isBenchmarkMode
    ? (hasOffsetParam ? initialOffsetParam : 0)
    : (hasOffsetParam ? Math.max(0, Math.min(1440, initialOffsetParam)) : initialLiveClock.minuteOfDay);
  let lastMultiDayOffset = 0;

  if (!isBenchmarkMode) {
    loadSavedBirthCharts();
  }
  const savedLocalBirth = isBenchmarkMode ? null : loadLocalBirthProfile();
  const pendingGuestBirth = isBenchmarkMode || savedLocalBirth ? null : peekPendingGuestBirthProfile();
  let hasUnsavedGuestBirth = Boolean(pendingGuestBirth && !savedLocalBirth);
  const initialBirthSource = savedLocalBirth || pendingGuestBirth;
  let isSampleBirthProfile = !initialBirthSource || Boolean(initialBirthSource.isSample);
  let birthProfile = initialBirthSource
    ? {
        ...DEFAULT_BIRTH_PROFILE,
        ...initialBirthSource,
        firstName: initialBirthSource.isSample ? "" : (initialBirthSource.firstName || ""),
        isSample: Boolean(initialBirthSource.isSample),
      }
    : {
        ...DEFAULT_BIRTH_PROFILE,
        firstName: "",
        isSample: true,
      };
  if (initialBirthSource && !initialBirthSource.isSample) {
    if (birthDateInput) birthDateInput.value = birthProfile.dateStr;
    if (birthTimeInput) birthTimeInput.value = String(birthProfile.timeStr || "12:00:00").slice(0, 5);
    if (birthLocationInput) birthLocationInput.value = birthProfile.label || birthProfile.locationName || "";
  }
  let birthBaseTime = computeTimeState(
    birthProfile.dateStr,
    birthProfile.timeStr,
    birthProfile.tzOffsetStr,
    birthProfile.lonDeg
  );
  let natalChart = computeBirthChart(birthProfile, catalogs);
  let currentDailyBrief = null;
  let onboardingController = null;

  // =========================================================================
  // MODULE 4A — UNIVERSAL REACTIVE STATE BUS & SINGLE CACHED TRUTH SNAPSHOT
  // =========================================================================
  function resolveActivePersonaId(profile = birthProfile) {
    if (!profile || typeof profile !== "object") return "custom";
    if (profile.id && SHOWCASE_PERSONAS[profile.id]) return profile.id;
    if (isSampleBirthProfile) {
      for (const persona of Object.values(SHOWCASE_PERSONAS)) {
        if (
          persona.dateStr === profile.dateStr &&
          persona.timeStr === profile.timeStr &&
          persona.label === profile.label
        ) {
          return persona.id;
        }
      }
    }
    return "custom";
  }

  function getCurrentObservationIso() {
    const jdUtc = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc);
    if (jdUtc !== null) {
      const ms = (jdUtc - 2440587.5) * 86400000;
      if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
    const baseProf = activeMode === "birth" ? birthProfile : localProfile;
    if (baseProf?.dateStr) {
      const tStr = String(baseProf.timeStr || "12:00:00");
      const tzStr = String(baseProf.tzOffsetStr || "+00:00");
      return `${baseProf.dateStr}T${tStr}${tzStr}`;
    }
    return new Date().toISOString();
  }

  let cachedTruthKey = "";
  let cachedTruthSnapshot = null;

  function getOrComputeVerifiedTruthSnapshot({ force = false } = {}) {
    const obsProf = activeMode === "birth" ? birthProfile : localProfile;
    const obsLat = toFiniteNumberOrNull(obsProf?.latDeg) ?? toFiniteNumberOrNull(birthProfile?.latDeg) ?? DEFAULT_BIRTH_PROFILE.latDeg;
    const obsLon = toFiniteNumberOrNull(obsProf?.lonDeg) ?? toFiniteNumberOrNull(birthProfile?.lonDeg) ?? DEFAULT_BIRTH_PROFILE.lonDeg;
    const obsTz = String(obsProf?.tzOffsetStr || birthProfile?.tzOffsetStr || "+00:00");
    const jdUtc = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc);
    const minuteBucket = jdUtc !== null ? Math.round(jdUtc * 1440) : 0;
    const bLat = toFiniteNumberOrNull(birthProfile?.latDeg);
    const bLon = toFiniteNumberOrNull(birthProfile?.lonDeg);
    const key = [
      birthProfile?.dateStr || "",
      birthProfile?.timeStr || "",
      birthProfile?.tzOffsetStr || "",
      bLat !== null ? bLat.toFixed(3) : "na",
      bLon !== null ? bLon.toFixed(3) : "na",
      birthProfile?.timeUnknown ? "1" : "0",
      obsLat.toFixed(3),
      obsLon.toFixed(3),
      obsTz,
      minuteBucket,
    ].join("|");

    if (!force && cachedTruthSnapshot && cachedTruthKey === key) {
      return cachedTruthSnapshot;
    }
    cachedTruthKey = key;
    cachedTruthSnapshot = computeVerifiedTruthSnapshot({
      birthProfile,
      observationDate: getCurrentObservationIso(),
      latDeg: obsLat,
      lonDeg: obsLon,
      tzOffsetStr: obsTz,
      catalogs,
    });
    return cachedTruthSnapshot;
  }

  const stateBus = createHeavensStateBus({
    activeProfile: birthProfile,
    activePersonaId: resolveActivePersonaId(birthProfile),
    observationDate: null,
    truthSnapshot: null,
    natalChart,
    theme: initialPreset,
    veil: "figures",
    layers: {
      showGoldMarkers: true,
      showCyanMarkers: true,
      showAspectBeams: false,
      showMyAspectsOnSky: true,
    },
    observer: localProfile,
    activeMode: initialMode,
    activeView: isTarotIntro ? "tarot" : appView,
  });

  let tarotSurface = "intro";
  let tarotFullScreenReturn = false;

  function dispatchTarotSurfaceSync() {
    const surface = tarotSurface === "in_app" ? "in_app" : "intro";
    if (tarotIntroOverlayEl) {
      tarotIntroOverlayEl.dataset.tarotSurface = surface;
    }
    const visualPresetId = themePreviewPresetId || activePresetId;
    document.body.dataset.appView = appView;
    document.body.dataset.preset = visualPresetId;
    document.body.dataset.skyMode = activeMode;
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("heavens:tarot-surface-sync", {
        detail: {
          surface,
          presetId: visualPresetId,
          mode: activeMode,
          activePersonaId: resolveActivePersonaId(),
          isFullScreenReturn: Boolean(tarotFullScreenReturn),
        },
      }));
    }
  }

  const initialOffsetMin = initialMode === "local"
    ? lastLocalMinuteOfDay
    : (hasOffsetParam ? initialOffsetParam : 0);
  let renderedOffset = initialOffsetMin;
  let targetOffset = initialOffsetMin;
  let isPlaying = false;
  let isScrubbing = false;
  let wasPlayingBeforeScrub = false;
  let currentSkyState = null;
  let lastLiveSkyState = null;
  let lastLiveSkyComputedMs = 0;
  let lastLiveSkyLocKey = "";
  let lastLiveObservationLabel = "";
  let lastTrailUpdateAt = 0;
  let lastBriefKey = "";
  let lastBriefJd = NaN;
  let lastReadoutText = "";
  let lastScrubberVal = NaN;
  let cachedVernierTrackW = 0;

  function isMobileViewport() {
    return window.innerWidth <= 1039;
  }

  function isMobileBroadsheet() {
    // One-screen locked 100dvh mode on mobile (never forces scrolling away from the map!)
    return false;
  }

  function isMobileOneScreen() {
    return isMobileViewport() && !isGuidedTourOpen && !isPrintStudioOpen;
  }

  function isDrawerMode() {
    return !document.body.classList.contains("has-stearns-margins") && !isMobileViewport() && !isTarotIntro && !isFullScreenMode;
  }

  function isDesktopChalkboardLocked() {
    return !isMobileViewport() && !cleanMode && !isBenchmarkMode && params.get("layout") !== "margins";
  }

  // Element refs for new Tarot Intro, Target Status Whisper, Mobile Dock/Sheet, Full-Screen Dock, Ephemeris
  const tarotIntroOverlayEl = document.getElementById("tarot-intro-overlay");
  const btnTarotEnter = document.getElementById("btn-tarot-enter");
  const btnTarotEnter3d = document.getElementById("btn-tarot-enter-3d");
  const btnTarotShare = document.getElementById("btn-tarot-share");
  const btnTarotGuide = document.getElementById("btn-tarot-guide");
  const btnTarotPrint = document.getElementById("btn-tarot-print");
  const introModeBtns = Array.from(document.querySelectorAll("[data-intro-mode]"));
  const topViewBtns = Array.from(document.querySelectorAll("[data-app-view]"));
  const mobileViewTileBtns = Array.from(document.querySelectorAll("[data-mobile-view]"));
  const soundToggleBtns = Array.from(document.querySelectorAll("[data-sound-toggle]"));
  const shareToastEl = document.getElementById("share-toast");

  const skyTargetStatusEl = document.getElementById("sky-target-status");
  const skyTargetIconEl = document.getElementById("sky-target-icon");
  const skyTargetTextEl = document.getElementById("sky-target-text");
  const btnSkyTargetAction = document.getElementById("btn-sky-target-action");
  const btnSkyTargetClear = document.getElementById("btn-sky-target-clear");

  const stEphemerisPlateEl = document.getElementById("st-ephemeris-plate");
  const mobileGlyphDockEl = document.getElementById("mobile-glyph-dock");
  const mobileDockBtns = Array.from(document.querySelectorAll("[data-dock-panel]"));
  const mobileSheetBackdropEl = document.getElementById("mobile-sheet-backdrop");
  const mobileSheetEl = document.getElementById("mobile-sheet");
  const mobileSheetHeadEl = document.getElementById("mobile-sheet-head");
  const mobileSheetBodyEl = document.getElementById("mobile-sheet-body");
  const mobileSheetTitleEl = document.getElementById("mobile-sheet-title");
  const mobileSheetSlotEl = document.getElementById("mobile-sheet-slot");
  const mobileSheetDetailSlotEl = document.getElementById("mobile-sheet-detail-slot");
  const mobileViewsPaneEl = document.getElementById("mobile-views-pane");
  const mobileAspectsPaneEl = document.getElementById("mobile-aspects-pane");
  const mobileCalendarJournalPaneEl = document.getElementById("mobile-calendar-journal-pane");
  let calendarJournalController = null;
  const btnMobileSheetClose = document.getElementById("btn-mobile-sheet-close");
  const btnMobileSheetHandle = document.getElementById("mobile-sheet-handle");
  const btnMobileTarot = document.getElementById("btn-mobile-tarot");

  // Sky Key Interactive Brass Compass Measurement Refs
  const btnTopCompass = document.getElementById("btn-top-compass");
  const btnMobileCompass = document.getElementById("btn-mobile-compass");
  const btnFsCompass = document.getElementById("btn-fs-compass");
  const btnCompassMeasure = document.getElementById("btn-compass-measure");
  const stCompassBarEl = document.getElementById("st-compass-bar");
  const compassSlotABtn = document.getElementById("compass-slot-a");
  const compassSlotBBtn = document.getElementById("compass-slot-b");
  const compassSlotAValEl = document.getElementById("compass-slot-a-val");
  const compassSlotBValEl = document.getElementById("compass-slot-b-val");
  const stCompassReadoutEl = document.getElementById("st-compass-readout");
  const compassSepDegEl = document.getElementById("compass-sep-deg");
  const compassAspectValEl = document.getElementById("compass-aspect-val");
  const btnCompassSwap = document.getElementById("btn-compass-swap");
  const btnCompassClear = document.getElementById("btn-compass-clear");
  const btnCompassDone = document.getElementById("btn-compass-done");
  const stCompassConstellationsEl = document.getElementById("st-compass-constellations");
  const skyCompassPillEl = document.getElementById("sky-compass-pill");
  const skyCompassPillTextEl = document.getElementById("sky-compass-pill-text");
  const btnSkyCompassSwap = document.getElementById("btn-sky-compass-swap");
  const btnSkyCompassClear = document.getElementById("btn-sky-compass-clear");
  const compassDrawerEl = document.getElementById("compass-drawer");
  const compassTraySlotABtn = document.getElementById("compass-tray-slot-a");
  const compassTraySlotBBtn = document.getElementById("compass-tray-slot-b");
  const compassTrayAValEl = document.getElementById("compass-tray-a-val");
  const compassTrayBValEl = document.getElementById("compass-tray-b-val");
  const btnCompassTraySwap = document.getElementById("btn-compass-tray-swap");
  const btnCompassTrayClear = document.getElementById("btn-compass-tray-clear");
  const btnCompassTrayClose = document.getElementById("btn-compass-tray-close");
  const compassTrayQuickPickEl = document.getElementById("compass-tray-quickpick");
  const compassInsightBadgeEl = document.getElementById("compass-insight-badge");
  const compassInsightAnglesEl = document.getElementById("compass-insight-angles");
  const compassInsightMeaningEl = document.getElementById("compass-insight-meaning");
  const compassInsightExistingEl = document.getElementById("compass-insight-existing");

  // Unobstructed Zoom Whisper Pill
  const skyZoomPillEl = document.getElementById("sky-zoom-pill");
  const skyZoomReadoutEl = document.getElementById("sky-zoom-readout");
  const btnSkyZoomPanels = document.getElementById("btn-sky-zoom-panels");
  const btnSkyZoomReset = document.getElementById("btn-sky-zoom-reset");
  let zoomPanelsPinned = false;

  // 3-Level Nested Sheet Navigation & Pullable Detent State
  const sheetNav = {
    level: 0,
    panelId: null,
    sourcePanelId: null,
    itemKey: null,
    savedScrollTop: 0,
  };
  let sheetDetent = "half";

  // Interactive Live 2-Point Compass Measurement State
  const compassState = {
    active: false,
    openedByReading: false,
    armedSlot: "A",
    pointA: null,
    pointB: null,
    prevAtlasStack: [],
    prevInspected: null,
    traversal: {
      active: false,
      t: null,
      entityIndex: null,
      name: "",
    },
  };

  const fsControlBar = document.getElementById("fs-control-bar");
  const btnFsLayerGold = document.getElementById("btn-fs-layer-gold");
  const btnFsAspects = document.getElementById("btn-fs-aspects");
  const btnFsHideUi = document.getElementById("btn-fs-hide-ui");
  const btnFsRevealUi = document.getElementById("btn-fs-reveal-ui");
  const compassLiveDiagramEl = document.getElementById("compass-live-diagram");
  const skyCompassArcLabelEl = document.getElementById("sky-compass-arc-label");
  const fsVeilBtns = Array.from(document.querySelectorAll("[data-fs-veil]"));
  const fsPresetBtns = Array.from(document.querySelectorAll("[data-fs-preset]"));
  const fsToolsDockEl = document.getElementById("fs-tools-dock");
  const fsToolBtns = Array.from(document.querySelectorAll("[data-fs-panel]"));
  const fsFloatingPanelEl = document.getElementById("fs-floating-panel");
  const fsFloatingTitleEl = document.getElementById("fs-floating-title");
  const fsFloatingClockEl = document.getElementById("fs-floating-clock");
  const fsFloatingBodyEl = document.getElementById("fs-floating-body");
  const btnFsPanelClose = document.getElementById("btn-fs-panel-close");
  const fsModeBtns = Array.from(document.querySelectorAll("[data-fs-mode]"));
  const fsViewBtns = Array.from(document.querySelectorAll("[data-fs-view]"));
  const btnFsRx = document.getElementById("btn-fs-rx");

  // Unlock subtle Web Audio cues on first gesture anywhere
  const unlockAudioOnce = () => {
    soundEngine.unlock();
  };
  window.addEventListener("pointerdown", unlockAudioOnce, { once: true, passive: true });
  window.addEventListener("keydown", unlockAudioOnce, { once: true, passive: true });

  // Pause ambient yoga soundscape & UI audio automatically when switching apps/tabs on mobile
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || document.visibilityState === "hidden") {
      soundEngine.suspend();
    } else {
      soundEngine.resume();
    }
  });

  function syncSoundButtons() {
    const muted = soundEngine.isMuted();
    for (const btn of soundToggleBtns) {
      btn.setAttribute("aria-pressed", String(muted));
      btn.classList.toggle("is-muted", muted);
      btn.title = muted ? "Unmute celestial UI sounds" : "Mute celestial UI sounds";
      const host = btn.querySelector(".ui-glyph-host");
      if (host) {
        const sz = Number(host.dataset.uiGlyphSize) || 14;
        host.innerHTML = svgUiGlyph(muted ? "soundOff" : "soundOn", { size: sz });
      }
    }
    mobileInstruments?.syncViewState?.({ soundMuted: muted });
  }
  for (const btn of soundToggleBtns) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      soundEngine.unlock();
      const nowMuted = soundEngine.toggleMuted();
      syncSoundButtons();
      if (!nowMuted) soundEngine.play("themeShift");
      spawnTapRipple(e, { variant: "gold" });
    });
  }

  let shareToastTimer = null;
  function showShareToast(msg) {
    if (!shareToastEl) return;
    shareToastEl.textContent = msg;
    shareToastEl.hidden = false;
    shareToastEl.classList.add("is-visible");
    if (shareToastTimer) clearTimeout(shareToastTimer);
    shareToastTimer = setTimeout(() => {
      shareToastEl.classList.remove("is-visible");
      setTimeout(() => { if (!shareToastEl.classList.contains("is-visible")) shareToastEl.hidden = true; }, 260);
    }, 2600);
  }

  async function shareTarotCard() {
    soundEngine.play("viewSwitch");
    const isCapacitorOrigin = isNativeCapacitor() || window.location?.protocol === "capacitor:";
    const url = isCapacitorOrigin
      ? new URL("https://www.pathfindr.world/heavens/")
      : new URL(window.location.href);
    url.searchParams.set("view", "tarot");
    url.searchParams.set("mode", activeMode === "birth" ? "birth" : "local");
    url.searchParams.set("preset", activePresetId);
    if (activeDuneShowing && activePresetId === "DUNE_TAROT") {
      url.searchParams.set("theater", activeDuneShowing.theaterName);
      url.searchParams.set("city", activeDuneShowing.cityLabel);
      url.searchParams.set("lat", activeDuneShowing.latDeg.toFixed(4));
      url.searchParams.set("lon", activeDuneShowing.lonDeg.toFixed(4));
      url.searchParams.set("date", activeDuneShowing.dateStr);
      url.searchParams.set("time", String(activeDuneShowing.timeStr || "19:00").slice(0, 5));
      if (activeDuneShowing.ianaTz) url.searchParams.set("ianaTz", activeDuneShowing.ianaTz);
    }
    const title = activeDuneShowing && activePresetId === "DUNE_TAROT"
      ? `The Stars Over ${activeDuneShowing.theaterName} — Dune Tarot`
      : (activeMode === "birth"
        ? "My Birth Sky — Map of the Heavens"
        : "Map of the Heavens — Live Celestial Tarot");
    const text = activeDuneShowing && activePresetId === "DUNE_TAROT"
      ? `The exact stars over ${activeDuneShowing.theaterName} (${activeDuneShowing.cityLabel}) for Dune · ${formatDuneShowtimePill(activeDuneShowing.dateStr, activeDuneShowing.timeStr, activeDuneShowing.tzLabel)}.`
      : (activeMode === "birth"
        ? `${natalChart?.sunSign?.name || ""} Sun · ${natalChart?.moonSign?.name || ""} Moon · ${natalChart?.risingSign?.name || ""} Rising celestial plate.`
        : `Live celestial sky over ${localProfile.label}.`);
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: url.toString() });
        showShareToast("Celestial card shared");
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.toString());
        showShareToast("Card link copied · Ready to share");
        return;
      }
    } catch (err) {
      // User cancelled share or clipboard blocked
      if (isNativeIOS() && err?.name === "AbortError") return;
    }
    if (!isNativeIOS()) {
      showShareToast("Tarot plate ready — copy the URL to share");
    }
  }

  function restorePanelsToDesktopHome() {
    // Always enforce exact canonical order so returning from Full-Screen or Mobile Sheets
    // NEVER scrambles the left or right sidebar sequence!
    if (drawerSurveyBody) {
      const leftCanonical = [
        placeFinishPopover,
        stVeilPlateEl,
        skyDemoStageEl,
        stReadingPlateEl,
        stPrimerPlateEl,
        stKeyPlateEl,
      ];
      for (const el of leftCanonical) {
        if (el) drawerSurveyBody.appendChild(el);
      }
      if (placeFinishPopover) placeFinishPopover.hidden = !placePopoverOpen;
      if (stReadingPlateEl) stReadingPlateEl.hidden = false;
      if (stPrimerPlateEl) stPrimerPlateEl.hidden = false;
      if (stKeyPlateEl) stKeyPlateEl.hidden = false;
    }
    if (rightContentNode) {
      const rightCanonical = [
        stNatalPlateEl,
        stEphemerisPlateEl,
        stMiniInsetPlateEl,
        stTransitsPlateEl,
      ];
      for (const el of rightCanonical) {
        if (el) rightContentNode.appendChild(el);
      }
      if (stNatalPlateEl) stNatalPlateEl.hidden = false;
      if (stEphemerisPlateEl) stEphemerisPlateEl.hidden = false;
      if (stMiniInsetPlateEl) stMiniInsetPlateEl.hidden = false;
      if (stTransitsPlateEl) stTransitsPlateEl.hidden = !stearnsMargins.isTransitsExpanded();
    }
    if (studioRailEl && stageEl && studioRailEl.parentElement !== stageEl) {
      stageEl.appendChild(studioRailEl);
    }
  }

  let cachedMobileRestingHalfH = null;
  let mobileSheetCustomHeightPx = null;
  let mobileDynamicFrameActive = false;
  let mobileSheetAnimRaf = null;
  let mobileSheetDragging = false;
  let mobileSheetCurrentH = 0;
  let mobileSheetLastExpandedH = null;
  let mobileSheetActiveMetrics = null;

  function cancelMobileSheetAnimation() {
    if (mobileSheetAnimRaf !== null) {
      cancelAnimationFrame(mobileSheetAnimRaf);
      mobileSheetAnimRaf = null;
    }
    mobileSheetEl?.classList?.remove("is-animating");
    document.body.classList.remove("is-mobile-sheet-dragging");
  }

  function snapshotMobileSheetMetrics() {
    const vh = Math.max(480, Math.round(window.visualViewport?.height || window.innerHeight || 844));
    const dockRect = mobileGlyphDockEl?.getBoundingClientRect?.();
    const dockH = (dockRect && dockRect.height > 20) ? Math.ceil(dockRect.height) : 52;
    const topSafePx = getMobileFixedTopSafePx();
    // Always read pure unshrunk resting aperture bounds (ZERO feedback loop on URL-bar resize!)
    const restAp = engine?.getRestingApertureState?.();
    const restingClearBottomY = toFiniteNumberOrNull(restAp?.restingClearBottomY)
      ?? Math.round(vh * 0.72);
    const maxClearH = Math.max(76, Math.floor(vh - dockH - restingClearBottomY));
    if (cachedMobileRestingHalfH !== maxClearH) {
      cachedMobileRestingHalfH = maxClearH;
      document.documentElement?.style?.setProperty("--m-zero-clip-max-h", `${maxClearH}px`);
    }
    const desiredHalf = activeMobileSheet === "time"
      ? Math.min(184, maxClearH)
      : maxClearH;
    // Reserve >= 158px above the sheet for the dynamically scaled mini-map + NORTH/SOUTH HORIZON labels!
    const maxExpandedH = Math.max(desiredHalf, Math.floor(vh - dockH - topSafePx - 158));
    const sheetHeadH = Math.ceil((mobileSheetEl?.querySelector?.(".mobile-sheet-head")?.offsetHeight || 52) + 2);
    const peekH = Math.max(54, Math.min(68, sheetHeadH));
    return {
      vh,
      dockH,
      topSafePx,
      restingClearBottomY,
      peek: peekH,
      half: desiredHalf,
      full: maxExpandedH,
    };
  }

  function applyMobileSheetMotionFrame(visibleH, metrics, { isActiveMotion = true } = {}) {
    if (!mobileSheetEl || !metrics) return;
    const clampedH = Math.max(metrics.peek, Math.min(metrics.full, visibleH));
    mobileSheetCurrentH = clampedH;
    document.body.classList.toggle("is-mobile-sheet-dragging", Boolean(isActiveMotion));
    if (isActiveMotion) {
      // 100% GPU-composited translate3d + clip-path during active drag & spring motion:
      // ZERO height reflow, ZERO ResizeObserver fire, ZERO dock bleed!
      const ty = Math.max(0, metrics.full - clampedH);
      mobileSheetEl.style.setProperty("--sheet-h", `${metrics.full}px`);
      document.body.style.setProperty("--active-sheet-h", `${clampedH}px`);
      mobileSheetEl.style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0)`;
      mobileSheetEl.style.clipPath = `inset(0px 0px ${ty.toFixed(2)}px 0px)`;
      mobileSheetEl.style.webkitClipPath = `inset(0px 0px ${ty.toFixed(2)}px 0px)`;
      if (mobileSheetBodyEl) {
        const bodyFade = Math.max(0, Math.min(1, (clampedH - (metrics.peek + 6)) / 64));
        mobileSheetBodyEl.style.opacity = bodyFade < 0.995 ? bodyFade.toFixed(3) : "";
      }
    }
    syncMobileDynamicMapScale(clampedH, metrics);
    syncMobileApertureCollar();
  }

  function commitMobileSheetSettled(finalDetent, finalH, metrics) {
    const valid = finalDetent === "peek" || finalDetent === "full" ? finalDetent : "half";
    const clampedH = Math.max(metrics.peek, Math.min(metrics.full, Math.round(finalH)));
    sheetDetent = valid;
    mobileSheetCurrentH = clampedH;
    mobileSheetCustomHeightPx = valid === "full" ? clampedH : null;
    if (valid === "full") mobileSheetLastExpandedH = clampedH;
    mobileSheetActiveMetrics = null;
    document.body.classList.remove("is-mobile-sheet-dragging");
    if (mobileSheetEl) {
      mobileSheetEl.classList.remove("is-dragging", "is-animating");
      mobileSheetEl.dataset.detent = valid;
      mobileSheetEl.style.transform = "";
      mobileSheetEl.style.clipPath = "";
      mobileSheetEl.style.webkitClipPath = "";
      mobileSheetEl.style.opacity = "";
      mobileSheetEl.style.setProperty("--sheet-h", `${clampedH}px`);
      document.body.style.setProperty("--active-sheet-h", `${clampedH}px`);
    }
    if (mobileSheetBodyEl) {
      mobileSheetBodyEl.style.opacity = "";
    }
    syncMobileDynamicMapScale(clampedH, metrics);
    syncMobileApertureCollar();
    mobileInstruments?.refreshScrollCue?.();
  }

  function animateMobileSheetToHeight(fromH, toH, { durationMs = 380, finalDetent = "full", initialVelocityPxPerSec = 0 } = {}) {
    cancelMobileSheetAnimation();
    const metrics = mobileSheetActiveMetrics || snapshotMobileSheetMetrics();
    const startH = Math.max(metrics.peek, Math.min(metrics.full, Number.isFinite(fromH) ? fromH : (mobileSheetCurrentH || metrics.peek)));
    const targetH = Math.max(metrics.peek, Math.min(metrics.full, Number.isFinite(toH) ? toH : metrics[finalDetent] || metrics.half));
    if (!mobileSheetEl || Math.abs(targetH - startH) < 2) {
      commitMobileSheetSettled(finalDetent, targetH, metrics);
      return;
    }

    // Never apply [data-detent="peek"] CSS on frame 0 — keep sheet body visible & fading smoothly until spring settles!
    if (mobileSheetEl.dataset.detent === "peek") {
      mobileSheetEl.dataset.detent = "half";
    }
    mobileSheetActiveMetrics = metrics;
    mobileSheetEl.classList.add("is-animating");
    if (finalDetent === "full") mobileSheetLastExpandedH = Math.round(targetH);

    // Critically-damped spring (zero overshoot, native iOS sheet feel, honors initial flick velocity!)
    const stiffness = durationMs >= 400 ? 210 : 280;
    const damping = 2 * Math.sqrt(stiffness) * 1.02;
    let pos = startH;
    let vel = Number.isFinite(initialVelocityPxPerSec) ? Math.max(-2800, Math.min(2800, initialVelocityPxPerSec)) : 0;
    let lastT = performance.now();

    applyMobileSheetMotionFrame(pos, metrics, { isActiveMotion: true });

    const step = (now) => {
      if (!activeMobileSheet || !mobileSheetEl || mobileSheetEl.hidden || mobileSheetDragging) {
        mobileSheetAnimRaf = null;
        mobileSheetEl?.classList?.remove("is-animating");
        return;
      }
      const dt = Math.min(0.032, Math.max(0.004, (now - lastT) / 1000));
      lastT = now;
      const force = -stiffness * (pos - targetH) - damping * vel;
      vel += force * dt;
      pos += vel * dt;

      if (Math.abs(targetH - pos) < 0.6 && Math.abs(vel) < 8) {
        mobileSheetAnimRaf = null;
        commitMobileSheetSettled(finalDetent, targetH, metrics);
        return;
      }
      applyMobileSheetMotionFrame(pos, metrics, { isActiveMotion: true });
      mobileSheetAnimRaf = requestAnimationFrame(step);
    };
    mobileSheetAnimRaf = requestAnimationFrame(step);
  }

  let preKeyboardMobileSheetH = null;
  let preKeyboardMobileDetent = null;
  let mobileBaselineViewportH = (typeof window !== "undefined" && Number.isFinite(window.innerHeight)) ? window.innerHeight : 844;

  function isVirtualKeyboardOpenInSheet() {
    if (typeof window === "undefined" || !isMobileViewport()) return false;
    const vvH = window.visualViewport?.height;
    const winH = window.innerHeight;
    const ae = document.activeElement;
    const focusedInsideSheet = Boolean(
      ae && mobileSheetEl && mobileSheetEl.contains(ae) &&
      /^(INPUT|TEXTAREA|SELECT)$/i.test(String(ae.tagName || ""))
    );
    if (!focusedInsideSheet) {
      if (Number.isFinite(winH) && winH > 400) mobileBaselineViewportH = Math.max(mobileBaselineViewportH, winH);
      return false;
    }
    const effectiveH = Number.isFinite(vvH) ? Math.min(vvH, winH) : winH;
    const iosShrunk = Number.isFinite(vvH) && Number.isFinite(winH) && (winH - vvH) > 100;
    const androidShrunk = Number.isFinite(effectiveH) && (mobileBaselineViewportH - effectiveH) > 120;
    return iosShrunk || androidShrunk;
  }

  function reclampExpandedMobileSheet() {
    if (!isMobileViewport() || !activeMobileSheet || !mobileSheetEl || mobileSheetEl.hidden) return;
    // NEVER overwrite height mid-drag or mid-spring!
    if (mobileSheetDragging || mobileSheetAnimRaf !== null) return;
    if (isVirtualKeyboardOpenInSheet()) {
      if (preKeyboardMobileSheetH === null) {
        preKeyboardMobileSheetH = Number.isFinite(mobileSheetCustomHeightPx)
          ? mobileSheetCustomHeightPx
          : (mobileSheetCurrentH || mobileSheetEl.getBoundingClientRect().height);
        preKeyboardMobileDetent = sheetDetent;
      }
      const vv = window.visualViewport;
      const vvH = Math.round(vv?.height || window.innerHeight || 520);
      const winH = Math.round(window.innerHeight || vvH);
      const vvOffsetTop = Math.round(vv?.offsetTop || 0);
      const kbBottomInset = Math.max(0, winH - vvH - vvOffsetTop);
      const dockH = kbBottomInset > 60 ? 0 : 52;
      const kbSheetH = Math.max(220, vvH - dockH - 40);
      mobileSheetEl.classList.add("is-keyboard-open");
      mobileSheetEl.style.setProperty("--sheet-kb-offset", `${kbBottomInset}px`);
      mobileSheetEl.style.setProperty("--sheet-h", `${kbSheetH}px`);
      document.body.style.setProperty("--active-sheet-h", `${kbSheetH}px`);
      mobileInstruments?.refreshScrollCue?.();
      return;
    }
    if (mobileSheetEl.classList.contains("is-keyboard-open")) {
      mobileSheetEl.classList.remove("is-keyboard-open");
      mobileSheetEl.style.removeProperty("--sheet-kb-offset");
    }
    const metrics = snapshotMobileSheetMetrics();
    const targetDetent = preKeyboardMobileDetent || sheetDetent;
    if (targetDetent !== "full" && preKeyboardMobileSheetH === null) return;
    const restoreH = preKeyboardMobileSheetH !== null ? preKeyboardMobileSheetH : (
      Number.isFinite(mobileSheetCustomHeightPx)
        ? mobileSheetCustomHeightPx
        : (mobileSheetCurrentH || mobileSheetEl.getBoundingClientRect().height)
    );
    preKeyboardMobileSheetH = null;
    preKeyboardMobileDetent = null;
    const clampedH = Math.max(metrics.half, Math.min(metrics.full, Math.round(restoreH)));
    commitMobileSheetSettled(targetDetent === "half" ? "half" : "full", clampedH, metrics);
  }

  function getMobileFixedTopSafePx() {
    const edgeEl = document.getElementById("mobile-edge-timeline");
    const whisperEl = document.getElementById("mobile-focus-whisper");
    let topSafe = 146;
    if (edgeEl && !edgeEl.hidden) {
      const r = edgeEl.getBoundingClientRect();
      if (r.bottom > 80) topSafe = Math.max(topSafe, Math.ceil(r.bottom + 5));
    }
    if (whisperEl && !whisperEl.hidden) {
      const wr = whisperEl.getBoundingClientRect();
      if (wr.bottom > topSafe) topSafe = Math.ceil(wr.bottom + 5);
    }
    return topSafe;
  }

  function computeMobileZeroClipHeightPx({ forceRemeasure = false } = {}) {
    if (!forceRemeasure && (mobileSheetDragging || mobileSheetAnimRaf !== null) && Number.isFinite(cachedMobileRestingHalfH) && cachedMobileRestingHalfH >= 76) {
      return cachedMobileRestingHalfH;
    }
    const vh = Math.max(480, Math.round(window.visualViewport?.height || window.innerHeight || 844));
    const dockRect = mobileGlyphDockEl?.getBoundingClientRect?.();
    const dockH = (dockRect && dockRect.height > 20) ? Math.ceil(dockRect.height) : 52;
    const restAp = engine?.getRestingApertureState?.();
    const restingClearBottomY = toFiniteNumberOrNull(restAp?.restingClearBottomY)
      ?? Math.round(vh * 0.72);
    const maxClearH = Math.max(76, Math.floor(vh - dockH - restingClearBottomY));
    if (cachedMobileRestingHalfH !== maxClearH) {
      cachedMobileRestingHalfH = maxClearH;
      document.documentElement?.style?.setProperty("--m-zero-clip-max-h", `${maxClearH}px`);
    }
    return maxClearH;
  }

  function getMobileDetentHeights() {
    const metrics = mobileSheetActiveMetrics || snapshotMobileSheetMetrics();
    return {
      peek: metrics.peek,
      half: metrics.half,
      full: metrics.full,
    };
  }

  function syncMobileDynamicMapScale(currentSheetH = null, metricsOverride = null) {
    const isMotion = Boolean(mobileSheetDragging || mobileSheetAnimRaf !== null);
    if (!isMobileViewport() || isGuidedTourOpen || isPrintStudioOpen || isTarotIntro || !activeMobileSheet || !mobileSheetEl || mobileSheetEl.hidden) {
      if (mobileDynamicFrameActive) {
        mobileDynamicFrameActive = false;
        engine.setMobileSheetDynamicFrame?.(null);
      }
      if (appView === "wheel" && natalWheelController) {
        const b = engine.getPosterScreenBounds?.();
        if (b) natalWheelController.syncBounds(b, { dynamicFrame: null, isActiveMotion: false });
      }
      return;
    }
    const metrics = metricsOverride || mobileSheetActiveMetrics || snapshotMobileSheetMetrics();
    const sheetH = toFiniteNumberOrNull(currentSheetH) ?? mobileSheetCurrentH ?? mobileSheetEl.getBoundingClientRect().height;
    // Exact bottom edge available for sky disc & wheel: vh - dockH - sheetH (ZERO mismatched offsets!).
    const botEdgePx = Math.max(metrics.topSafePx + 124, Math.floor(metrics.vh - metrics.dockH - sheetH));
    if (botEdgePx >= metrics.restingClearBottomY) {
      if (mobileDynamicFrameActive) {
        mobileDynamicFrameActive = false;
        engine.setMobileSheetDynamicFrame?.(null);
      }
      if (appView === "wheel" && natalWheelController) {
        const b = engine.getPosterScreenBounds?.();
        if (b) natalWheelController.syncBounds(b, { dynamicFrame: null, isActiveMotion: isMotion });
      }
      return;
    }
    mobileDynamicFrameActive = true;
    const dynFrame = { topSafePx: metrics.topSafePx, bottomEdgePx: botEdgePx };
    engine.setMobileSheetDynamicFrame?.(dynFrame);
    if (appView === "wheel" && natalWheelController) {
      const b = engine.getPosterScreenBounds?.();
      if (b) natalWheelController.syncBounds(b, { dynamicFrame: dynFrame, isActiveMotion: isMotion });
    }
  }

  function setMobileSheetDetent(detent, { silent = false, customHeightPx = null } = {}) {
    cancelMobileSheetAnimation();
    const valid = detent === "peek" || detent === "full" ? detent : "half";
    const metrics = snapshotMobileSheetMetrics();
    const targetH = (valid === "full" && Number.isFinite(customHeightPx))
      ? Math.max(metrics.half, Math.min(metrics.full, Math.round(customHeightPx)))
      : metrics[valid];
    syncMobileStageShift();
    commitMobileSheetSettled(valid, targetH, metrics);
    if (activeMobileSheet !== "time" && studioRailEl && stageEl && studioRailEl.parentElement !== stageEl) {
      stageEl.appendChild(studioRailEl);
    }
    if (!silent) soundEngine.play("tapSoft");
  }

  function clearMobileDetailSlot({ parkBack = true } = {}) {
    if (!mobileSheetDetailSlotEl) return;
    if (parkBack) {
      while (mobileSheetDetailSlotEl.firstChild) {
        const ch = mobileSheetDetailSlotEl.firstChild;
        if (mobileFoliosEl) mobileFoliosEl.appendChild(ch);
        else break;
      }
    }
    mobileSheetDetailSlotEl.hidden = true;
  }

  function getBackLabelForPanel(panelId) {
    if (panelId === "aspects") return "Back to Aspects";
    if (panelId === "chart") return "Back to Chart";
    if (panelId === "skykey") return "Back to Sky Key";
    if (panelId === "reading") return "Back to Overview";
    return "Back to Overview";
  }

  function collapseFocusedItem({ silent = false, forceReading = false } = {}) {
    stearnsMargins.clearReadingContext();
    if (compassState.active && compassState.openedByReading) {
      setCompassMeasureActive(false, { silent: true });
    }
    if (activeDemo && !isGuidedTourOpen) {
      clearSkyDemo({ preservePersonalOverlay: true });
    }
    resetFilterFlags();
    selectedSkyKeyEntities.clear();
    stearnsMargins.setSelectedSymbols?.([]);
    atlasStack = [];
    inspectedEntityIndex = null;
    engine.focus.clear();
    engine.setSelectionReticle?.(null);
    engine.setHorizonPull?.(null);
    natalWheelController?.clearSelection?.();
    if (fsFloatingTitleEl && activeFsPanel === "reading") {
      fsFloatingTitleEl.textContent = activeMode === "birth" ? "BIRTH SKY" : "DAILY READING";
    }

    if (isMobileViewport() && activeMobileSheet) {
      clearMobileDetailSlot({ parkBack: true });
      if (activeMobileSheet === "reading") {
        if (stReadingPlateEl && mobileSheetSlotEl) {
          stReadingPlateEl.hidden = false;
          mobileSheetSlotEl.appendChild(stReadingPlateEl);
        }
        if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = false;
        if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = true;
        if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = true;
      } else if (activeMobileSheet === "aspects") {
        if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = false;
        if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = true;
        if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = true;
        stearnsMargins.renderMobileAspectsPane?.(mobileAspectsPaneEl);
      } else if (activeMobileSheet === "chart" || activeMobileSheet === "skykey") {
        if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = false;
        if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = true;
        if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = true;
      }
      if (mobileSheetBodyEl) {
        mobileSheetBodyEl.scrollTop = sheetNav.savedScrollTop || 0;
      }
      sheetNav.level = 1;
      sheetNav.itemKey = null;
      sheetNav.sourcePanelId = activeMobileSheet;
    } else if (isMobileViewport() && forceReading) {
      openMobileSheet("reading", { toggle: false, detent: "half" });
      sheetNav.level = 1;
      sheetNav.itemKey = null;
    } else if (!isMobileViewport() && activeFsPanel && fsFloatingBodyEl) {
      const returnPanel = forceReading ? "reading" : (fsReturnPanelId || "reading");
      fsReturnPanelId = null;
      openFsFloatingPanel(returnPanel, { toggle: false });
      sheetNav.level = 1;
      sheetNav.itemKey = null;
    } else if (!isMobileViewport() && forceReading && isFullScreenMode) {
      openFsFloatingPanel("reading", { toggle: false });
      sheetNav.level = 1;
      sheetNav.itemKey = null;
    } else {
      sheetNav.level = 0;
      sheetNav.itemKey = null;
    }

    mobileInstruments?.syncFocusContext?.(null);
    if (isMobileViewport() && activeMobileSheet && mobileSheetBodyEl) {
      mobileInstruments?.triggerChalkboardTwinkle?.(mobileSheetBodyEl);
    }
    syncAllStackViews();
    if (!silent) soundEngine.play("panelClose");
  }

  function closeMobileSheet({ silent = false } = {}) {
    if (!activeMobileSheet) return;
    if (activeMobileSheet === "journal") {
      calendarJournalController?.flushPendingSave?.();
    }
    cancelMobileSheetAnimation();
    activeMobileSheet = null;
    sheetNav.level = 0;
    sheetNav.panelId = null;
    sheetNav.sourcePanelId = null;
    sheetNav.itemKey = null;
    sheetNav.savedScrollTop = 0;
    clearMobileDetailSlot({ parkBack: true });
    if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = false;
    if (stearnsMargins?.hasActiveReadingContext?.()) {
      stearnsMargins.clearReadingContext();
      if (activeDemo && !isGuidedTourOpen && !compassState.active) {
        clearSkyDemo({ preservePersonalOverlay: true });
      }
    }
    if (mobileSheetEl) {
      mobileSheetEl.classList.remove("is-open", "is-dragging", "is-animating", "is-reading-scrolled");
      mobileSheetEl.hidden = true;
      mobileSheetEl.style.transform = "";
      mobileSheetEl.style.clipPath = "";
      mobileSheetEl.style.webkitClipPath = "";
      mobileSheetEl.style.opacity = "";
      delete mobileSheetEl.dataset.detent;
      delete mobileSheetEl.dataset.panel;
    }
    if (mobileCalendarJournalPaneEl) mobileCalendarJournalPaneEl.hidden = true;
    if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = true;
    preKeyboardMobileSheetH = null;
    if (mobileSheetBodyEl) mobileSheetBodyEl.style.opacity = "";
    mobileSheetDragging = false;
    mobileSheetCurrentH = 0;
    mobileSheetActiveMetrics = null;
    mobileSheetCustomHeightPx = null;
    if (mobileDynamicFrameActive) {
      mobileDynamicFrameActive = false;
      engine.setMobileSheetDynamicFrame?.(null);
    }
    document.body.classList.remove("is-mobile-sheet-dragging");
    if (appView === "wheel" && natalWheelController) {
      const b = engine.getPosterScreenBounds?.();
      if (b) natalWheelController.syncBounds(b, { dynamicFrame: null, isActiveMotion: false });
    }
    if (mobileSheetBackdropEl) mobileSheetBackdropEl.hidden = true;
    document.body.classList.remove("has-mobile-sheet");
    mobileInstruments?.setTextDialOpen?.(false);
    mobileInstruments?.clearSkyKeySearch?.();
    if (studioRailEl && stageEl && studioRailEl.parentElement !== stageEl) {
      stageEl.appendChild(studioRailEl);
    }
    for (const b of mobileDockBtns) {
      b.classList.remove("is-active");
      b.setAttribute("aria-selected", "false");
    }
    if (!isMobileViewport()) {
      restorePanelsToDesktopHome();
    }
    syncMobileStageShift();
    if (!silent) soundEngine.play("panelClose");
  }

  function openMobileSheet(panelId, { toggle = true, detent = null, customHeightPx = null } = {}) {
    if (!isMobileViewport() || !mobileSheetEl || !mobileSheetSlotEl) return;
    if (toggle && activeMobileSheet === panelId) {
      if (sheetDetent === "peek") {
        const hMap = getMobileDetentHeights();
        const restoreH = Number.isFinite(mobileSheetLastExpandedH)
          ? Math.max(hMap.half, Math.min(hMap.full, mobileSheetLastExpandedH))
          : hMap.full;
        animateMobileSheetToHeight(hMap.peek, restoreH, { durationMs: 360, finalDetent: "full" });
        soundEngine.play("tapSoft");
        return;
      }
      closeMobileSheet();
      return;
    }
    if (isTarotIntro) {
      enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
    }
    // Preserve current expanded reading height when switching tabs or focusing an aspect/item!
    if (activeMobileSheet === "journal" && panelId !== "journal") {
      calendarJournalController?.flushPendingSave?.();
    }
    const wasAlreadyOpen = Boolean(activeMobileSheet);
    const prevDetent = sheetDetent;
    const prevCustomH = mobileSheetCustomHeightPx;
    // On mobile, Sky Key and Chart work seamlessly WITH Brass Compass inline so users can pick points directly;
    // close Compass only when switching to non-pickable sheets (Reading, Aspects, Time, Views).
    const supportsInlineCompass = panelId === "skykey" || panelId === "chart";
    if (compassState.active && !supportsInlineCompass) {
      setCompassMeasureActive(false, { silent: true });
    }
    mobileInstruments?.closeAllPopovers?.();
    if (panelId !== "skykey") {
      mobileInstruments?.clearSkyKeySearch?.();
    }
    activeMobileSheet = panelId;
    sheetNav.level = 1;
    sheetNav.panelId = panelId;
    sheetNav.sourcePanelId = panelId;
    sheetNav.itemKey = null;
    sheetNav.savedScrollTop = 0;
    clearMobileDetailSlot({ parkBack: true });
    mobileSheetSlotEl.hidden = false;

    document.body.classList.add("has-mobile-sheet");
    mobileSheetEl.hidden = false;
    mobileSheetEl.classList.add("is-open");
    mobileSheetEl.classList.remove("is-reading-scrolled");
    mobileSheetEl.dataset.panel = panelId;
    if (mobileSheetBackdropEl) mobileSheetBackdropEl.hidden = false;

    for (const b of mobileDockBtns) {
      const active = b.dataset.dockPanel === panelId;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    }

    // Hide optional dedicated panes first
    if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = panelId !== "views";
    if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = panelId !== "aspects";
    if (mobileCalendarJournalPaneEl) mobileCalendarJournalPaneEl.hidden = panelId !== "journal";
    mobileSheetSlotEl.hidden = panelId === "views" || panelId === "aspects" || panelId === "journal";

    // Park previously mounted children safely inside hidden mobileFoliosEl before mounting requested panel
    while (mobileSheetSlotEl.firstChild) {
      const ch = mobileSheetSlotEl.firstChild;
      if (ch === studioRailEl && stageEl) {
        studioRailEl.hidden = true;
        stageEl.appendChild(ch);
      } else if (mobileFoliosEl) mobileFoliosEl.appendChild(ch);
      else break;
    }
    if (panelId !== "time" && studioRailEl) {
      studioRailEl.hidden = true;
      if (stageEl && studioRailEl.parentElement !== stageEl) {
        stageEl.appendChild(studioRailEl);
      }
      mobileInstruments?.closeEdgeTimeline?.();
    }

    const titles = {
      reading: activeMode === "birth" ? "Birth Sky" : "Reading",
      aspects: activeMode === "birth" ? "Natal Aspects" : "Aspects",
      chart: "Chart",
      skykey: "Sky Key",
      time: "Timeline",
      journal: "Calendar & Journal",
      views: "Folio",
    };
    if (mobileSheetTitleEl) mobileSheetTitleEl.textContent = titles[panelId] || "Heavens";
    stearnsMargins.setReadingBackLabel?.(getBackLabelForPanel(panelId));

    // Render panel content BEFORE starting the GPU spring so frame 0 has zero layout stall!
    if (panelId === "reading") {
      if (skyDemoStageEl && !skyDemoStageEl.hidden) mobileSheetSlotEl.appendChild(skyDemoStageEl);
      if (stReadingPlateEl) { stReadingPlateEl.hidden = false; mobileSheetSlotEl.appendChild(stReadingPlateEl); }
      stearnsMargins.renderReadingInsert();
    } else if (panelId === "aspects") {
      stearnsMargins.renderMobileAspectsPane(mobileAspectsPaneEl);
    } else if (panelId === "chart") {
      if (stNatalPlateEl) { stNatalPlateEl.hidden = false; mobileSheetSlotEl.appendChild(stNatalPlateEl); }
      // Keep deep-sky constellation inset canvas (`#st-mini-inset-plate`) parked out of Mobile Natal Chart
      // so measuring with Compass & scrolling down inside Chart never draws a stray constellation canvas!
      if (stMiniInsetPlateEl && mobileFoliosEl && stMiniInsetPlateEl.parentElement !== mobileFoliosEl) {
        stMiniInsetPlateEl.hidden = true;
        mobileFoliosEl.appendChild(stMiniInsetPlateEl);
      }
      stearnsMargins.renderNatalFolio();
    } else if (panelId === "skykey") {
      if (stEphemerisPlateEl) { stEphemerisPlateEl.hidden = false; mobileSheetSlotEl.appendChild(stEphemerisPlateEl); }
      if (stKeyPlateEl) {
        stKeyPlateEl.hidden = false;
        const keyDetails = document.getElementById("st-key-details");
        if (keyDetails) keyDetails.open = true;
        mobileSheetSlotEl.appendChild(stKeyPlateEl);
      }
      stearnsMargins.renderEphemerisGrid?.();
    } else if (panelId === "time") {
      if (studioRailEl) {
        studioRailEl.hidden = false;
        mobileSheetSlotEl.appendChild(studioRailEl);
      }
      requestAnimationFrame(() => {
        cachedVernierTrackW = 0;
        syncVernierNeedle(renderedOffset);
      });
      setTimeout(() => {
        cachedVernierTrackW = 0;
        syncVernierNeedle(renderedOffset);
      }, 360);
    } else if (panelId === "journal") {
      if (mobileCalendarJournalPaneEl) {
        mobileCalendarJournalPaneEl.hidden = false;
        calendarJournalController?.renderMobile?.();
      }
    } else if (panelId === "views") {
      syncAppViewButtons();
    }

    if (mobileSheetBodyEl) {
      mobileSheetBodyEl.scrollTop = 0;
    }

    const resolvedDetent = panelId === "time"
      ? "half"
      : (detent || (wasAlreadyOpen ? (prevDetent === "half" ? "half" : "full") : "full"));
    const explicitTourH = Number.isFinite(customHeightPx) && customHeightPx > 120 ? Math.round(customHeightPx) : null;
    const shouldSpringOpen = !explicitTourH && (!wasAlreadyOpen || prevDetent === "peek") && resolvedDetent === "full" && panelId !== "time";
    syncMobileStageShift();
    if (explicitTourH !== null) {
      setMobileSheetDetent("full", { silent: true, customHeightPx: explicitTourH });
    } else if (shouldSpringOpen) {
      const metrics = snapshotMobileSheetMetrics();
      const targetH = (wasAlreadyOpen && prevDetent === "peek" && Number.isFinite(mobileSheetLastExpandedH))
        ? Math.max(metrics.half, Math.min(metrics.full, mobileSheetLastExpandedH))
        : metrics.full;
      mobileSheetActiveMetrics = metrics;
      animateMobileSheetToHeight(metrics.peek, targetH, { durationMs: 420, finalDetent: "full" });
    } else {
      setMobileSheetDetent(resolvedDetent, {
        silent: true,
        customHeightPx: resolvedDetent === "full" && wasAlreadyOpen ? prevCustomH : null,
      });
    }
    soundEngine.play("panelOpen");
  }

  function attachMobileSheetGestures() {
    if (!mobileSheetEl || !mobileSheetHeadEl) return;
    let dragging = false;
    let dragPointerId = null;
    let startY = 0;
    let startH = 0;
    let lastDraggedH = 0;
    let lastY = 0;
    let lastT = 0;
    let vyEma = 0; // px/ms (+ down, - up), EMA-smoothed
    let moved = false;
    let dragMetrics = null;
    let pendingMoveH = null;
    let moveRafId = null;

    const flushDragFrame = () => {
      moveRafId = null;
      if (!dragging || pendingMoveH === null || !dragMetrics) return;
      applyMobileSheetMotionFrame(pendingMoveH, dragMetrics, { isActiveMotion: true });
    };

    const beginDrag = (e) => {
      if (dragging || !activeMobileSheet || !isMobileViewport()) return;
      const liveHBeforeCancel = mobileSheetAnimRaf !== null && mobileSheetCurrentH > 0
        ? mobileSheetCurrentH
        : (mobileSheetEl.getBoundingClientRect().height || mobileSheetCurrentH);
      cancelMobileSheetAnimation();

      // Snapshot layout metrics ONCE at gesture start — ZERO getBoundingClientRect() during drag!
      dragMetrics = snapshotMobileSheetMetrics();
      mobileSheetActiveMetrics = dragMetrics;

      dragging = true;
      mobileSheetDragging = true;
      dragPointerId = e.pointerId;
      startY = e.clientY;
      lastY = e.clientY;
      lastT = performance.now();
      vyEma = 0;
      moved = false;
      startH = Math.max(dragMetrics.peek, Math.min(dragMetrics.full, Math.round(liveHBeforeCancel)));
      lastDraggedH = startH;
      pendingMoveH = startH;

      // Clear peek attribute before dragging up so body becomes visible & smoothly fades in as sheet rises!
      if (mobileSheetEl.dataset.detent === "peek") {
        mobileSheetEl.dataset.detent = "half";
      }
      mobileSheetEl.classList.add("is-dragging");
      applyMobileSheetMotionFrame(startH, dragMetrics, { isActiveMotion: true });
      try { mobileSheetHeadEl.setPointerCapture(e.pointerId); } catch {}
    };

    const moveDrag = (e) => {
      if (!dragging || e.pointerId !== dragPointerId || !dragMetrics) return;
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      const dy = e.clientY - startY;
      if (Math.abs(dy) >= 6) moved = true;
      const dt = Math.max(4, now - lastT);
      const instVy = (e.clientY - lastY) / dt;
      // Exponential moving average filters finger jitter cleanly
      vyEma = vyEma * 0.65 + instVy * 0.35;
      lastY = e.clientY;
      lastT = now;

      const clampedH = Math.max(dragMetrics.peek, Math.min(dragMetrics.full, startH - dy));
      lastDraggedH = clampedH;
      pendingMoveH = clampedH;
      if (moveRafId === null) {
        moveRafId = requestAnimationFrame(flushDragFrame);
      }
    };

    const finishDrag = (e, { cancelled = false } = {}) => {
      if (!dragging || e.pointerId !== dragPointerId) return;
      const metrics = dragMetrics || snapshotMobileSheetMetrics();
      dragging = false;
      mobileSheetDragging = false;
      dragPointerId = null;
      if (moveRafId !== null) {
        cancelAnimationFrame(moveRafId);
        moveRafId = null;
      }
      // Decay velocity to 0 if user paused their finger for > 60ms before lifting!
      const idleMs = performance.now() - lastT;
      const finalVy = idleMs > 60 ? 0 : vyEma;
      const initialVelPxPerSec = -finalVy * 1000; // height velocity is opposite of pointer Y velocity

      // Capture dragged height BEFORE removing `is-dragging` so resting `half` max-height never snaps it back!
      const curH = moved ? lastDraggedH : mobileSheetEl.getBoundingClientRect().height;
      mobileSheetEl.classList.remove("is-dragging");
      try { mobileSheetHeadEl.releasePointerCapture(e.pointerId); } catch {}

      // On OS pointercancel (notification shade / edge swipe), safely restore startH instead of collapsing!
      if (cancelled) {
        const restoreDetent = startH <= metrics.peek + 6 ? "peek" : (startH > metrics.half + 14 ? "full" : "half");
        animateMobileSheetToHeight(curH, startH, { durationMs: 260, finalDetent: restoreDetent });
        return;
      }

      if (!moved) {
        if (sheetDetent === "peek") {
          const restoreH = Number.isFinite(mobileSheetLastExpandedH)
            ? Math.max(metrics.half, Math.min(metrics.full, mobileSheetLastExpandedH))
            : metrics.full;
          animateMobileSheetToHeight(metrics.peek, restoreH, { durationMs: 380, finalDetent: "full" });
        } else {
          if (curH > metrics.half + 12) mobileSheetLastExpandedH = Math.round(curH);
          animateMobileSheetToHeight(curH, metrics.peek, { durationMs: 320, finalDetent: "peek" });
        }
        return;
      }

      const peekThreshold = Math.max(82, Math.round(metrics.half * 0.56));
      const startedExpanded = startH > metrics.half + 24;

      // Dragging all the way to the bottom keeps the persistent minimized `peek` handle bar above the dock
      // so the user can explore the full-size sky map and drag or tap right back up cleanly!
      if (curH <= peekThreshold || (!startedExpanded && curH < metrics.half - 10 && finalVy > 0.35)) {
        animateMobileSheetToHeight(curH, metrics.peek, { durationMs: 260, finalDetent: "peek", initialVelocityPxPerSec: initialVelPxPerSec });
        return;
      }
      // Intentional fast downward flick while expanded smoothly glides to `peek` or resting `half`
      if (startedExpanded && finalVy > 0.55) {
        if (finalVy > 1.25) {
          animateMobileSheetToHeight(curH, metrics.peek, { durationMs: 320, finalDetent: "peek", initialVelocityPxPerSec: initialVelPxPerSec });
        } else {
          animateMobileSheetToHeight(curH, metrics.half, { durationMs: 280, finalDetent: "half", initialVelocityPxPerSec: initialVelPxPerSec });
        }
        return;
      }
      // Intentional upward flick smoothly glides to max expanded (keeping scaled mini-map visible below fixed top bar)
      if (finalVy < -0.45 || curH >= metrics.full - 24) {
        animateMobileSheetToHeight(curH, metrics.full, { durationMs: 280, finalDetent: "full", initialVelocityPxPerSec: initialVelPxPerSec });
        return;
      }
      // Free-rest anywhere above resting `half` so when the user lifts their finger, the sheet stays right where they left it!
      if (curH > metrics.half + 14) {
        commitMobileSheetSettled("full", curH, metrics);
        return;
      }
      animateMobileSheetToHeight(curH, metrics.half, { durationMs: 240, finalDetent: "half", initialVelocityPxPerSec: initialVelPxPerSec });
    };

    mobileSheetHeadEl.addEventListener("pointerdown", (e) => {
      if (e.target.closest?.("button:not(#mobile-sheet-handle), .mobile-sheet-title-actions")) return;
      beginDrag(e);
    });
    // Bind move/up/cancel on window so dragging off the header bar or iOS capture loss NEVER breaks tracking!
    window.addEventListener("pointermove", moveDrag, { passive: false });
    window.addEventListener("pointerup", (e) => finishDrag(e, { cancelled: false }));
    window.addEventListener("pointercancel", (e) => finishDrag(e, { cancelled: true }));
  }
  attachMobileSheetGestures();

  // Re-clamp expanded sheet height & mini-map whenever `#mobile-focus-whisper` appears or disappears (zero clipping!)
  {
    const focusWhisperNode = document.getElementById("mobile-focus-whisper");
    if (focusWhisperNode && typeof MutationObserver !== "undefined") {
      const whisperLayoutObs = new MutationObserver(() => {
        requestAnimationFrame(() => reclampExpandedMobileSheet());
      });
      whisperLayoutObs.observe(focusWhisperNode, { attributes: true, attributeFilter: ["hidden", "data-state"] });
    }
  }

  // Standalone Mobile Compass Stage (`#mobile-compass-stage`) dynamic pull-up map scaling + pull-down dismiss
  function attachMobileCompassStageGestures() {
    const cmpEl = document.getElementById("mobile-compass-stage");
    if (!cmpEl) return;
    let dragging = false;
    let ptrId = null;
    let startY = 0;
    let startH = 0;
    let lastH = 0;
    let moved = false;

    const applyCompassScale = (hPx) => {
      const vh = Math.max(480, window.innerHeight || 844);
      const resting = computeMobileZeroClipHeightPx();
      if (hPx <= resting + 4) {
        if (mobileDynamicFrameActive) {
          mobileDynamicFrameActive = false;
          engine.setMobileSheetDynamicFrame?.(null);
        }
        return;
      }
      const topSafePx = getMobileFixedTopSafePx();
      const bottomEdgePx = Math.max(topSafePx + 134, Math.floor(vh - 58 - hPx - 4));
      mobileDynamicFrameActive = true;
      engine.setMobileSheetDynamicFrame?.({ topSafePx, bottomEdgePx });
    };

    cmpEl.addEventListener("pointerdown", (e) => {
      if (!isMobileViewport() || !compassState.active || cmpEl.hidden) return;
      const isHandleOrHead = Boolean(e.target?.closest?.(".m-compass-handle, .m-compass-head"));
      if (!isHandleOrHead || e.target?.closest?.("button:not(.m-compass-handle)")) return;
      dragging = true;
      ptrId = e.pointerId;
      startY = e.clientY;
      startH = cmpEl.getBoundingClientRect().height;
      lastH = startH;
      moved = false;
      cmpEl.classList.add("is-dragging");
      try { cmpEl.setPointerCapture(e.pointerId); } catch {}
    });

    cmpEl.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerId !== ptrId) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) >= 6) moved = true;
      const hMap = getMobileDetentHeights();
      const clamped = Math.max(0, Math.min(hMap.full, Math.round(startH - dy)));
      lastH = clamped;
      cmpEl.style.maxHeight = `${clamped}px`;
      cmpEl.style.height = `${clamped}px`;
      applyCompassScale(clamped);
    });

    const endCmpDrag = (e) => {
      if (!dragging || e.pointerId !== ptrId) return;
      dragging = false;
      const curH = moved ? lastH : cmpEl.getBoundingClientRect().height;
      cmpEl.classList.remove("is-dragging");
      try { cmpEl.releasePointerCapture(e.pointerId); } catch {}
      const hMap = getMobileDetentHeights();
      if (!moved) {
        const expand = !cmpEl.classList.contains("is-expanded");
        cmpEl.classList.toggle("is-expanded", expand);
        if (expand) {
          cmpEl.style.maxHeight = `${hMap.full}px`;
          cmpEl.style.height = `${hMap.full}px`;
          applyCompassScale(hMap.full);
        } else {
          cmpEl.style.maxHeight = "";
          cmpEl.style.height = "";
          applyCompassScale(0);
        }
        return;
      }
      if (curH < Math.max(72, Math.round(hMap.half * 0.56))) {
        cmpEl.classList.remove("is-expanded");
        cmpEl.style.maxHeight = "";
        cmpEl.style.height = "";
        applyCompassScale(0);
        setCompassMeasureActive(false);
        return;
      }
      if (curH > hMap.half + 14) {
        cmpEl.classList.add("is-expanded");
        cmpEl.style.maxHeight = `${curH}px`;
        cmpEl.style.height = `${curH}px`;
        applyCompassScale(curH);
      } else {
        cmpEl.classList.remove("is-expanded");
        cmpEl.style.maxHeight = "";
        cmpEl.style.height = "";
        applyCompassScale(0);
      }
    };
    cmpEl.addEventListener("pointerup", endCmpDrag);
    cmpEl.addEventListener("pointercancel", endCmpDrag);
  }
  attachMobileCompassStageGestures();

  function parkFsFloatingChildren() {
    if (!fsFloatingBodyEl) return;
    if (isMobileViewport()) {
      while (fsFloatingBodyEl.firstChild) {
        const ch = fsFloatingBodyEl.firstChild;
        if (mobileFoliosEl) mobileFoliosEl.appendChild(ch);
        else break;
      }
    } else {
      restorePanelsToDesktopHome();
    }
  }

  function closeFsFloatingPanel({ silent = false } = {}) {
    if (!activeFsPanel) return;
    activeFsPanel = null;
    fsReturnPanelId = null;
    if (fsFloatingPanelEl) fsFloatingPanelEl.hidden = true;
    for (const b of fsToolBtns) {
      b.classList.remove("is-active");
      b.setAttribute("aria-pressed", "false");
    }
    parkFsFloatingChildren();
    if (!silent) soundEngine.play("panelClose");
  }

  function syncFsFloatingClock(readoutText = null) {
    if (!fsFloatingClockEl) return;
    let text = "";
    if (activeMode === "birth") {
      const hhmm = String(birthProfile?.timeStr || "12:00:00").slice(0, 5);
      const tz = birthProfile?.tzLabel ? ` ${birthProfile.tzLabel}` : "";
      const baseBirthText = birthProfile?.dateStr
        ? `${birthProfile.dateStr} \u00b7 ${hhmm}${tz}`
        : `${hhmm}${tz}`;
      text = (typeof readoutText === "string" && readoutText.trim() && renderedOffset >= 1)
        ? readoutText.trim()
        : baseBirthText;
    } else {
      const raw = typeof readoutText === "string" && readoutText.trim()
        ? readoutText.trim()
        : (lastReadoutText || "");
      text = raw.replace(/,\s*(?:19|20)\d{2}\b/, "");
    }
    if (fsFloatingClockEl.textContent !== text) {
      fsFloatingClockEl.textContent = text;
    }
  }

  function openFsFloatingPanel(panelId, { toggle = true } = {}) {
    if (panelId === "guide") {
      closeFsFloatingPanel({ silent: true });
      openDefaultGuidedExperience();
      return;
    }
    if (toggle && activeFsPanel === panelId) {
      closeFsFloatingPanel();
      return;
    }
    if (!fsFloatingPanelEl || !fsFloatingBodyEl) return;
    if (typeof window !== "undefined" && window.innerWidth < 1360) {
      calendarJournalController?.closeDesktop?.({ silent: true });
    }
    if (activeFsPanel) parkFsFloatingChildren();
    fsReturnPanelId = null;
    activeFsPanel = panelId;
    fsFloatingPanelEl.hidden = false;
    for (const b of fsToolBtns) {
      const on = b.dataset.fsPanel === panelId;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    fsFloatingBodyEl.textContent = "";
    const readingMode = stearnsMargins?.getReadingMode?.() || "personal";
    const readingHorizon = stearnsMargins?.getReadingHorizon?.() || timelineSpan || "24h";
    const readingPanelTitle = activeMode === "birth"
      ? "BIRTH SKY"
      : (readingMode === "global"
        ? (timelineSpan === "7d" ? "7-DAY SKY WEATHER" : (timelineSpan === "30d" ? "30-DAY SKY WEATHER" : (timelineSpan === "6h" ? "SKY WEATHER \u00b7 6H" : "SKY WEATHER")))
        : (readingHorizon === "7d" || timelineSpan === "7d" ? "7-DAY OUTLOOK" : (readingHorizon === "30d" || timelineSpan === "30d" ? "30-DAY OUTLOOK" : (readingHorizon === "now" ? "RIGHT NOW" : (timelineSpan === "6h" ? "6-HOUR READING" : "DAILY READING")))));
    const titles = {
      reading: readingPanelTitle,
      chart: "NATAL CHART",
      ephemeris: "SKY KEY",
      place: "PLACE & VIEW",
    };
    if (fsFloatingTitleEl) fsFloatingTitleEl.textContent = titles[panelId] || "FOLIO";
    syncFsFloatingClock(lastReadoutText);

    if (panelId === "reading") {
      if (skyDemoStageEl && !skyDemoStageEl.hidden) {
        fsFloatingBodyEl.appendChild(skyDemoStageEl);
      }
      if (stReadingPlateEl) {
        stReadingPlateEl.hidden = false;
        fsFloatingBodyEl.appendChild(stReadingPlateEl);
        stearnsMargins.renderReadingInsert();
      }
    } else if (panelId === "chart" && stNatalPlateEl) {
      stNatalPlateEl.hidden = false;
      fsFloatingBodyEl.appendChild(stNatalPlateEl);
      stearnsMargins.renderNatalFolio();
    } else if (panelId === "ephemeris") {
      if (stEphemerisPlateEl) { stEphemerisPlateEl.hidden = false; fsFloatingBodyEl.appendChild(stEphemerisPlateEl); }
      if (stKeyPlateEl) {
        stKeyPlateEl.hidden = false;
        const kd = document.getElementById("st-key-details");
        if (kd) kd.open = true;
        fsFloatingBodyEl.appendChild(stKeyPlateEl);
      }
      stearnsMargins.renderEphemerisGrid?.();
    } else if (panelId === "place" && placeFinishPopover) {
      placeFinishPopover.hidden = false;
      const pd = document.getElementById("st-place-details");
      if (pd) pd.open = true;
      fsFloatingBodyEl.appendChild(placeFinishPopover);
    }
    soundEngine.play("panelOpen");
  }

  function syncAppViewButtons() {
    for (const b of topViewBtns) {
      const on = b.dataset.appView === appView;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of mobileViewTileBtns) {
      const on = b.dataset.mobileView === appView;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of fsViewBtns) {
      const on = b.dataset.fsView === appView;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of introModeBtns) {
      const on = b.dataset.introMode === (activeMode === "birth" ? "birth" : "local");
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    }
  }

  function applyTarotIntroChrome() {
    document.body.classList.toggle("is-tarot-intro", isTarotIntro);
    if (tarotIntroOverlayEl) {
      tarotIntroOverlayEl.hidden = !isTarotIntro;
      tarotIntroOverlayEl.dataset.tarotSurface = tarotSurface === "in_app" ? "in_app" : "intro";
    }
    syncAppViewButtons();
    dispatchTarotSurfaceSync();
  }

  function enterExplorerFromTarot({ targetView = "sky", requestFsOnMobile = false } = {}) {
    exitSkySightIfActive({ restore: false });
    skySpinAnim = null;
    const wasIntro = isTarotIntro;
    const shouldRestoreFs = tarotFullScreenReturn || params.get("layout") !== "margins";
    tarotFullScreenReturn = false;
    isTarotIntro = false;
    appView = targetView === "relief3d" ? "relief3d" : (targetView === "wheel" ? "wheel" : "sky");
    document.body.classList.add("is-tarot-transitioning");
    applyTarotIntroChrome();

    // Smooth border dissolve into borderless Full-Screen Instrument UI (Stern-style, minimal clutter!)
    engine.setLayoutMode("stage");
    syncFrameButtons("stage");
    if (appView === "relief3d") {
      selectView("macro3q");
    } else {
      selectView("zenith");
    }

    if (wasIntro) {
      trackHeavensEvent("heavens_entered_sky", {
        target_view: appView,
        sky_mode: activeMode,
        preset: activePresetId,
      }, { funnelStep: "heavens_entered_sky" });
      soundEngine.unlock();
      soundEngine.play("tarotEnter");
      soundEngine.startAmbient?.();
      if (mobileInstruments) {
        mobileInstruments.undoStack?.clear?.();
        mobileInstruments.recordUndoSnapshot?.(captureMobileUndoSnapshot());
      }
    } else {
      soundEngine.play("viewSwitch");
    }

    // Default directly into our clean Full-Screen Instrument UI on desktop & mobile (or restore FS on return!)
    // Never request Browser Fullscreen API on mobile viewports (unsupported on iOS Safari and glitchy on mobile browsers).
    if (shouldRestoreFs) {
      setFullScreenMode(true, {
        requestBrowserFs: false,
        silent: true,
      });
    } else {
      syncMarginBounds();
    }

    stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: appView });

    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
    setTimeout(() => {
      document.body.classList.remove("is-tarot-transitioning");
      syncMarginBounds();
    }, 560);
  }

  function returnToTarotCard({ fromInApp = true } = {}) {
    exitSkySightIfActive({ restore: false });
    skySpinAnim = null;
    tarotFullScreenReturn = Boolean(isFullScreenMode);
    tarotSurface = fromInApp ? "in_app" : "intro";
    if (compassState.active) {
      setCompassMeasureActive(false, { silent: true });
    }
    if (activeDemo && !isGuidedTourOpen) {
      clearSkyDemo({ preservePersonalOverlay: false });
    }
    if (zenithZoom > 1.02) {
      resetSkyZoom({ silent: true });
    }
    isFsPureSky = false;
    closeMobileSheet({ silent: true });
    closeFsFloatingPanel({ silent: true });
    if (isFullScreenMode) {
      isFullScreenMode = false;
      document.documentElement.classList.remove("is-fullscreen");
      document.body.classList.remove("is-fullscreen", "is-fs-pure-sky");
      engine.setFullScreenFraming(false);
    }
    canvas?.classList.remove("is-oblique");
    document.body.classList.remove("is-oblique-view");
    stearnsMargins.collapseAllExpanded?.();
    isTarotIntro = true;
    appView = "tarot";
    document.body.classList.add("is-tarot-transitioning");
    applyTarotIntroChrome();
    engine.setCameraMode("zenith", { resetTarget: true });
    currentView = "zenith";
    engine.setLayoutMode("plate");
    syncFrameButtons("plate");
    engine.setStageShiftY(0);
    syncFullScreenHud();
    syncTargetStatusBanner();
    syncCompassArcLabel();
    syncMarginBounds();
    stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "tarot" });
    syncNatalWheel?.({ force: true });
    soundEngine.play("tarotReturn");
    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
    setTimeout(() => {
      document.body.classList.remove("is-tarot-transitioning");
    }, 480);
  }

  function exitSkySightIfActive({ restore = false } = {}) {
    if (!skySight?.isActive?.()) return false;
    if (!restore) skySightReturnSnapshot = null;
    skySight.exit({ restore });
    return true;
  }

  function enterSkySight(mode = "a") {
    if (!skySight) return null;
    if (onboardingController?.isOpen?.()) onboardingController.close();
    if (isGuidedTourOpen) closeGuidedTour();
    if (isPrintStudioOpen) closePrintStudio();
    if (skySight.isActive()) return skySight.setMode(mode);
    skySightReturnSnapshot = snapshotAppForSkySight();
    stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "skysight" });
    return skySight.enter(mode);
  }

  function setAppView(nextView) {
    if (nextView === "skysight") {
      enterSkySight("a");
      if (isMobileViewport() && activeMobileSheet === "views") {
        closeMobileSheet({ silent: true });
      }
      return;
    }
    exitSkySightIfActive({ restore: false });
    skySpinAnim = null;
    if (nextView === "tarot") {
      if (zenithZoom > 1.02) resetSkyZoom({ silent: true });
      if (isTarotIntro) {
        // Already on the intro Tarot landing screen
        returnToTarotCard({ fromInApp: false });
      } else {
        // Stay directly inside the Explorer and display the framed Tarot Card poster live!
        appView = "tarot";
        engine.setLayoutMode("plate");
        engine.setFullScreenFraming(false);
        syncFrameButtons("plate");
        selectView("zenith");
        engine.setStageShiftY(0);
        syncAppViewButtons();
        syncFullScreenHud();
        dispatchTarotSurfaceSync();
        stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "tarot" });
        syncNatalWheel?.({ force: true });
        soundEngine.play("viewSwitch");
        requestAnimationFrame(() => {
          engine.resize();
          engine.renderOnce(0);
        });
      }
    } else if (nextView === "wheel") {
      if (zenithZoom > 1.02) resetSkyZoom({ silent: true });
      if (onboardingController?.isOpen?.()) onboardingController.close();
      showWheelOverlay = false;
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "wheel", requestFsOnMobile: false });
      } else {
        appView = "wheel";
        engine.setLayoutMode("stage");
        engine.setFullScreenFraming(isFullScreenMode && appView !== "tarot");
        selectView("zenith");
        syncAppViewButtons();
        syncFullScreenHud();
        refreshMarkerLayerOverlay();
        dispatchTarotSurfaceSync();
        stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "wheel" });
        syncNatalWheel?.({ force: true });
        recordMobileUndoSnapshot();
        soundEngine.play("viewSwitch");
        requestAnimationFrame(() => {
          syncGuidedOrreryBounds();
          syncNatalWheel?.({ force: true });
        });
      }
    } else if (nextView === "relief3d") {
      if (zenithZoom > 1.02) resetSkyZoom({ silent: true });
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "relief3d", requestFsOnMobile: false });
      } else {
        appView = "relief3d";
        engine.setLayoutMode("stage");
        engine.setFullScreenFraming(isFullScreenMode && appView !== "tarot");
        selectView("macro3q");
        syncAppViewButtons();
        syncFullScreenHud();
        refreshMarkerLayerOverlay();
        dispatchTarotSurfaceSync();
        stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "relief3d" });
        syncNatalWheel?.({ force: true });
        soundEngine.play("viewSwitch");
        requestAnimationFrame(() => {
          syncGuidedOrreryBounds();
          engine.renderOnce(0);
        });
      }
    } else {
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
      } else {
        appView = "sky";
        engine.setLayoutMode("stage");
        engine.setFullScreenFraming(isFullScreenMode && appView !== "tarot");
        selectView("zenith");
        syncAppViewButtons();
        syncFullScreenHud();
        refreshMarkerLayerOverlay();
        dispatchTarotSurfaceSync();
        stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: "sky" });
        syncNatalWheel?.({ force: true });
        soundEngine.play("viewSwitch");
        requestAnimationFrame(() => {
          syncGuidedOrreryBounds();
          engine.renderOnce(0);
        });
      }
    }
    if (isMobileViewport() && activeMobileSheet === "views") {
      closeMobileSheet({ silent: true });
    }
  }

  let currentBroadsheetMounted = null;

  function syncSkyDemoStagePlacement() {
    if (!skyDemoStageEl) return;
    const nestedNav = document.getElementById("reading-nested-nav");
    if (isMobileViewport()) {
      if (sheetNav.level === 2 && mobileSheetDetailSlotEl && !mobileSheetDetailSlotEl.hidden && !skyDemoStageEl.hidden) {
        if (nestedNav && nestedNav.parentElement === stReadingPlateEl) {
          nestedNav.insertAdjacentElement("afterend", skyDemoStageEl);
        } else if (skyDemoStageEl.parentElement !== mobileSheetDetailSlotEl) {
          mobileSheetDetailSlotEl.appendChild(skyDemoStageEl);
        }
      } else if (activeMobileSheet === "reading" && mobileSheetSlotEl && !skyDemoStageEl.hidden) {
        if (nestedNav && !nestedNav.hidden && nestedNav.parentElement === stReadingPlateEl) {
          nestedNav.insertAdjacentElement("afterend", skyDemoStageEl);
        } else if (skyDemoStageEl.parentElement !== mobileSheetSlotEl) {
          mobileSheetSlotEl.prepend(skyDemoStageEl);
        }
      } else if (mobileFoliosEl && skyDemoStageEl.parentElement !== mobileFoliosEl) {
        mobileFoliosEl.appendChild(skyDemoStageEl);
      }
    } else if (drawerSurveyBody && !activeFsPanel) {
      if (stVeilPlateEl && stVeilPlateEl.parentElement === drawerSurveyBody) {
        if (skyDemoStageEl.previousElementSibling !== stVeilPlateEl) {
          stVeilPlateEl.insertAdjacentElement("afterend", skyDemoStageEl);
        }
      } else if (skyDemoStageEl.parentElement !== drawerSurveyBody) {
        drawerSurveyBody.prepend(skyDemoStageEl);
      }
    }
  }

  function syncMobileTabVisibility() {
    // Legacy broadsheet tabs superseded by one-screen floating sheets
    if (activeMobileSheet === "aspects" && mobileAspectsPaneEl) {
      stearnsMargins.renderMobileAspectsPane?.(mobileAspectsPaneEl);
    }
  }

  function setMobileActiveTab(nextTab) {
    if (nextTab === "guide") {
      openDefaultGuidedExperience();
      return;
    }
    mobileActiveTab = nextTab === "chart" ? "chart" : "now";
    if (isMobileViewport()) {
      openMobileSheet(mobileActiveTab === "chart" ? "chart" : "reading", { toggle: false });
    }
  }

  function syncBroadsheetLayout() {
    const mobileDom = isMobileViewport();
    document.body.classList.toggle("is-mobile-onescreen", mobileDom);
    document.body.classList.remove("is-mobile-broadsheet");
    engine.setMobileBroadsheet?.(false);

    if (mobileDom && menuOpen) setMenuOpen(false);
    if (!mobileDom && mobileIndexOpen) openMobileIndex(false);

    if (currentBroadsheetMounted !== mobileDom) {
      currentBroadsheetMounted = mobileDom;
      if (mobileDom) {
        // Never show legacy desktop birth quick ribbon on mobile — #mobile-chalk-top-readout owns Birth context!
        if (birthQuickRibbon) birthQuickRibbon.hidden = true;
        // Park plates cleanly inside hidden mobileFoliosEl until opened inside the floating sheet
        // (Keep `#studio-rail` always docked on `.stage` so the esoteric Vernier scrubber stays ALWAYS ON on mobile!)
        if (mobileFoliosEl) {
          if (studioRailEl && stageEl && studioRailEl.parentElement !== stageEl) {
            stageEl.appendChild(studioRailEl);
          }
          const toPark = [
            skyDemoStageEl,
            stReadingPlateEl,
            stTransitsPlateEl,
            stNatalPlateEl,
            stEphemerisPlateEl,
            stMiniInsetPlateEl,
            stKeyPlateEl,
            placeFinishPopover,
            stPrimerPlateEl,
          ];
          for (const node of toPark) {
            if (node && node.parentElement !== mobileFoliosEl && (!mobileSheetSlotEl || node.parentElement !== mobileSheetSlotEl)) {
              mobileFoliosEl.appendChild(node);
            }
          }
        }
      } else {
        closeMobileSheet({ silent: true });
        if (birthQuickRibbon && topBarEl && birthQuickRibbon.parentElement !== stageEl) {
          topBarEl.insertAdjacentElement("afterend", birthQuickRibbon);
        }
        restorePanelsToDesktopHome();
      }
      engine.resize();
      requestAnimationFrame(() => {
        engine.resize();
        stearnsMargins.renderClusterInset?.();
      });
    }
    syncSkyDemoStagePlacement();
  }

  function syncRightContentSlot() {
    if (!rightContentNode || !rightScrollHost || !drawerNatalHost) return;
    if (isMobileBroadsheet()) {
      drawerSurveyBody.hidden = false;
      drawerNatalHost.hidden = true;
      return;
    }
    if (isDrawerMode()) {
      if (rightContentNode.parentElement !== drawerNatalHost) {
        drawerNatalHost.appendChild(rightContentNode);
      }
      drawerSurveyBody.hidden = drawerPane !== "survey";
      drawerNatalHost.hidden = drawerPane !== "natal";
    } else {
      if (rightContentNode.parentElement !== rightScrollHost) {
        rightScrollHost.appendChild(rightContentNode);
      }
      drawerSurveyBody.hidden = false;
      drawerNatalHost.hidden = true;
    }
  }

  function setDrawerPane(nextPane) {
    drawerPane = nextPane === "natal" ? "natal" : "survey";
    tabDrawerSurvey?.classList.toggle("is-active", drawerPane === "survey");
    tabDrawerSurvey?.setAttribute("aria-selected", String(drawerPane === "survey"));
    tabDrawerNatal?.classList.toggle("is-active", drawerPane === "natal");
    tabDrawerNatal?.setAttribute("aria-selected", String(drawerPane === "natal"));
    syncRightContentSlot();
    if (drawerPane === "natal") {
      stearnsMargins.selectClusterInset(stearnsMargins.getActiveClusterInset());
    }
  }

  tabDrawerSurvey?.addEventListener("click", () => setDrawerPane("survey"));
  tabDrawerNatal?.addEventListener("click", () => setDrawerPane("natal"));

  function syncMarginBounds() {
    syncBroadsheetLayout();
    stearnsMargins.updateMarginBounds(engine.getPosterScreenBounds(), {
      isFullScreen: isFullScreenMode,
      isTarotIntro,
      cameraMode: currentView,
    });
    if (!isDrawerMode() && menuOpen) {
      setMenuOpen(false);
    }
    syncRightContentSlot();
  }

  function syncMobileStageShift() {
    if (!isMobileViewport() || isGuidedTourOpen || isPrintStudioOpen || isTarotIntro) {
      engine.setMobileSheetFraming?.(false);
      if (mobileDynamicFrameActive) {
        mobileDynamicFrameActive = false;
        engine.setMobileSheetDynamicFrame?.(null);
      }
      if (!isMobileViewport() && !isGuidedTourOpen && !isPrintStudioOpen && !isTarotIntro) {
        engine.setStageShiftY(activeMode === "birth" && !isFullScreenMode ? 0.010 : 0);
      } else {
        engine.setStageShiftY(0);
      }
      return;
    }
    engine.setMobileSheetFraming?.(false);
    engine.setStageShiftY(0);
    const maxClearH = computeMobileZeroClipHeightPx();
    if (activeMobileSheet && mobileSheetEl && sheetDetent === "half") {
      const desiredHalf = activeMobileSheet === "time"
        ? Math.min(184, maxClearH)
        : maxClearH;
      mobileSheetEl.style.setProperty("--sheet-h", `${desiredHalf}px`);
      document.body.style.setProperty("--active-sheet-h", `${desiredHalf}px`);
      syncMobileDynamicMapScale(desiredHalf);
    } else if (!activeMobileSheet && mobileDynamicFrameActive) {
      mobileDynamicFrameActive = false;
      engine.setMobileSheetDynamicFrame?.(null);
    }
  }

  // 4. Unified Gently Blurred Editorial Dossier & Mobile Cue Controller
  const constellationInspector = createConstellationInspector({
    overlayEl: document.getElementById("constellation-overlay"),
    editorialEl: document.getElementById("con-editorial"),
    stackNavEl: document.getElementById("con-stack-nav"),
    canvasEl: document.getElementById("constellation-map"),
    kickerEl: document.getElementById("con-kicker"),
    titleEl: document.getElementById("con-title"),
    subtitleEl: document.getElementById("con-subtitle"),
    natalBadgeEl: document.getElementById("con-natal-badge"),
    loreWrapEl: document.getElementById("con-lore"),
    ephemerisFactsEl: document.getElementById("con-ephemeris-facts"),
    figureWrapEl: document.getElementById("con-figure-wrap"),
    starsSectionEl: document.getElementById("con-stars-section"),
    starsMetaEl: document.getElementById("con-stars-meta"),
    starListEl: document.getElementById("con-star-list"),
    mobileCueEl: document.getElementById("mobile-target-cue"),
    cueNumeralEl: document.getElementById("cue-numeral"),
    cueTitleEl: document.getElementById("cue-title"),
    cueMeaningEl: document.getElementById("cue-meaning"),
    cueSummaryEl: document.getElementById("cue-summary"),
    cuePromptEl: document.getElementById("cue-prompt"),
    onSelectStackEntry: (entIdx) => {
      inspectedEntityIndex = entIdx;
      syncAllStackViews();
    },
    onExpandOverlay: () => syncMobileStageShift(),
    onCloseOverlay: () => syncMobileStageShift(),
    stateBus,
    getCatalogs: () => catalogs,
  });
  constellationInspector.setPreset(initialPreset);
  btnDossierClose?.addEventListener("click", (e) => {
    e.stopPropagation();
    constellationInspector.closeOverlay();
  });

  let activeZoomPane = null;

  function openZoomPlate(pane) {
    if (!zoomOverlayEl || !zoomPanes[pane]) return;
    setPlacePopoverOpen(false);
    if (constellationInspector.isMobileOverlayOpen()) {
      constellationInspector.closeOverlay();
    }
    if (menuOpen) setMenuOpen(false);

    activeZoomPane = pane;
    for (const [k, el] of Object.entries(zoomPanes)) {
      if (el) el.hidden = k !== pane;
    }
    zoomOverlayEl.hidden = false;
    document.body.classList.add("is-zoom-open");
    if (pane === "inset") {
      requestAnimationFrame(() => stearnsMargins.renderZoomClusterInset());
    } else if (pane === "outlook") {
      renderOutlookAlerts();
    }
  }

  function closeZoomPlate() {
    if (!zoomOverlayEl) return;
    activeZoomPane = null;
    zoomOverlayEl.hidden = true;
    document.body.classList.remove("is-zoom-open");
  }

  btnZoomClose?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeZoomPlate();
  });
  zoomOverlayEl?.addEventListener("click", (e) => {
    if (e.target === zoomOverlayEl) closeZoomPlate();
  });

  // 5. Illuminated Esoteric Tarot Margin Folios Controller
  const stearnsMargins = createStearnsMargins({
    stageEl,
    leftMarginEl,
    rightMarginEl,
    stateBus,
    onSwitchMode: (mode) => {
      if (mode === "local" || mode === "birth") {
        setMode(mode);
      }
    },
    readingBreadcrumbsEl: document.getElementById("st-reading-breadcrumbs"),
    readingBodyEl: document.getElementById("st-reading-body"),
    readingFooterEl: document.getElementById("st-reading-footer"),
    deeperReadingBtn: document.getElementById("btn-toggle-deeper-reading"),
    symbolsGridEl: document.getElementById("st-symbols-grid"),
    primerPlateEl: stPrimerPlateEl,
    primerHeadEl: document.getElementById("st-primer-head"),
    primerToggleBtn: document.getElementById("btn-toggle-primer"),
    primerBodyEl: document.getElementById("st-primer-body"),
    primerLessonsEl: document.getElementById("st-primer-lessons"),
    ephemerisPlateEl: stEphemerisPlateEl,
    ephemerisMetaEl: document.getElementById("st-ephemeris-meta"),
    ephemerisBalanceEl: document.getElementById("st-ephemeris-balance"),
    ephemerisGridEl: document.getElementById("st-ephemeris-grid"),
    transitsPlateEl: document.getElementById("st-transits-plate"),
    clusterHeaderTitleEl: document.getElementById("st-cluster-header-title"),
    insetExpandBtn: btnToggleInsetExpand,
    insetTabsEl: document.getElementById("st-inset-tabs"),
    clusterCanvasEl: document.getElementById("st-cluster-canvas"),
    clusterMetaEl: document.getElementById("st-cluster-meta"),
    insetExpandedActionsEl: document.getElementById("st-inset-expanded-actions"),
    inlineInsetFocusBtn: document.getElementById("btn-inline-inset-focus"),
    inlineInsetReadingBtn: document.getElementById("btn-inline-inset-reading"),
    miniNatalStampEl: stMiniNatalStamp,
    inlineBirthEditorEl: document.getElementById("st-inline-birth-editor"),
    miniNatalTriadEl: document.getElementById("st-mini-natal-triad"),
    natalPlanetsDividerEl: document.getElementById("st-natal-planets-divider"),
    natalPlanetsHintEl: document.getElementById("st-natal-planets-hint"),
    miniNatalPlanetsEl: document.getElementById("st-mini-natal-planets"),
    natalExpandedBodyEl: document.getElementById("st-natal-expanded-body"),
    natalExpandBtn: btnToggleNatalExpand,
    natalElementsEl: document.getElementById("st-natal-elements"),
    natalFullPlacementsEl: document.getElementById("st-natal-full-placements"),
    dailyClimateEl: document.getElementById("st-daily-climate"),
    natalTransitsHeadEl: document.getElementById("st-natal-transits-head"),
    natalTransitsEl: document.getElementById("st-natal-transits"),
    natalRxFootnoteEl: document.getElementById("st-natal-rx-footnote"),
    natalHousesEl: document.getElementById("st-natal-houses"),
    zoomClusterTabsEl: document.getElementById("zoom-cluster-tabs"),
    zoomInsetTitleEl: document.getElementById("zoom-inset-title"),
    zoomInsetSubEl: document.getElementById("zoom-inset-sub"),
    zoomClusterCanvasEl: document.getElementById("zoom-cluster-canvas"),
    zoomInsetNoteEl: document.getElementById("zoom-inset-note"),
    zoomInsetFocusBtn: document.getElementById("btn-zoom-inset-focus"),
    zoomInsetDossierBtn: document.getElementById("btn-zoom-inset-dossier"),
    zoomNatalMirrorEl: document.getElementById("zoom-natal-mirror"),
    renderInlineConstellationCanvas: constellationInspector.renderInlineConstellationCanvas,
    onSelectStackEntry: (entIdx) => {
      inspectedEntityIndex = entIdx;
      syncAllStackViews();
    },
    onAtlasEntryRemove: (entIdx) => {
      removeFromAtlasStack(entIdx);
    },
    onSymbolClick: (item, opts = {}) => {
      if (item.special === "retrograde") {
        soundEngine.play("retrograde");
        selectRetrogradeOnly({ preserveReadingContext: true });
        return;
      }
      if (item.entityIndex != null) {
        const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === item.entityIndex);
        const isVis = body ? (body.name === "Sun" ? Boolean(body.visible && currentSkyState?.showSun) : Boolean(body.visible)) : true;
        soundEngine.play("planetTap", { planetName: item.key || body?.name || "Sun", isBelowHorizon: !isVis });
        // Clear any lingering natal placement or transit spotlight so live planet selection takes over cleanly
        if (activeDemo?.kind === "natal_placement" || activeDemo?.kind === "transit_aspect") {
          clearSkyDemo();
          if (showMyAspectsOnSky && activeMode !== "birth" && !compassState.active && !isGuidedTourOpen) {
            applyAmbientPersonalAspects({ keepElapsed: true });
          }
        }
        if (opts?.toggleMulti) {
          if (selectedSkyKeyEntities.has(item.entityIndex)) {
            selectedSkyKeyEntities.delete(item.entityIndex);
          } else {
            selectedSkyKeyEntities.add(item.entityIndex);
          }
          const picked = Array.from(selectedSkyKeyEntities);
          stearnsMargins.setSelectedSymbols?.(picked);
          if (picked.length === 0) {
            clearAllIsolation();
          } else if (picked.length === 1) {
            resetFilterFlags();
            const onlyId = picked[0];
            const dualIds = resolvePlanetWithHostStack(onlyId);
            suppressReadingContextSwitch = true;
            try {
              replaceAtlasStack(dualIds, onlyId, { preserveReadingContext: true });
            } finally {
              suppressReadingContextSwitch = false;
            }
          } else {
            resetFilterFlags();
            const multiIds = [];
            for (const eid of picked) {
              if (!multiIds.includes(eid)) multiIds.push(eid);
            }
            suppressReadingContextSwitch = true;
            try {
              replaceAtlasStack(multiIds, item.entityIndex, { preserveReadingContext: true });
            } finally {
              suppressReadingContextSwitch = false;
            }
          }
          if (picked.includes(item.entityIndex) && body && !isVis && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
            const targetLon = toFiniteNumberOrNull(body.eclLonDeg);
            if (targetLon !== null) {
              spinSkyToRevealTarget({ lonDeg: targetLon, vec: body.j2000Vec || null, label: body.name });
            }
          }
        } else if (atlasStack.length >= 1 && atlasStack[0] === item.entityIndex && inspectedEntityIndex === item.entityIndex) {
          clearAllIsolation();
        } else {
          selectedSkyKeyEntities.clear();
          selectedSkyKeyEntities.add(item.entityIndex);
          stearnsMargins.setSelectedSymbols?.([item.entityIndex]);
          resetFilterFlags();
          const dualIds = resolvePlanetWithHostStack(item.entityIndex);
          replaceAtlasStack(dualIds, item.entityIndex);
          // Smoothly ease-in-out spin the sky to reveal below-horizon planets!
          if (body && !isVis && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
            const targetLon = toFiniteNumberOrNull(body.eclLonDeg);
            if (targetLon !== null) {
              spinSkyToRevealTarget({ lonDeg: targetLon, vec: body.j2000Vec || null, label: body.name });
            }
          }
          if (isMobileBroadsheet() && mobileActiveTab !== "now") {
            setMobileActiveTab("now");
          }
        }
        if (isDrawerMode()) setMenuOpen(false);
      }
    },
    onClearMultiSelect: () => {
      selectedSkyKeyEntities.clear();
      stearnsMargins.setSelectedSymbols?.([]);
      clearAllIsolation();
    },
    onConstellationClick: (con) => {
      if (!con || !Number.isInteger(con.entityIndex)) return;
      soundEngine.play("tapSoft");
      if (activeDemo?.kind === "natal_placement" || activeDemo?.kind === "transit_aspect" || activeDemo?.kind === "retrograde") {
        clearSkyDemo({ preservePersonalOverlay: true });
        refreshMarkerLayerOverlay();
      }
      selectedSkyKeyEntities.clear();
      stearnsMargins.setSelectedSymbols?.([]);
      resetFilterFlags();
      if (atlasStack.length === 1 && atlasStack[0] === con.entityIndex && inspectedEntityIndex === con.entityIndex) {
        clearAllIsolation();
        return;
      }
      replaceAtlasStack([con.entityIndex], con.entityIndex);
      if (con.isAbove === false && Array.isArray(con.centroidJ2000) && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
        spinSkyToRevealTarget({ vec: con.centroidJ2000, label: con.name || "" });
      }
      if (isMobileViewport()) {
        openMobileSheet("reading", { toggle: false, detent: "half" });
      } else if (isFullScreenMode && !isFsPureSky) {
        openFsFloatingPanel("reading", { toggle: false });
      } else if (isDrawerMode()) {
        setMenuOpen(false);
        constellationInspector.openOverlay();
      }
    },
    onClearAstroSelection: () => {
      if (atlasStack.length > 0 || inspectedEntityIndex != null) {
        replaceAtlasStack([], null, { preserveReadingContext: true });
      }
    },
    onToggleSkyLayer: (layerKey) => {
      toggleSkyOverlayLayer(layerKey);
      soundEngine.play("tapSoft");
    },
    getSkyLayerState: () => ({
      showLivePlanets: Boolean(showMyAspectsOnSky && showCyanMarkers),
      showNatalGold: Boolean(showMyAspectsOnSky && showGoldMarkers),
      showAspects: Boolean(showMyAspectsOnSky && showAspectBeams),
    }),
    onReadingModeChange: (mode) => {
      if (activeFsPanel === "reading" && fsFloatingTitleEl && activeMode !== "birth") {
        const h = stearnsMargins?.getReadingHorizon?.() || timelineSpan || "24h";
        fsFloatingTitleEl.textContent = mode === "global"
          ? (timelineSpan === "7d" ? "7-DAY SKY WEATHER" : (timelineSpan === "30d" ? "30-DAY SKY WEATHER" : (timelineSpan === "6h" ? "SKY WEATHER \u00b7 6H" : "SKY WEATHER")))
          : (h === "7d" || timelineSpan === "7d" ? "7-DAY OUTLOOK" : (h === "30d" || timelineSpan === "30d" ? "30-DAY OUTLOOK" : (h === "now" ? "RIGHT NOW" : (timelineSpan === "6h" ? "6-HOUR READING" : "DAILY READING"))));
      }
    },
    onReadingHorizonChange: (horizon) => {
      if (activeFsPanel === "reading" && fsFloatingTitleEl && activeMode !== "birth" && stearnsMargins?.getReadingMode?.() !== "global") {
        fsFloatingTitleEl.textContent = horizon === "7d" ? "7-DAY OUTLOOK" : (horizon === "30d" ? "30-DAY OUTLOOK" : (horizon === "now" ? "RIGHT NOW" : "DAILY READING"));
      }
      if (activeMode !== "birth") {
        const mappedSpan = horizon === "7d" ? "7d" : (horizon === "30d" ? "30d" : (horizon === "now" ? "6h" : "24h"));
        if (timelineSpan !== mappedSpan) {
          if (!setTimelineSpan(mappedSpan)) {
            const fallbackHorizon = timelineSpan === "6h" ? "now" : "24h";
            stearnsMargins.setReadingHorizon?.(fallbackHorizon, { silent: true });
            return;
          }
        }
      }
    },
    onTransitClick: (hit, opts = {}) => {
      syncCompassToReadingAspect(hit, opts);
    },
    onGlobalAspectClick: (alignment, opts = {}) => {
      if (!alignment?.bodyA || !alignment?.bodyB) return;
      const liveSkyForGlobal = alignment._liveSkyState || resolveTrueLiveSkyStateForWheel();
      const pA = getAllLivePlanets(liveSkyForGlobal).find((p) => p.name === alignment.bodyA);
      const pB = getAllLivePlanets(liveSkyForGlobal).find((p) => p.name === alignment.bodyB);
      if (!pA || !pB) return;
      const ptA = {
        kind: "sky",
        sourceKey: `sky:${pA.name}`,
        bodyName: pA.name,
        shortName: pA.name,
        label: `Live ${pA.name}`,
        entityIndex: pA.entityIndex,
        vec: pA.j2000Vec || null,
        eclLonDeg: toFiniteNumberOrNull(pA.eclLonDeg),
        signName: pA.zodiac?.name || null,
        isNatal: false,
      };
      const ptB = {
        kind: "sky",
        sourceKey: `sky:${pB.name}`,
        bodyName: pB.name,
        shortName: pB.name,
        label: `Live ${pB.name}`,
        entityIndex: pB.entityIndex,
        vec: pB.j2000Vec || null,
        eclLonDeg: toFiniteNumberOrNull(pB.eclLonDeg),
        signName: pB.zodiac?.name || null,
        isNatal: false,
      };
      if (appView !== "sky" && appView !== "wheel" && !isTarotIntro) setAppView("sky");
      if (!isMobileViewport()) {
        // Simultaneously open & sync the Right Brass Compass on Desktop alongside the live sky aspect (never hijack standalone Wheel View unless Compass is already open!)
        const wasAlreadyActive = Boolean(compassState.active);
        if (!wasAlreadyActive && appView !== "wheel") {
          setCompassMeasureActive(true, { silent: true, preserveSkyDemo: true, skipSkyDemo: Boolean(opts?.skipSkyDemo) });
          compassState.openedByReading = true;
        }
        if (compassState.active) {
          compassState.pointA = ptA;
          compassState.pointB = ptB;
          compassState.armedSlot = "B";
          syncCompassUi({ refreshGrid: true });
        }
      }
      if (!opts?.skipSkyDemo) {
        engine.setSkyDemo?.({
          mode: "compass_measure",
          targetA: ptA,
          targetB: ptB,
          arcType: "both",
          animateOpen: true,
          dimBackground: false,
          paused: false,
        });
      }
      desktopInstruments?.updateCompassMirror?.({
        ptA,
        ptB,
        skyMatrix: currentSkyState?.skyMatrix,
        skyMeta: catalogs?.meta,
        catalogs,
        bearingDeg: toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0,
        clockText: timeReadout?.textContent || "",
        timestampMs: Date.now(),
      });
      const isMoonInvolved = pA.name === "Moon" || pB.name === "Moon";
      mobileInstruments?.syncFocusContext?.({
        domain: "tonight",
        title: `${pA.name} \u2194 ${pB.name}${alignment.aspectName ? ` \u00b7 ${alignment.aspectName}` : ""}`,
        subtitle: "Today's Collective Sky \u00b7 Sky Weather",
        bodyName: pA.name,
        moon: isMoonInvolved ? (currentSkyState?.planets || []).find((p) => p.name === "Moon") : null,
        hasReturnToReading: true,
      });
    },
    onClusterIsolate: (conEntityIndex) => {
      closeZoomPlate();
      resetFilterFlags();
      addToAtlasStack(conEntityIndex);
      if (isDrawerMode()) setMenuOpen(false);
    },
    onClusterDetail: (conEntityIndex) => {
      closeZoomPlate();
      resetFilterFlags();
      if (!atlasStack.includes(conEntityIndex)) {
        addToAtlasStack(conEntityIndex);
      } else {
        inspectedEntityIndex = conEntityIndex;
        syncAllStackViews();
      }
      if (isDrawerMode()) {
        setMenuOpen(false);
        constellationInspector.openOverlay();
      } else {
        stearnsMargins.setLeftExpanded(true);
        if (isMobileBroadsheet()) {
          setMobileActiveTab("now");
          stReadingPlateEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
    },
    onOpenZoom: (pane) => openZoomPlate(pane),
    onOpenDossierOverlay: () => constellationInspector.openOverlay(),
    onAstroEntityClick: ({ entityIds, primaryEntityId, expand }) => {
      activeFilter = "natal";
      syncQuickFilterButtons();
      replaceAtlasStack(entityIds, primaryEntityId, { preserveReadingContext: true });
      if (activeZoomPane) closeZoomPlate();
      if (isDrawerMode()) setMenuOpen(false);
      if (expand) {
        if (isDrawerMode()) constellationInspector.openOverlay();
        else stearnsMargins.setLeftExpanded(true);
      }
    },
    onStartSkyDemo: (req) => startSkyDemo(req),
    onClearSkyDemo: () => clearSkyDemo(),
    onToggleMyAspects: () => setMyAspectsOnSky(!showMyAspectsOnSky),
    isMyAspectsVisible: () => showMyAspectsOnSky,
    onOpenGuidedTour: () => openDefaultGuidedExperience(),
    onCollapseFocusedReading: () => collapseFocusedItem(),
    isCompassMeasureActive: () => compassState.active,
    getCompassSelection: () => ({ pointA: compassState.pointA, pointB: compassState.pointB }),
    onCompassPickBody: ({ label, sourceKey, entityIndex, body }) => {
      const liveBody = body || getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === entityIndex || p.name === label);
      const bodyName = label || liveBody?.name || "Planet";
      const prefix = activeMode === "birth" ? "Birth " : "Live ";
      assignCompassPoint({
        kind: "sky",
        sourceKey: sourceKey || `sky:${bodyName}`,
        bodyName,
        label: `${prefix}${bodyName}`,
        entityIndex: entityIndex ?? liveBody?.entityIndex ?? null,
        vec: liveBody?.j2000Vec || null,
        eclLonDeg: toFiniteNumberOrNull(liveBody?.eclLonDeg),
        signName: liveBody?.zodiac?.name || null,
      });
    },
    onCompassPickNatal: ({ sourceKey, bodyName, title, signName, degFormatted, eclLonDeg }) => {
      const canonicalBodyName = normalizeCanonicalNatalKey(bodyName || title);
      const validLon = toFiniteNumberOrNull(eclLonDeg);
      const vec = resolveNatalJ2000Vec(canonicalBodyName, validLon);
      const displayTitle = title || (canonicalBodyName === "Ascendant" ? "Rising" : canonicalBodyName) || "Natal";
      const normalizedSourceKey = (typeof sourceKey === "string" && /^natal:/i.test(sourceKey))
        ? `natal:${normalizeCanonicalNatalKey(sourceKey.slice(6))}`
        : (sourceKey || `natal:${canonicalBodyName}`);
      assignCompassPoint({
        kind: "natal",
        sourceKey: normalizedSourceKey,
        bodyName: canonicalBodyName,
        label: `Natal ${displayTitle}`,
        entityIndex: null,
        vec,
        eclLonDeg: validLon,
        signName: signName || null,
        degFormatted: degFormatted || "",
        isNatal: true,
      });
    },
    onCompassPickConstellation: ({ entityIndex, name, iauCode, vec }) => {
      if (!Number.isInteger(entityIndex)) return;
      const conMeta = catalogs?.constellationByEntity?.get(entityIndex) || null;
      const resolvedName = name || conMeta?.name || iauCode || "Constellation";
      const resolvedVec = Array.isArray(vec) && vec.length >= 3 ? vec : (conMeta?.centroidJ2000 || null);
      // Strict Law 3: constellations NEVER carry tropical eclLonDeg
      assignCompassPoint({
        kind: "constellation",
        sourceKey: `con:${entityIndex}`,
        bodyName: resolvedName,
        label: resolvedName,
        entityIndex,
        vec: resolvedVec,
        eclLonDeg: null,
        signName: null,
        isNatal: false,
      });
    },
    onOpenWheelView: () => {
      setAppView(appView === "wheel" ? "sky" : "wheel");
      if (isMobileViewport() && activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
    },
    getWheelState: () => ({
      isWheelView: appView === "wheel",
      isOverlay: false,
      ringMode: wheelRingMode,
    }),
    onReadingContextActivated: (meta = null) => {
      if (suppressReadingContextSwitch) return;
      const itemKey = meta?.itemKey || stearnsMargins.getActiveReadingKey?.() || null;
      if (isFsPureSky) {
        if (btnAtlasClear) btnAtlasClear.hidden = false;
        return;
      }
      if (isMobileViewport()) {
        if (activeMobileSheet && mobileSheetDetailSlotEl) {
          const origin = activeMobileSheet;
          sheetNav.level = 2;
          sheetNav.sourcePanelId = origin;
          sheetNav.panelId = origin;
          sheetNav.itemKey = itemKey;
          if (mobileSheetBodyEl) sheetNav.savedScrollTop = mobileSheetBodyEl.scrollTop;
          stearnsMargins.setReadingBackLabel?.(getBackLabelForPanel(origin));

          if (origin !== "reading") {
            if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = true;
            if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = true;
            if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = true;
            clearMobileDetailSlot({ parkBack: true });
            if (stReadingPlateEl) {
              stReadingPlateEl.hidden = false;
              mobileSheetDetailSlotEl.appendChild(stReadingPlateEl);
            }
            if (skyDemoStageEl && !skyDemoStageEl.hidden) {
              const nestedNav = document.getElementById("reading-nested-nav");
              if (nestedNav && nestedNav.parentElement === stReadingPlateEl) {
                nestedNav.insertAdjacentElement("afterend", skyDemoStageEl);
              } else {
                mobileSheetDetailSlotEl.appendChild(skyDemoStageEl);
              }
            }
            mobileSheetDetailSlotEl.hidden = false;
          } else {
            clearMobileDetailSlot({ parkBack: true });
            if (mobileSheetSlotEl) mobileSheetSlotEl.hidden = false;
          }
          if (mobileSheetBodyEl) mobileSheetBodyEl.scrollTop = 0;
          if (sheetDetent === "peek") setMobileSheetDetent("half", { silent: true });
        } else {
          openMobileSheet("reading", { toggle: false });
          sheetNav.level = 2;
          sheetNav.itemKey = itemKey;
        }
        const labelStr = String(meta?.label || itemKey || "Focused Reading").trim();
        const lowerLabel = labelStr.toLowerCase();
        const isNatalFocus = !meta?.isLive && Boolean(
          meta?.isNatal ||
          meta?.kind === "natal_placement" ||
          String(itemKey || "").startsWith("placement:") ||
          activeMode === "birth" ||
          lowerLabel.includes("natal") ||
          lowerLabel.includes("birth")
        );
        const isMoonFocus = lowerLabel.includes("moon");
        const isRxFocus = Boolean(meta?.isRetrograde || meta?.kind === "retrograde_guide" || lowerLabel.includes("retrograde") || lowerLabel.includes("rx"));
        const liveMoon = isMoonFocus ? (currentSkyState?.planets || []).find((p) => p.name === "Moon") : null;
        mobileInstruments?.syncFocusContext?.({
          domain: isNatalFocus ? "natal" : "tonight",
          title: labelStr,
          subtitle: isRxFocus && !lowerLabel.includes("retrograde") && !labelStr.includes("\u211E") ? "\u211E" : "",
          bodyName: isMoonFocus ? "Moon" : (meta?.bodyName || ""),
          signName: meta?.signName || "",
          isRetrograde: isRxFocus,
          moon: liveMoon || null,
          hasReturnToReading: true,
        });
        requestAnimationFrame(() => mobileInstruments?.refreshScrollCue?.());
      } else if (isFullScreenMode && fsFloatingBodyEl) {
        if (activeFsPanel && activeFsPanel !== "reading") {
          fsReturnPanelId = activeFsPanel;
          stearnsMargins.setReadingBackLabel?.(getBackLabelForPanel(activeFsPanel));
        } else if (fsReturnPanelId) {
          stearnsMargins.setReadingBackLabel?.(getBackLabelForPanel(fsReturnPanelId));
        } else {
          stearnsMargins.setReadingBackLabel?.("Back to Overview");
        }
        parkFsFloatingChildren();
        activeFsPanel = "reading";
        fsFloatingPanelEl.hidden = false;
        for (const b of fsToolBtns) {
          const on = b.dataset.fsPanel === "reading";
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-pressed", String(on));
        }
        if (fsFloatingTitleEl) {
          fsFloatingTitleEl.textContent = (meta?.label ? String(meta.label).toUpperCase() : "DAILY READING");
        }
        fsFloatingBodyEl.textContent = "";
        if (skyDemoStageEl && !skyDemoStageEl.hidden) fsFloatingBodyEl.appendChild(skyDemoStageEl);
        if (stReadingPlateEl) {
          stReadingPlateEl.hidden = false;
          fsFloatingBodyEl.appendChild(stReadingPlateEl);
        }
        fsFloatingBodyEl.scrollTop = 0;
        sheetNav.level = 2;
        sheetNav.itemKey = itemKey;
      } else {
        stearnsMargins.setReadingBackLabel?.("Back to Overview");
        sheetNav.level = 2;
        sheetNav.itemKey = itemKey;
      }
      if (btnAtlasClear) btnAtlasClear.hidden = false;
      // Bi-directional Wheel sync: clicking a placement in Chart/Reading illuminates it on the Natal Wheel too
      if (natalWheelController && meta?.bodyName && (appView === "wheel" || showWheelOverlay)) {
        const canonicalName = normalizeCanonicalNatalKey(meta.bodyName) || meta.bodyName;
        const prefix = meta.isLive ? "live" : "natal";
        const targetId = `${prefix}:${canonicalName}`;
        if (natalWheelController.getState?.()?.selectedBodyId !== targetId) {
          natalWheelController.updateData({ selectedBodyId: targetId, selectedAspectId: null }, { force: true });
        }
      }
    },
  });
  stearnsMargins.setPreset(initialPreset);
  stearnsMargins.hydrateTarotChrome();
  syncSoundButtons();

  // ---------------------------------------------------------------------------
  // 5B. Interactive On-Map Sky Demo Controller (All 6 Chart Guide Lessons +
  //     Retrograde S-Loop + All 5 Ecliptic Aspects + Live Natal Transit Beams!)
  // ---------------------------------------------------------------------------
  const ASPECT_TOUR_STEPS = Object.freeze([
    { name: "Conjunction", angleDeg: 0,   tone: "major",   chip: "0\u00b0 Conjunction" },
    { name: "Sextile",     angleDeg: 60,  tone: "flow",    chip: "60\u00b0 Sextile" },
    { name: "Square",      angleDeg: 90,  tone: "tension", chip: "90\u00b0 Square" },
    { name: "Trine",       angleDeg: 120, tone: "flow",    chip: "120\u00b0 Trine" },
    { name: "Opposition",  angleDeg: 180, tone: "tension", chip: "180\u00b0 Opposition" },
  ]);

  const RETROGRADE_PHASE_STEPS = Object.freeze([
    {
      id: "forward",
      chip: "1. Forward",
      title: "1. NORMAL FORWARD MOTION",
      narration: (p) => `${p} travels steadily eastward against the background stars along its usual path.`,
    },
    {
      id: "station_rx",
      chip: "2. Pause (Station Rx)",
      title: "2. STATION RETROGRADE (APPARENT PAUSE)",
      narration: (p) => `A "station" means the planet appears to pause in the sky as Earth catches up on the inside lane — right before its apparent direction reverses.`,
    },
    {
      id: "retrograde",
      chip: "3. Backward Loop",
      title: "3. APPARENT BACKWARD LOOP",
      narration: (p) => `As Earth overtakes ${p}, our shifting perspective sweeps it westward in an optical S-loop across the stars — a quiet cycle of review and refinement.`,
    },
    {
      id: "direct",
      chip: "4. Resume (Direct)",
      title: "4. STATION DIRECT (RESUMING FORWARD)",
      narration: (p) => `Earth pulls ahead in its orbit; ${p} pauses briefly a second time ("station direct") and resumes its forward eastward motion.`,
    },
  ]);

  const ELEMENT_TOUR_STEPS = Object.freeze([
    {
      element: "Fire",
      signIndices: [0, 4, 8],
      chip: "Fire",
      title: "FIRE GRAND TRINE \u00b7 ARIES \u00b7 LEO \u00b7 SAGITTARIUS",
      narration: "Three Fire signs sit 120\u00b0 apart in an equilateral triangle around the Ecliptic: Aries (Cardinal spark), Leo (Fixed radiance), and Sagittarius (Mutable quest), bringing warmth, courage, and initiative.",
    },
    {
      element: "Earth",
      signIndices: [1, 5, 9],
      chip: "Earth",
      title: "EARTH GRAND TRINE \u00b7 TAURUS \u00b7 VIRGO \u00b7 CAPRICORN",
      narration: "Three Earth signs form a 120\u00b0 triangle of craft and grounding: Capricorn (Cardinal builder), Taurus (Fixed steadiness), and Virgo (Mutable precision), bringing patience and tangible form.",
    },
    {
      element: "Air",
      signIndices: [2, 6, 10],
      chip: "Air",
      title: "AIR GRAND TRINE \u00b7 GEMINI \u00b7 LIBRA \u00b7 AQUARIUS",
      narration: "Three Air signs link across the sky in a 120\u00b0 triangle of mind and dialogue: Libra (Cardinal balance), Aquarius (Fixed vision), and Gemini (Mutable curiosity), bringing ideas, language, and perspective.",
    },
    {
      element: "Water",
      signIndices: [3, 7, 11],
      chip: "Water",
      title: "WATER GRAND TRINE \u00b7 CANCER \u00b7 SCORPIO \u00b7 PISCES",
      narration: "Three Water signs form a 120\u00b0 triangle of feeling and intuition: Cancer (Cardinal care), Scorpio (Fixed depth), and Pisces (Mutable empathy), bringing memory, resonance, and emotional truth.",
    },
  ]);

  let activeDemo = null; // { kind, stepIdx, tourPlaying, timerId, meta }

  function mod360(deg) {
    const safe = toFiniteNumberOrNull(deg);
    if (safe === null) return 0;
    const r = safe % 360;
    return r < 0 ? r + 360 : r;
  }

  function resolveActiveObliquityDeg(jdTtOverride = null) {
    const skyObl = toFiniteNumberOrNull(currentSkyState?.timeState?.obliquityDeg);
    if (jdTtOverride == null && skyObl !== null) return skyObl;
    const jdTt = toFiniteNumberOrNull(jdTtOverride ?? currentSkyState?.timeState?.jdTt)
      ?? (toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc) !== null
        ? currentSkyState.timeState.jdUtc + computeDeltaTSec(currentSkyState.timeState.jdUtc) / 86400.0
        : 2451545.0);
    return trueObliquityDeg(jdTt);
  }

  function buildFallbackRetrogradeLoop(planetName, centerJdUtc) {
    const spanMap = {
      Mercury: 34,
      Venus: 65,
      Mars: 98,
      Jupiter: 145,
      Saturn: 155,
      Uranus: 165,
      Neptune: 165,
      Pluto: 165,
    };
    const halfSpan = spanMap[planetName] || 120;
    const steps = 64;
    const rawPts = [];
    const lons = [];
    const activeLatDeg = toFiniteNumberOrNull(
      activeMode === "birth" ? birthProfile?.latDeg : localProfile?.latDeg
    ) ?? MAUI_BENCHMARK.latDeg;

    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const jd = centerJdUtc + (frac * 2 - 1) * halfSpan;
      const jdTt = jd + computeDeltaTSec(jd) / 86400.0;
      const oblDeg = trueObliquityDeg(jdTt);
      const sampleTime = {
        jdUtc: jd,
        jdTt,
        lstDeg: 0,
        obliquityDeg: oblDeg,
      };
      // computeSolarSystem() natively returns all 10 canonical bodies including Pluto
      const bodies = computeSolarSystem(sampleTime, activeLatDeg);
      const b = bodies.find((x) => x.name === planetName) || null;
      if (!b) continue;
      // Use canonical J2000 unit vector directly (zero double-precession vs of-date raDeg/decDeg!)
      const hasJ2000 = Array.isArray(b.j2000Vec) && b.j2000Vec.length >= 3
        && Number.isFinite(b.j2000Vec[0]) && Number.isFinite(b.j2000Vec[1]) && Number.isFinite(b.j2000Vec[2]);
      let ex, ey, ez;
      if (hasJ2000) {
        [ex, ey, ez] = b.j2000Vec;
      } else if (Number.isFinite(b.raDeg) && Number.isFinite(b.decDeg)) {
        // Un-precess epoch-of-date (raDeg, decDeg) back to J2000 via P^T
        const ra = b.raDeg * Math.PI / 180;
        const dec = b.decDeg * Math.PI / 180;
        const dx = Math.cos(dec) * Math.cos(ra);
        const dy = Math.cos(dec) * Math.sin(ra);
        const dz = Math.sin(dec);
        const P = buildPrecessionNutationMatrix(jd);
        const jx = P[0] * dx + P[1] * dy + P[2] * dz;
        const jy = P[3] * dx + P[4] * dy + P[5] * dz;
        const jz = P[6] * dx + P[7] * dy + P[8] * dz;
        const jl = Math.hypot(jx, jy, jz) || 1.0;
        ex = jx / jl;
        ey = jy / jl;
        ez = jz / jl;
      } else {
        continue;
      }
      rawPts.push([ex, ey, ez]);
      // Strict coordinate-frame purity: use canonical tropical ecliptic longitude from ephemeris.js
      const eclLon = toFiniteNumberOrNull(b.eclLonDeg)
        ?? toFiniteNumberOrNull(computeBodyEclipticLonDeg(planetName, jdTt));
      if (eclLon !== null) {
        lons.push(mod360(eclLon));
      } else {
        const j2000OblRad = (meanObliquityDeg(2451545.0) * Math.PI) / 180;
        const lonRad = Math.atan2(ey * Math.cos(j2000OblRad) + ez * Math.sin(j2000OblRad), ex);
        lons.push(mod360(lonRad * 180 / Math.PI));
      }
    }

    let stationRxIdx = Math.floor(rawPts.length * 0.30);
    let stationDirIdx = Math.floor(rawPts.length * 0.70);
    let prevSign = 1;
    for (let i = 1; i < lons.length; i++) {
      let d = lons[i] - lons[i - 1];
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      const s = d < 0 ? -1 : 1;
      if (prevSign > 0 && s < 0) stationRxIdx = i;
      if (prevSign < 0 && s > 0) stationDirIdx = i;
      prevSign = s;
    }

    const pathJ2000 = rawPts.map((pt, idx) => [
      pt[0],
      pt[1],
      pt[2],
      idx >= stationRxIdx && idx <= stationDirIdx ? 1 : 0,
    ]);

    return { planetName, pathJ2000, stationRxIdx, stationDirIdx, isEclipticSchematic: false };
  }

  function resolveRetrogradeLoopData(planetName) {
    const jdUtc = currentSkyState?.timeState?.jdUtc || localBaseTime.jdUtc;
    let res = null;
    if (typeof astrologyApi.buildRetrogradeJ2000Loop === "function") {
      try {
        const candidate = astrologyApi.buildRetrogradeJ2000Loop(planetName, jdUtc);
        if (candidate && Array.isArray(candidate.pathJ2000) && candidate.pathJ2000.length > 4) {
          res = candidate;
        }
      } catch {
        // fall through to local sampler
      }
    }
    if (!res) res = buildFallbackRetrogradeLoop(planetName, jdUtc);

    // Law 1 strict provenance: NEVER fabricate a detached synthetic S-loop at another planet's longitude!
    // Always preserve the planet's real ephemeris J2000 retrograde arc and annotate below-horizon state honestly.
    const M = currentSkyState?.skyMatrix;
    if (M && res?.pathJ2000?.length > 4) {
      const mid = res.pathJ2000[Math.floor(res.pathJ2000.length * 0.5)];
      const enuZ = M[2] * mid[0] + M[5] * mid[1] + M[8] * mid[2];
      return {
        ...res,
        isBelowHorizon: enuZ <= 0.0,
      };
    }
    return res;
  }

  function pickBestDemoRetrogradePlanet(requestedName = null) {
    const bodies = getAllLivePlanets(currentSkyState);
    if (requestedName && bodies.some((b) => b.name === requestedName)) {
      return requestedName;
    }
    const visHighRx = bodies.find((b) => {
      const alt = toFiniteNumberOrNull(b.altDeg);
      return b.isRetrograde && b.visible && alt !== null && alt > 18 && b.name !== "Sun" && b.name !== "Moon";
    });
    if (visHighRx) return visHighRx.name;
    const visRx = bodies.find((b) => b.isRetrograde && b.visible && b.name !== "Sun" && b.name !== "Moon");
    if (visRx) return visRx.name;
    const anyRx = bodies.find((b) => b.isRetrograde && b.name !== "Sun" && b.name !== "Moon");
    if (anyRx) return anyRx.name;
    const visOuter = bodies.find((b) => {
      const alt = toFiniteNumberOrNull(b.altDeg);
      return b.visible && alt !== null && alt > 18 && ["Jupiter", "Mars", "Saturn", "Mercury", "Venus"].includes(b.name);
    });
    return visOuter?.name || "Jupiter";
  }

  function getVisibleEclipticAnchorDeg() {
    const bodies = currentSkyState?.planets || [];
    const visPlanet = bodies.find((b) => b.visible && Number.isFinite(b.eclLonDeg) && b.name !== "Sun")
      || bodies.find((b) => b.visible && Number.isFinite(b.eclLonDeg));
    if (visPlanet) return mod360(visPlanet.eclLonDeg);
    const lst = currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg ?? 60;
    return mod360(lst);
  }

  function stopDemoTimer() {
    if (activeDemo?.timerId) {
      clearInterval(activeDemo.timerId);
      activeDemo.timerId = null;
    }
  }

  function clearSkyDemo({ preservePersonalOverlay = true } = {}) {
    const prevFormulaStack = activeDemo?.kind === "formula" && Array.isArray(activeDemo.meta?.prevAtlasStack)
      ? activeDemo.meta.prevAtlasStack
      : null;
    stopDemoTimer();
    activeDemo = null;
    engine.clearSkyDemo?.();
    if (skyDemoStageEl) skyDemoStageEl.hidden = true;
    document.body.classList.remove("has-sky-demo");
    stearnsMargins.setDemoExpanded?.(false);
    stearnsMargins.setActiveDemoState?.(null);
    stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_DEMO, { activeDemo: null, activeWedges: [] });
    if (prevFormulaStack && prevFormulaStack.length > 0) {
      replaceAtlasStack(prevFormulaStack, prevFormulaStack[0] ?? null, { preserveReadingContext: true });
    } else {
      if (prevFormulaStack) {
        replaceAtlasStack([], null, { preserveReadingContext: true });
      }
      stateBus.dispatch(ACTION_TYPES.CLEAR_SELECTION, { clearWedges: true });
    }
    if (preservePersonalOverlay && showMyAspectsOnSky && activeMode !== "birth" && !isGuidedTourOpen) {
      applyAmbientPersonalAspects();
    }
    if (typeof syncFullScreenHud === "function") syncFullScreenHud();
  }

  let lastAmbientAspectBeams = [];
  const mobileArcTagsEl = document.getElementById("mobile-arc-tags");
  let lastMobileArcTagsSig = "";

  const ASPECT_SYMBOL_MAP = {
    Conjunction: "\u260C",
    Sextile: "\u26B9",
    Square: "\u25A1",
    Trine: "\u25B3",
    Opposition: "\u260D",
  };

  function syncMobileArcTags() {
    if (!mobileArcTagsEl) return;
    // Keep main mobile sky clean and beginner-friendly (ambient arc labels off the main map; Arcs remain toggleable in View Orb)
    if (!mobileArcTagsEl.hidden) {
      mobileArcTagsEl.hidden = true;
      mobileArcTagsEl.textContent = "";
      lastMobileArcTagsSig = "";
    }
    return;
  }

  function applyAmbientPersonalAspects({ keepElapsed = true } = {}) {
    const anyMarkersOn = showMyAspectsOnSky && (showGoldMarkers || showCyanMarkers);
    if (!anyMarkersOn || compassState.active || skySight?.isActive?.() || activeMode === "birth" || activeDemo || isGuidedTourOpen || isPrintStudioOpen || !natalChart || !currentSkyState) {
      lastAmbientAspectBeams = [];
      syncMobileArcTags();
      return;
    }
    const natalAnchors = [];
    if (natalChart?.sunSign) natalAnchors.push({ label: "Natal Sun", bodyName: "Sun", lonDeg: natalChart.sunSign.eclLonDeg, sign: natalChart.sunSign.name, degFormatted: natalChart.sunSign.degFormatted, house: natalChart.sunSign.house });
    if (natalChart?.moonSign) natalAnchors.push({ label: "Natal Moon", bodyName: "Moon", lonDeg: natalChart.moonSign.eclLonDeg, sign: natalChart.moonSign.name, degFormatted: natalChart.moonSign.degFormatted, house: natalChart.moonSign.house });
    if (!birthProfile?.timeUnknown && natalChart?.risingSign) natalAnchors.push({ label: "Natal Rising", bodyName: "Ascendant", lonDeg: natalChart.risingSign.eclLonDeg, sign: natalChart.risingSign.name, degFormatted: natalChart.risingSign.degFormatted, house: 1 });
    if (!birthProfile?.timeUnknown && natalChart?.mcSign) natalAnchors.push({ label: "Natal MC", bodyName: "Midheaven", lonDeg: natalChart.mcSign.eclLonDeg, sign: natalChart.mcSign.name, degFormatted: natalChart.mcSign.degFormatted, house: natalChart.mcSign.house ?? 10 });

    const liveAll = getAllLivePlanets(currentSkyState);
    const byName = new Map();
    for (const b of liveAll) {
      if (b?.name) byName.set(b.name, b);
    }

    const focusedBody = inspectedEntityIndex != null
      ? liveAll.find((p) => p.entityIndex === inspectedEntityIndex)
      : null;

    const transitPoints = liveAll
      .filter((b) => Number.isFinite(b.eclLonDeg))
      .map((b) => ({
        label: b.name,
        lonDeg: b.eclLonDeg,
        vec: b.j2000Vec || null,
        isRetrograde: Boolean(b.isRetrograde),
      }));

    // Smooth orb-weighted alpha fade so transits glide in/out continuously instead of popping!
    const aspectOrbMax = { Conjunction: 5.0, Opposition: 4.5, Trine: 4.5, Square: 4.5, Sextile: 3.5 };
    const beams = [];
    for (const h of currentDailyBrief?.highlights || []) {
      if (beams.length >= 6) break;
      if (h?.kind !== "aspect") continue;
      const transitLon = toFiniteNumberOrNull(h.transitLonDeg);
      const natalLon = toFiniteNumberOrNull(h.natalLonDeg);
      const orbDeg = toFiniteNumberOrNull(h.orbDeg);
      if (transitLon === null || natalLon === null || orbDeg === null) continue;
      const liveBody = byName.get(h.transitBodyName || h.transitPlanet);
      const orbMax = aspectOrbMax[h.aspectName] || 4.5;
      const t = Math.max(0.0, Math.min(1.0, (orbMax - orbDeg) / Math.max(0.5, orbMax * 0.45)));
      const smoothAlpha = t * t * (3.0 - 2.0 * t);
      beams.push({
        fromLonDeg: toFiniteNumberOrNull(liveBody?.eclLonDeg) ?? transitLon,
        fromVec: liveBody?.j2000Vec || null,
        fromName: h.transitBodyName || h.transitPlanet || liveBody?.name || "",
        toName: h.natalPointLabel || h.natalLabel || (h.natalBodyName ? `Natal ${h.natalBodyName}` : (h.natalPlanet ? `Natal ${h.natalPlanet}` : "")),
        toLonDeg: natalLon,
        aspectName: h.aspectName,
        angleDeg: toFiniteNumberOrNull(h.angleDeg),
        orbDeg,
        tone: h.tone || "flow",
        alpha: Math.max(0.18, smoothAlpha),
        label: h.headline || h.title,
        highlight: h,
      });
    }
    lastAmbientAspectBeams = beams;

    // Interactive Gold / Cyan / Both layer overlay — clean independent layers (never forces sign-dump on all planets!)
    engine.setSkyDemo?.({
      mode: "natal_transits",
      natalAnchors,
      transitPoints,
      beams,
      showGold: showGoldMarkers,
      showCyan: showCyanMarkers,
      showBeams: showAspectBeams && showGoldMarkers && showCyanMarkers,
      focusGoldAll: false,
      focusCyanAll: false,
      focusedTransitName: isFsPureSky ? null : (focusedBody?.name || null),
      forceCyanRings: true,
      keepElapsed,
      dimBackground: false,
      paused: false,
    });
  }

  // ---------------------------------------------------------------------------
  // 5B2. Sky Key Interactive Brass Compass Measurement Controller
  //      (Powered deterministically by `heavens/src/ephemeris/compass-engine.js`)
  // ---------------------------------------------------------------------------
  let cachedCompassPlanetsSkyRef = null;
  let cachedCompassPlanets = [];
  let lastCompassExistingSig = "";
  let lastCompassFormulaSig = "";
  let lastCompassDiagramSig = "";

  function getAllLivePlanets(skyState) {
    // computeSolarSystem() / computeSkyState() natively includes all 10 canonical bodies including Pluto.
    return Array.isArray(skyState?.planets) ? skyState.planets : [];
  }

  function formatCompactRaDecLabel(vec, prefix = "Sky") {
    const eq = j2000VecToEquatorial(vec);
    if (!eq) return prefix;
    const raCompact = eq.raFormatted.replace(/\s+/g, "");
    const decRound = Math.round(eq.decDeg);
    const decStr = `${decRound >= 0 ? "+" : ""}${decRound}\u00b0`;
    return `${prefix} ${raCompact} ${decStr}`;
  }

  function buildCompassQuickCandidates() {
    const list = [];
    const skyPrefix = activeMode === "birth" ? "Birth " : "Live ";
    const order = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"];
    const planets = getAllLivePlanets(currentSkyState);
    for (const name of order) {
      const b = planets.find((p) => p.name === name);
      if (!b) continue;
      list.push({
        kind: "sky",
        sourceKey: `sky:${b.name}`,
        bodyName: b.name,
        shortName: b.name,
        label: `${skyPrefix}${b.name}`,
        entityIndex: b.entityIndex,
        vec: b.j2000Vec || null,
        eclLonDeg: toFiniteNumberOrNull(b.eclLonDeg),
        signName: b.zodiac?.name || null,
        isNatal: false,
      });
    }
    if (activeMode !== "birth" && natalChart) {
      const addNatal = (bodyName, lonDeg, signName, shortName) => {
        const validLon = toFiniteNumberOrNull(lonDeg);
        if (validLon === null) return;
        list.push({
          kind: "natal",
          sourceKey: `natal:${bodyName}`,
          bodyName,
          shortName,
          label: `Natal ${bodyName}`,
          entityIndex: null,
          vec: null,
          eclLonDeg: validLon,
          signName: signName || signForLonDeg(validLon)?.name || null,
          isNatal: true,
        });
      };
      addNatal("Sun", natalChart.sunSign?.eclLonDeg, natalChart.sunSign?.name, "Natal Sun");
      addNatal("Moon", natalChart.moonSign?.eclLonDeg, natalChart.moonSign?.name, "Natal Moon");
      if (!birthProfile?.timeUnknown) {
        const ascLon = toFiniteNumberOrNull(natalChart.risingSign?.eclLonDeg);
        if (ascLon !== null) {
          addNatal("Ascendant", ascLon, natalChart.risingSign?.name, "Natal Rising");
        }
      }
    }
    return list;
  }

  function findExistingAspectsToAnchor(anchorPt) {
    if (!anchorPt || !isAstrologicalTarget(anchorPt)) return [];
    const anchorLon = toFiniteNumberOrNull(anchorPt.eclLonDeg);
    if (anchorLon === null) return [];
    const candidates = buildCompassQuickCandidates();
    const hits = [];
    for (const c of candidates) {
      if (c.sourceKey === anchorPt.sourceKey || !isAstrologicalTarget(c)) continue;
      const delta = computeEclipticDeltaDeg(anchorLon, c.eclLonDeg);
      if (delta === null) continue;
      const { match } = findCompassAspectForDelta(delta);
      if (match && match.major) {
        hits.push({ candidate: c, aspect: match, delta });
      }
    }
    hits.sort((a, b) => a.aspect.orb - b.aspect.orb);
    return hits.slice(0, 5);
  }

  function resolveHostConstellationForPoint(pt) {
    const empty = { entityIndex: null, name: null, iauCode: null, tropicalSign: null, tropicalCode: null };
    if (!pt) return empty;

    // 1. Direct IAU constellation targets (entityIndex 1..88 or kind === "constellation")
    if (isConstellationTarget(pt)) {
      const idx = Number.isInteger(pt.constellationEntityIndex) && pt.constellationEntityIndex >= 1 && pt.constellationEntityIndex <= 88
        ? pt.constellationEntityIndex
        : (Number.isInteger(pt.entityIndex) && pt.entityIndex >= 1 && pt.entityIndex <= 88 ? pt.entityIndex : null);
      const meta = idx != null ? catalogs?.constellationByEntity?.get?.(idx) : null;
      return {
        entityIndex: idx,
        name: meta?.name || pt.label || null,
        iauCode: meta?.iauCode || pt.iauCode || null,
        tropicalSign: null,
        tropicalCode: null,
      };
    }

    // 2. True astronomical IAU host constellation via exact spherical point-in-polygon over
    //    `sky_meta.json.boundaries` — NEVER trust tropical-sign namesake `constellationEntityIndex`!
    const iauHost = Array.isArray(pt.vec) && pt.vec.length >= 3
      ? findIauConstellationForJ2000Vec(pt.vec, catalogs)
      : null;

    // 3. Non-astrological sky points & fixed stars: keep tropical fields strictly null!
    const kindLower = typeof pt.kind === "string" ? pt.kind.toLowerCase() : "";
    if (kindLower === "sky_point" || kindLower === "star" || kindLower === "fixed_star") {
      return {
        entityIndex: iauHost?.entityIndex ?? null,
        name: iauHost?.name ?? null,
        iauCode: iauHost?.iauCode ?? null,
        tropicalSign: null,
        tropicalCode: null,
      };
    }

    // 4. Astrological bodies / natal points: separate true IAU host constellation from tropical zodiac sign
    const validLon = toFiniteNumberOrNull(pt.eclLonDeg);
    const tropicalSign = pt.signName || (validLon !== null ? signForLonDeg(validLon)?.name || null : null);
    const zMeta = tropicalSign
      ? ZODIAC_SIGNS.find((z) => z.name.toLowerCase() === String(tropicalSign).toLowerCase())
      : null;
    const tropicalCode = zMeta?.iauCode || (tropicalSign ? tropicalSign.slice(0, 3) : null);

    return {
      entityIndex: iauHost?.entityIndex ?? null,
      name: iauHost?.name ?? null,
      iauCode: iauHost?.iauCode ?? null,
      tropicalSign,
      tropicalCode,
    };
  }

  function resolveLiveCompassPoint(pt) {
    if (!pt) return null;
    let out = pt;
    if (pt.sourceKey === "sky:zenith" && currentSkyState?.skyMatrix) {
      const M = currentSkyState.skyMatrix;
      const zx = M[2], zy = M[5], zz = M[8];
      const zl = Math.hypot(zx, zy, zz) || 1.0;
      out = {
        ...pt,
        vec: [zx / zl, zy / zl, zz / zl],
        eclLonDeg: null,
      };
    } else if (pt.kind !== "natal" && !pt.isNatal && Number.isInteger(pt.entityIndex) && pt.entityIndex >= 100 && pt.entityIndex <= 111) {
      const live = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === pt.entityIndex);
      if (live) {
        const prefix = activeMode === "birth" ? "Birth " : "Live ";
        const liveLon = toFiniteNumberOrNull(live.eclLonDeg);
        out = {
          ...pt,
          kind: pt.kind || "sky",
          bodyName: live.name || pt.bodyName || null,
          label: `${prefix}${live.name || pt.bodyName || pt.label}`,
          vec: live.j2000Vec || pt.vec,
          eclLonDeg: liveLon !== null ? liveLon : toFiniteNumberOrNull(pt.eclLonDeg),
          signName: live.zodiac?.name || pt.signName || null,
        };
      }
    } else if (isConstellationTarget(pt)) {
      const idx = Number.isInteger(pt.entityIndex) ? pt.entityIndex : pt.constellationEntityIndex;
      const conMeta = idx != null ? catalogs?.constellationByEntity?.get?.(idx) : null;
      const vec = (Array.isArray(pt.vec) && pt.vec.length >= 3)
        ? pt.vec
        : (conMeta?.centroidJ2000 || (idx != null ? engine.layers?.constellations?.getEntityJ2000Centroid?.(idx) : null) || null);
      out = {
        ...pt,
        kind: "constellation",
        label: conMeta?.name || pt.label || (idx != null ? entityDisplayName(idx, catalogs) : "Constellation"),
        iauCode: conMeta?.iauCode || pt.iauCode || null,
        angularRadiusDeg: toFiniteNumberOrNull(conMeta?.angularRadiusDeg ?? pt.angularRadiusDeg),
        vec,
        eclLonDeg: null,
      };
    } else if (pt.kind === "natal" || pt.isNatal) {
      const rawKey = pt.bodyName || pt.shortName || pt.label;
      const canonicalKey = normalizeCanonicalNatalKey(rawKey);
      if (
        birthProfile?.timeUnknown
        && (canonicalKey === "Ascendant" || canonicalKey === "Descendant" || canonicalKey === "Midheaven" || canonicalKey === "IC")
      ) {
        return null;
      }
      const entry = resolveNatalEntryFromChart(canonicalKey);
      const natalLon = toFiniteNumberOrNull(entry?.eclLonDeg);
      if (!entry || natalLon === null) {
        return null;
      }
      const birthVec = resolveNatalJ2000Vec(canonicalKey, natalLon);
      const entrySign = typeof entry.sign === "string"
        ? entry.sign
        : (entry.sign?.name || entry.zodiac?.name || entry.name || signForLonDeg(natalLon)?.name || null);
      out = {
        ...pt,
        bodyName: canonicalKey,
        eclLonDeg: natalLon,
        signName: entrySign,
        vec: birthVec || null,
      };
    }
    const host = resolveHostConstellationForPoint(out);
    return {
      ...out,
      hostConEntityIndex: host.entityIndex,
      hostConName: host.name,
      hostConIauCode: host.iauCode,
      tropicalSign: host.tropicalSign,
      tropicalCode: host.tropicalCode,
    };
  }

  function syncCompassConstellationSpotlight() {
    if (!compassState.active || isGuidedTourOpen || isPrintStudioOpen) return;
    if (compassState.traversal?.active && Number.isInteger(compassState.traversal.entityIndex)) {
      engine.setGuidedConstellationVeil?.("spotlight");
      engine.focus.selectMany([compassState.traversal.entityIndex]);
      return;
    }
    const liveA = resolveLiveCompassPoint(compassState.pointA);
    const liveB = resolveLiveCompassPoint(compassState.pointB);
    const spotIds = [];
    const pushUnique = (id) => {
      if (Number.isInteger(id) && id > 0 && !spotIds.includes(id)) spotIds.push(id);
    };
    if (liveA) {
      if (Number.isInteger(liveA.entityIndex)) pushUnique(liveA.entityIndex);
      if (Number.isInteger(liveA.hostConEntityIndex)) pushUnique(liveA.hostConEntityIndex);
    }
    if (liveB) {
      if (Number.isInteger(liveB.entityIndex)) pushUnique(liveB.entityIndex);
      if (Number.isInteger(liveB.hostConEntityIndex)) pushUnique(liveB.hostConEntityIndex);
    }

    // Only engage the spotlight discard veil once BOTH targets are locked so all 88
    // constellations and labels remain visible & clickable while picking A or B!
    if (liveA && liveB && spotIds.length > 0) {
      engine.setGuidedConstellationVeil?.("spotlight");
      engine.focus.selectMany(spotIds);
    } else {
      engine.setGuidedConstellationVeil?.("off");
      if (spotIds.length > 0) {
        engine.focus.selectMany(spotIds);
      } else {
        engine.focus.clear();
      }
    }
  }

  function formatCompassReadout(ptA, ptB) {
    if (!ptA || !ptB) return null;
    // Always compute deterministically from liveA/liveB (zero dependency on stale WebGL lastMeasurement!)
    return evaluateCompassMeasurement(ptA, ptB, {
      skyMatrix: currentSkyState?.skyMatrix,
      catalogs,
    });
  }

  function projectCompassDemo({ animateOpen = true } = {}) {
    if (!compassState.active) return;
    const liveA = resolveLiveCompassPoint(compassState.pointA);
    const liveB = resolveLiveCompassPoint(compassState.pointB);
    if (!liveA && !liveB) {
      engine.clearSkyDemo?.();
      return;
    }
    const toTargetSpec = (pt) => {
      if (!pt) return null;
      const isCon = isConstellationTarget(pt);
      const isNatalTarget = Boolean(pt.isNatal || pt.kind === "natal");
      const isLivePlanet = !isNatalTarget && Number.isInteger(pt.entityIndex) && pt.entityIndex >= 100 && pt.entityIndex <= 111;
      const isLiveZenith = pt.sourceKey === "sky:zenith";
      return {
        kind: pt.kind,
        bodyName: pt.bodyName ?? null,
        shortName: pt.shortName ?? null,
        label: pt.label,
        name: pt.label,
        entityIndex: Number.isInteger(pt.entityIndex) ? pt.entityIndex : null,
        starIndex: Number.isInteger(pt.starIndex) ? pt.starIndex : null,
        // Live planets & Local Zenith resolve dynamically per frame in sky-demo-layer.js
        vec: (isLivePlanet || isLiveZenith)
          ? null
          : (Array.isArray(pt.vec) && pt.vec.length >= 3 ? pt.vec : null),
        isLiveZenith,
        eclLonDeg: isCon ? null : toFiniteNumberOrNull(pt.eclLonDeg),
        isNatal: isNatalTarget,
      };
    };
    const bothAstro = Boolean(liveA && liveB && isAstrologicalTarget(liveA) && isAstrologicalTarget(liveB));
    engine.setSkyDemo?.({
      mode: "compass_measure",
      targetA: toTargetSpec(liveA || liveB),
      targetB: liveA && liveB ? toTargetSpec(liveB) : null,
      arcType: bothAstro ? "both" : "great_circle",
      animateOpen,
      keepElapsed: !animateOpen,
      dimBackground: false,
      paused: false,
    });
  }

  function syncCompassUi({ refreshGrid = true, clockText = null } = {}) {
    const active = compassState.active;
    document.body.classList.toggle("is-compass-measuring", active);
    for (const btn of [btnCompassMeasure, btnTopCompass, btnMobileCompass, btnFsCompass]) {
      if (!btn) continue;
      btn.setAttribute("aria-pressed", String(active));
      btn.classList.toggle("is-active", active);
    }
    if (stCompassBarEl) stCompassBarEl.hidden = !active;
    if (compassSlotABtn) compassSlotABtn.classList.toggle("is-armed", active && compassState.armedSlot === "A");
    if (compassSlotBBtn) compassSlotBBtn.classList.toggle("is-armed", active && compassState.armedSlot === "B");
    if (compassTraySlotABtn) compassTraySlotABtn.classList.toggle("is-armed", active && compassState.armedSlot === "A");
    if (compassTraySlotBBtn) compassTraySlotBBtn.classList.toggle("is-armed", active && compassState.armedSlot === "B");

    const liveA = resolveLiveCompassPoint(compassState.pointA);
    const liveB = resolveLiveCompassPoint(compassState.pointB);
    const formatSlotText = (pt, fallback) => {
      if (!pt) return fallback;
      if (isConstellationTarget(pt)) {
        return pt.hostConIauCode ? `${pt.label} (${pt.hostConIauCode})` : pt.label;
      }
      if (pt.tropicalCode && isAstrologicalTarget(pt)) {
        return `${pt.label} (${pt.tropicalCode})`;
      }
      if (pt.hostConIauCode && pt.hostConName && pt.hostConName !== pt.label) {
        return `${pt.label} (${pt.hostConIauCode})`;
      }
      return pt.label;
    };
    if (compassSlotAValEl) compassSlotAValEl.textContent = formatSlotText(liveA, "Tap Natal, Sky, or Map\u2026");
    if (compassSlotBValEl) compassSlotBValEl.textContent = formatSlotText(liveB, "Tap 2nd target\u2026");
    if (compassTrayAValEl) compassTrayAValEl.textContent = formatSlotText(liveA, "Pick Anchor\u2026");
    if (compassTrayBValEl) compassTrayBValEl.textContent = formatSlotText(liveB, "Pick Target\u2026");

    const hasBoth = Boolean(liveA && liveB);
    if (btnCompassSwap) btnCompassSwap.hidden = !hasBoth;
    if (btnSkyCompassSwap) btnSkyCompassSwap.hidden = !hasBoth;
    if (btnCompassTraySwap) btnCompassTraySwap.hidden = !hasBoth;

    // Show explicitly spotlighted IAU constellations only (never mislabeled tropical signs)
    if (stCompassConstellationsEl) {
      const cons = [];
      if (liveA?.hostConName) cons.push(liveA.hostConName);
      if (liveB?.hostConName && !cons.includes(liveB.hostConName)) cons.push(liveB.hostConName);
      if (active && cons.length > 0) {
        stCompassConstellationsEl.hidden = false;
        const veilSuffix = hasBoth ? " (Pure Stars)" : "";
        stCompassConstellationsEl.textContent = cons.length === 2
          ? `Constellations spotlighted: ${cons[0]} \u2194 ${cons[1]}${veilSuffix}`
          : `Constellation spotlighted: ${cons[0]}${veilSuffix}`;
      } else {
        stCompassConstellationsEl.hidden = true;
      }
    }

    const readout = active && hasBoth ? formatCompassReadout(liveA, liveB) : null;
    if (stCompassReadoutEl) stCompassReadoutEl.hidden = !readout;
    if (readout) {
      if (compassSepDegEl) compassSepDegEl.textContent = readout.sepText;
      if (compassAspectValEl) compassAspectValEl.textContent = readout.aspectText;
    } else {
      if (compassSepDegEl) compassSepDegEl.textContent = "";
      if (compassAspectValEl) compassAspectValEl.textContent = "";
    }

    // Right-docked Sky-Key Compass Drawer (hidden cleanly in Pure Sky / Hide UI!)
    const showDrawer = active && !isTarotIntro && !isGuidedTourOpen && !isPrintStudioOpen && !isFsPureSky;
    if (compassDrawerEl) {
      compassDrawerEl.hidden = !showDrawer;
    }
    if (showDrawer) {
      // Render Sky-Key quick-pick chips (only on grid refresh so 60fps playback stays silky!)
      if (refreshGrid && compassTrayQuickPickEl) {
        const candidates = buildCompassQuickCandidates();
        compassTrayQuickPickEl.innerHTML = "";
        for (const c of candidates) {
          const chip = document.createElement("button");
          chip.type = "button";
          const isA = Boolean(liveA && (liveA.sourceKey === c.sourceKey || (!liveA.sourceKey && liveA.entityIndex != null && liveA.entityIndex === c.entityIndex)));
          const isB = Boolean(liveB && (liveB.sourceKey === c.sourceKey || (!liveB.sourceKey && liveB.entityIndex != null && liveB.entityIndex === c.entityIndex)));
          chip.className = `compass-qp-chip${c.isNatal ? " is-natal" : ""}${isA ? " is-compass-a" : ""}${isB ? " is-compass-b" : ""}`;
          chip.title = isA
            ? `${c.label} (Point A \u2014 click to move to B)`
            : (isB
              ? `${c.label} (Point B \u2014 click to clear)`
              : `Measure ${liveA ? `${liveA.label} to ${c.label}` : c.label}`);
          const badgeHtml = isA
            ? `<span class="compass-qp-badge">A</span>`
            : (isB ? `<span class="compass-qp-badge">B</span>` : "");
          chip.innerHTML = `<span class="compass-qp-glyph" aria-hidden="true">${svgBodyGlyph(c.bodyName, { size: 13 })}</span><span>${c.shortName}</span>${badgeHtml}`;
          chip.addEventListener("click", (ev) => {
            ev.stopPropagation();
            assignCompassPoint(c);
          });
          compassTrayQuickPickEl.appendChild(chip);
        }
      }

      // Live Dynamic Compass Brass-Dividers SVG Diagram + Exact Equation Numbers (Strict Laws 1-4!)
      if (compassLiveDiagramEl) {
        if (hasBoth && liveA && liveB) {
          const evalRes = evaluateCompassMeasurement(liveA, liveB, {
            skyMatrix: currentSkyState?.skyMatrix,
            catalogs,
          });
          const isAstroMode = evalRes?.mode === "astrological_aspect";
          const sepDeg = toFiniteNumberOrNull(evalRes?.sepDeg);
          const eclDelta = isAstroMode ? toFiniteNumberOrNull(evalRes?.eclDelta) : null;
          const displayDeg = isAstroMode && eclDelta !== null ? eclDelta : sepDeg;
          const clampedDeg = displayDeg !== null ? Math.max(0, Math.min(180, displayDeg)) : 0;
          const rad = (clampedDeg * Math.PI) / 180;
          const cx = 148, cy = 86, r = 64;
          const halfRad = rad * 0.5;
          const ax = cx - Math.sin(halfRad) * r;
          const ay = cy - Math.cos(halfRad) * r;
          const bx = cx + Math.sin(halfRad) * r;
          const by = cy - Math.cos(halfRad) * r;
          const arcR = 38;
          const aAx = cx - Math.sin(halfRad) * arcR;
          const aAy = cy - Math.cos(halfRad) * arcR;
          const aBx = cx + Math.sin(halfRad) * arcR;
          const aBy = cy - Math.cos(halfRad) * arcR;
          const largeArc = clampedDeg > 180 ? 1 : 0;
          const badgeShort = displayDeg === null
            ? "MEASURE"
            : (isAstroMode && evalRes?.aspectMatch
                ? `${clampedDeg.toFixed(1)}\u00b0 ${evalRes.aspectMatch.name.toUpperCase()}`
                : `${clampedDeg.toFixed(1)}\u00b0 ARC`);

          const lonA = isAstroMode ? toFiniteNumberOrNull(liveA.eclLonDeg) : null;
          const lonB = isAstroMode ? toFiniteNumberOrNull(liveB.eclLonDeg) : null;
          let eqMain = "";
          let eqSub = "";
          if (isAstroMode && lonA !== null && lonB !== null && eclDelta !== null) {
            eqMain = `\u0394\u03bb = |${lonA.toFixed(1)}\u00b0 \u2212 ${lonB.toFixed(1)}\u00b0| = ${eclDelta.toFixed(1)}\u00b0`;
            const orbPart = evalRes?.aspectMatch
              ? `Orb ${evalRes.aspectMatch.orb.toFixed(1)}\u00b0`
              : (evalRes?.nearestAspect ? `${evalRes.nearestGap.toFixed(1)}\u00b0 from ${evalRes.nearestAspect.name}` : "");
            const gcPart = sepDeg !== null ? `Sky Arc \u03b8 = ${sepDeg.toFixed(1)}\u00b0` : "";
            eqSub = [gcPart, orbPart].filter(Boolean).join(" \u00b7 ");
          } else if (sepDeg !== null) {
            eqMain = `\u03b8 = atan2(\u2016vA \u00d7 vB\u2016, vA \u00b7 vB) = ${sepDeg.toFixed(1)}\u00b0`;
            const altA = toFiniteNumberOrNull(evalRes?.astroA?.horizontal?.altDeg);
            const altB = toFiniteNumberOrNull(evalRes?.astroB?.horizontal?.altDeg);
            eqSub = (altA !== null && altB !== null)
              ? `Alt ${altA >= 0 ? "+" : ""}${Math.round(altA)}\u00b0 \u2194 ${altB >= 0 ? "+" : ""}${Math.round(altB)}\u00b0`
              : "J2000 Great-Circle Geodesic";
          }

          const shortA = String(liveA.shortName || liveA.label || "A").slice(0, 14);
          const shortB = String(liveB.shortName || liveB.label || "B").slice(0, 14);
          const diagSig = `${shortA}|${shortB}|${badgeShort}|${eqMain}|${eqSub}`;
          compassLiveDiagramEl.hidden = false;
          if (refreshGrid || diagSig !== lastCompassDiagramSig) {
            lastCompassDiagramSig = diagSig;
            const escSvg = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            compassLiveDiagramEl.innerHTML = `
            <svg class="compass-live-diagram-svg" viewBox="0 0 296 116" aria-hidden="true">
              <text x="${cx}" y="15" text-anchor="middle" fill="var(--ink-gold-bright, #f4cf6e)" font-family="EB Garamond, Georgia, serif" font-size="12" letter-spacing="1.4">${escSvg(badgeShort)}</text>
              <path d="M ${cx - r} ${cy + 6} A ${r} ${r} 0 0 1 ${cx + r} ${cy + 6}" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-width="1" stroke-dasharray="2 3"/>
              <path d="M ${aAx.toFixed(1)} ${(aAy + 6).toFixed(1)} A ${arcR} ${arcR} 0 ${largeArc} 1 ${aBx.toFixed(1)} ${(aBy + 6).toFixed(1)}" fill="none" stroke="var(--ink-gold-bright, #f4cf6e)" stroke-width="1.6"/>
              <line x1="${cx}" y1="${cy + 6}" x2="${ax.toFixed(1)}" y2="${(ay + 6).toFixed(1)}" stroke="var(--ink-gold-bright, #f4cf6e)" stroke-width="1.35"/>
              <line x1="${cx}" y1="${cy + 6}" x2="${bx.toFixed(1)}" y2="${(by + 6).toFixed(1)}" stroke="var(--ink-cream, #f5eedb)" stroke-width="1.35"/>
              <circle cx="${cx}" cy="${cy + 6}" r="3.4" fill="none" stroke="var(--ink-gold-bright, #f4cf6e)" stroke-width="1.2"/>
              <circle cx="${cx}" cy="${cy + 6}" r="1.2" fill="var(--ink-gold-bright, #f4cf6e)"/>
              <circle cx="${ax.toFixed(1)}" cy="${(ay + 6).toFixed(1)}" r="3.1" fill="var(--ink-gold-bright, #f4cf6e)"/>
              <circle cx="${bx.toFixed(1)}" cy="${(by + 6).toFixed(1)}" r="3.1" fill="var(--ink-cream, #f5eedb)"/>
              <text x="10" y="108" text-anchor="start" fill="var(--ink-gold-bright, #f4cf6e)" font-family="EB Garamond, Georgia, serif" font-size="11">A \u00b7 ${escSvg(shortA)}</text>
              <text x="286" y="108" text-anchor="end" fill="var(--ink-cream, #f5eedb)" font-family="EB Garamond, Georgia, serif" font-size="11">${escSvg(shortB)} \u00b7 B</text>
            </svg>
            ${eqMain ? `<div class="compass-eq-line">${escSvg(eqMain)}</div>` : ""}
            ${eqSub ? `<div class="compass-eq-sub">${escSvg(eqSub)}</div>` : ""}
          `;
          }
        } else {
          lastCompassDiagramSig = "";
          compassLiveDiagramEl.hidden = true;
          compassLiveDiagramEl.textContent = "";
        }
      }

      // Render Deterministic Astronomical / Astrological Readout via compass-engine.js
      const singleAnchor = liveA || liveB;
      const singleSlot = liveA ? "A" : "B";
      if (compassInsightBadgeEl && compassInsightAnglesEl && compassInsightMeaningEl) {
        if (hasBoth && readout) {
          compassInsightBadgeEl.textContent = readout.badgeText;
          compassInsightBadgeEl.className = readout.badgeClass;
          compassInsightAnglesEl.textContent = readout.anglesText;
          if (readout.mode === "constellation_pair") {
            // Avoid repeating the arc angle and horizon lines already engraved above; keep concise lore/origin note only
            const eraMatch = String(readout.meaningText || "").match(/Catalog origins:\s*(.+)$/);
            compassInsightMeaningEl.textContent = eraMatch ? eraMatch[1].trim() : "";
          } else {
            compassInsightMeaningEl.textContent = readout.meaningText;
          }
        } else if (singleAnchor) {
          const anchorInfo = evaluateCompassAnchor(singleAnchor, {
            skyMatrix: currentSkyState?.skyMatrix,
            catalogs,
            slotLabel: singleSlot,
          });
          if (anchorInfo) {
            compassInsightBadgeEl.textContent = anchorInfo.badgeText;
            compassInsightBadgeEl.className = anchorInfo.badgeClass;
            compassInsightAnglesEl.textContent = anchorInfo.anglesText;
            compassInsightMeaningEl.textContent = anchorInfo.meaningText;
          }
        } else {
          compassInsightBadgeEl.textContent = "COMPASS READY";
          compassInsightBadgeEl.className = "compass-insight-badge";
          compassInsightAnglesEl.textContent = "Pick any two targets in the sky.";
          compassInsightMeaningEl.textContent = "";
        }
      }

      // 10-Team Research Consensus 5-Step "Decode the Sky" Formula Card — strictly for astrological aspects (omit Sky Arc / Domain boilerplate!)
      const formulaEl = document.getElementById("compass-insight-formula");
      if (formulaEl) {
        const bothAstro = Boolean(hasBoth && liveA && liveB && isAstrologicalTarget(liveA) && isAstrologicalTarget(liveB));
        if (bothAstro) {
          const lonA = toFiniteNumberOrNull(liveA.eclLonDeg);
          const lonB = toFiniteNumberOrNull(liveB.eclLonDeg);
          const fSig = `${liveA.sourceKey || liveA.label}|${liveB.sourceKey || liveB.label}|${lonA?.toFixed(1) ?? "n"}|${lonB?.toFixed(1) ?? "n"}|a`;
          if (refreshGrid || fSig !== lastCompassFormulaSig) {
            lastCompassFormulaSig = fSig;
            let formula = null;
            const delta = computeEclipticDeltaDeg(lonA, lonB);
            const aspLookup = delta !== null ? findCompassAspectForDelta(delta) : null;
            const aspHit = aspLookup?.match || null;
            const bothNatal = Boolean(liveA.isNatal && liveB.isNatal);
            let directionality = null;
            if (aspHit && currentSkyState?.timeState?.jdUtc != null) {
              const jdNext = currentSkyState.timeState.jdUtc + (1.0 / 24.0);
              const nextTime = computeTimeState({ jdUtc: jdNext, lonDeg: currentSkyState.lonDeg });
              const nextSol = computeSolarSystem(nextTime, currentSkyState.latDeg);
              const findNextLon = (pt) => {
                if (pt.isNatal) return toFiniteNumberOrNull(pt.eclLonDeg);
                const bName = String(pt.bodyName || "").trim();
                const found = (nextSol || []).find((p) => p.name === bName);
                return toFiniteNumberOrNull(found?.eclLonDeg);
              };
              directionality = computeAspectDirectionality({
                lonA,
                lonB,
                nextLonA: bothNatal ? lonA : findNextLon(liveA),
                nextLonB: bothNatal ? lonB : findNextLon(liveB),
                exactAngleDeg: aspHit.angle,
                bodyAName: liveA.bodyName || "",
                bodyBName: liveB.bodyName || "",
                bothNatal,
              });
            }
            const signFromLon = (l) => {
              const v = toFiniteNumberOrNull(l);
              if (v === null) return "";
              const idx = Math.floor((((v % 360) + 360) % 360) / 30) % 12;
              return ZODIAC_SIGNS[idx]?.name || "";
            };
            const isRxA = liveA.isNatal
              ? Boolean((natalChart?.placements || []).find((p) => p.name === liveA.bodyName)?.isRetrograde)
              : Boolean(getAllLivePlanets(currentSkyState).find((p) => p.name === liveA.bodyName)?.isRetrograde);
            formula = buildSkyFormulaBreakdown({
              domain: "astrology",
              bodyAName: liveA.bodyName || liveA.label,
              signAName: liveA.signName || signFromLon(lonA),
              isRetrogradeA: isRxA,
              bodyBName: liveB.bodyName || liveB.label,
              signBName: liveB.signName || signFromLon(lonB),
              isNatalB: Boolean(liveB.isNatal),
              aspectName: aspHit?.name || "",
              aspectAngleDeg: aspHit?.angle ?? null,
              orbDeg: aspHit?.orb ?? (aspHit && delta !== null ? Math.abs(delta - aspHit.angle) : null),
              directionality,
            });
            if (formula) {
              formulaEl.hidden = false;
              formulaEl.innerHTML = "";
              const stepsWrap = document.createElement("div");
              stepsWrap.className = "compass-formula-steps";
              const noteEl = document.createElement("div");
              noteEl.className = "formula-step-note";
              noteEl.hidden = true;
              for (const s of formula.steps) {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = `formula-step-pill${/DIRECTION/i.test(s.num) ? " is-direction" : ""}`;
                btn.title = s.detail || "";
                btn.innerHTML = `<span class="formula-step-num">${s.num}</span><span class="formula-step-val">${s.label}</span>`;
                btn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  const already = btn.classList.contains("is-selected");
                  for (const sib of stepsWrap.querySelectorAll(".formula-step-pill")) sib.classList.remove("is-selected");
                  if (already) {
                    noteEl.hidden = true;
                  } else {
                    btn.classList.add("is-selected");
                    noteEl.textContent = `${s.num} (${s.label}): ${s.detail}`;
                    noteEl.hidden = false;
                  }
                });
                stepsWrap.appendChild(btn);
              }
              const synEl = document.createElement("p");
              synEl.className = "formula-synthesis-line";
              synEl.textContent = formula.synthesis;
              formulaEl.appendChild(stepsWrap);
              formulaEl.appendChild(noteEl);
              formulaEl.appendChild(synEl);
            } else {
              formulaEl.hidden = true;
            }
          }
        } else {
          lastCompassFormulaSig = "";
          formulaEl.hidden = true;
          formulaEl.innerHTML = "";
        }
      }

      // Show existing live major aspects to the pinned astrological anchor (updates smoothly during 7d/30d playback when hits change!)
      if (compassInsightExistingEl) {
        const aspectAnchor = liveA || liveB;
        const otherPt = liveA ? liveB : liveA;
        const targetArmSlot = liveA ? "B" : "A";
        const existingHits = (aspectAnchor && isAstrologicalTarget(aspectAnchor))
          ? findExistingAspectsToAnchor(aspectAnchor)
          : [];
        const sig = aspectAnchor && existingHits.length > 0
          ? `${aspectAnchor.sourceKey || aspectAnchor.label}|${otherPt?.sourceKey || ""}|${existingHits.map((h) => `${h.candidate.sourceKey}:${h.aspect.name}:${h.aspect.orb.toFixed(1)}`).join(",")}`
          : "none";
        if (refreshGrid || sig !== lastCompassExistingSig) {
          lastCompassExistingSig = sig;
          if (aspectAnchor && existingHits.length > 0) {
            compassInsightExistingEl.hidden = false;
            compassInsightExistingEl.innerHTML = `<span class="compass-existing-label">Active aspects to ${aspectAnchor.label}:</span>`;
            for (const hit of existingHits) {
              const pill = document.createElement("button");
              pill.type = "button";
              const isCurrentOther = Boolean(otherPt && otherPt.sourceKey === hit.candidate.sourceKey);
              pill.className = `compass-aspect-pill${isCurrentOther ? " is-active" : ""}`;
              pill.textContent = `${hit.aspect.symbol} ${hit.aspect.name} ${hit.candidate.shortName} (${hit.aspect.orb.toFixed(1)}\u00b0)`;
              pill.addEventListener("click", (ev) => {
                ev.stopPropagation();
                compassState.armedSlot = targetArmSlot;
                assignCompassPoint(hit.candidate);
              });
              compassInsightExistingEl.appendChild(pill);
            }
          } else {
            compassInsightExistingEl.hidden = true;
            compassInsightExistingEl.textContent = "";
          }
        }
      }
    }

    // Hide the redundant top sky-compass-pill whenever the right-side Compass Panel is shown
    if (skyCompassPillEl) {
      skyCompassPillEl.hidden = true;
    }
    syncCompassArcLabel();

    // Never tear down #st-ephemeris-grid on 60fps playback ticks (T2-PB-P0-1)!
    if (refreshGrid) {
      syncCompassConstellationSpotlight();
      stearnsMargins.renderEphemerisGrid?.();
      stearnsMargins.renderNatalFolio?.();
      stearnsMargins.renderSymbolsLegend?.();
    }

    const compassEval = hasBoth && liveA && liveB
      ? evaluateCompassMeasurement(liveA, liveB, {
          skyMatrix: currentSkyState?.skyMatrix,
          catalogs,
        })
      : null;
    stateBus.dispatch(ACTION_TYPES.UPDATE_COMPASS, {
      active,
      anchorA: liveA || null,
      anchorB: liveB || null,
      measurement: compassEval
        ? {
            ...compassEval,
            readout: readout
              ? [readout.sepText, readout.aspectText].filter(Boolean).join(" \u00b7 ")
              : "",
          }
        : null,
    });
    const liveBearingDeg = toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0;
    const liveClockText = clockText || timeReadout?.textContent || "";
    const nowTsMs = Date.now();
    desktopInstruments?.setCompassActive?.(active);
    desktopInstruments?.updateCompassMeasurement?.(liveA || null, liveB || null, {
      skyMatrix: currentSkyState?.skyMatrix,
      skyMeta: catalogs?.meta,
      catalogs,
      bearingDeg: liveBearingDeg,
      clockText: liveClockText,
      timestampMs: nowTsMs,
    });
    mobileInstruments?.setCompassActive?.(active);
    mobileInstruments?.updateCompassMeasurement?.(liveA || null, liveB || null, {
      skyMatrix: currentSkyState?.skyMatrix,
      skyMeta: catalogs?.meta,
      catalogs,
      bearingDeg: liveBearingDeg,
      clockText: liveClockText,
      timestampMs: nowTsMs,
    });
  }

  function syncCompassArcLabel() {
    if (!skyCompassArcLabelEl) return;
    if (
      !compassState.active ||
      isTarotIntro ||
      isGuidedTourOpen ||
      isPrintStudioOpen ||
      isFsPureSky ||
      currentView !== "zenith"
    ) {
      if (!skyCompassArcLabelEl.hidden) skyCompassArcLabelEl.hidden = true;
      if (!compassState.active && skyCompassArcLabelEl.textContent !== "") {
        skyCompassArcLabelEl.textContent = "";
      }
      lastCompassArcLabelSig = "";
      return;
    }
    const demoState = engine.getSkyDemoState?.() ?? null;
    const m = demoState?.measurement;
    const eclDeg = toFiniteNumberOrNull(m?.eclipticDeltaDeg);
    const gcDeg = toFiniteNumberOrNull(m?.greatCircleDeg);
    const degVal = eclDeg ?? gcDeg;
    const mid = Array.isArray(m?.midpointSheetXY) && m.midpointSheetXY.length >= 2 ? m.midpointSheetXY : null;
    if (degVal !== null && mid) {
      const proj = engine.projectWorldToClient?.(mid[0], mid[1], 0);
      if (proj && proj.visible) {
        const labelText = (eclDeg !== null && gcDeg !== null && Math.abs(eclDeg - gcDeg) > 0.5)
          ? `\u0394\u03bb ${eclDeg.toFixed(1)}\u00b0 \u00b7 ${gcDeg.toFixed(1)}\u00b0 sky`
          : `${degVal.toFixed(1)}\u00b0`;
        skyCompassArcLabelEl.hidden = false;
        if (skyCompassArcLabelEl.textContent !== labelText) {
          skyCompassArcLabelEl.textContent = labelText;
        }
        skyCompassArcLabelEl.style.transform = `translate3d(${Math.round(proj.clientX)}px, ${Math.round(proj.clientY)}px, 0) translate(-50%, -120%)`;
        if (labelText !== lastCompassArcLabelSig) {
          lastCompassArcLabelSig = labelText;
          stateBus.markSurfaceSynced("brassCompass", {
            active: true,
            readout: labelText,
          });
        }
        return;
      }
    }
    if (!skyCompassArcLabelEl.hidden) skyCompassArcLabelEl.hidden = true;
  }

  function syncCompassBearingMirrors() {
    if (compassState.active) {
      syncCompassUi({ refreshGrid: false });
    } else if (typeof desktopInstruments?.syncCompassMirrorFromSnapshot === "function") {
      desktopInstruments.syncCompassMirrorFromSnapshot();
    } else {
      desktopInstruments?.updateCompassMirror?.(null);
    }
  }

  function setCompassMeasureActive(on, { silent = false, preserveSkyDemo = false, skipSkyDemo = false } = {}) {
    const next = Boolean(on);
    if (compassState.active === next) return;
    compassState.active = next;
    compassState.openedByReading = false;
    document.body.classList.toggle("is-compass-open", next);
    if (next) {
      if (isFsPureSky) setFsPureSky(false);
      calendarJournalController?.closeDesktop?.({ silent: true });
      compassState.prevAtlasStack = [...atlasStack];
      compassState.prevInspected = inspectedEntityIndex;
      if (activeDemo && !isGuidedTourOpen && !preserveSkyDemo) {
        clearSkyDemo({ preservePersonalOverlay: false });
      }
      // If a single planet is currently focused on the sky (e.g. Jupiter or Pluto), pre-pin it as Anchor A automatically!
      if (!compassState.pointA && Number.isInteger(inspectedEntityIndex) && inspectedEntityIndex >= 100 && inspectedEntityIndex <= 111) {
        const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === inspectedEntityIndex);
        if (body) {
          const prefix = activeMode === "birth" ? "Birth " : "Live ";
          compassState.pointA = {
            kind: "sky",
            sourceKey: `sky:${body.name}`,
            bodyName: body.name,
            label: `${prefix}${body.name}`,
            entityIndex: body.entityIndex,
            vec: body.j2000Vec || null,
            eclLonDeg: toFiniteNumberOrNull(body.eclLonDeg),
            signName: body.zodiac?.name || null,
          };
        }
      }
      compassState.armedSlot = compassState.pointA ? "B" : "A";
      // On mobile, keep Sky Key and Chart open when Brass Compass activates so users can pick directly
      // from Sky Key / Chart without losing their place; close non-pickable sheets cleanly.
      if (isMobileViewport()) {
        if (activeMobileSheet && activeMobileSheet !== "skykey" && activeMobileSheet !== "chart") {
          closeMobileSheet({ silent: true });
        }
        mobileInstruments?.closeAllPopovers?.();
        syncMobileStageShift();
      }
      syncCompassConstellationSpotlight();
      if (!skipSkyDemo) {
        projectCompassDemo({ animateOpen: true });
      }
      if (!silent) soundEngine.play("viewSwitch");
    } else {
      compassState.pointA = null;
      compassState.pointB = null;
      compassState.armedSlot = "A";
      compassState.traversal = { active: false, t: null, entityIndex: null, name: "" };
      engine.setCompassTraversalProgress?.(null, "");
      engine.setHorizonPull?.(null);
      if (!isGuidedTourOpen) {
        engine.setGuidedConstellationVeil?.("off");
      }
      if (isMobileViewport()) {
        const cmpEl = document.getElementById("mobile-compass-stage");
        if (cmpEl) {
          cmpEl.classList.remove("is-expanded", "is-dragging");
          cmpEl.style.maxHeight = "";
          cmpEl.style.height = "";
        }
        if (!activeMobileSheet && mobileDynamicFrameActive) {
          mobileDynamicFrameActive = false;
          engine.setMobileSheetDynamicFrame?.(null);
        }
        syncMobileStageShift();
      }
      if (!activeDemo && !isGuidedTourOpen) {
        engine.clearSkyDemo?.();
        if (compassState.prevAtlasStack.length > 0) {
          replaceAtlasStack(compassState.prevAtlasStack, compassState.prevInspected);
        } else if (skyVeilMode === "focus") {
          const visIds = (currentSkyState?.planets || [])
            .filter((p) => p?.visible && (p.name !== "Sun" || currentSkyState.showSun) && Number.isInteger(p.entityIndex))
            .map((p) => p.entityIndex);
          if (visIds.length > 0) engine.focus.selectMany(visIds);
          else engine.focus.clear();
          syncAllStackViews();
        } else {
          engine.focus.clear();
          syncAllStackViews();
        }
        if (showMyAspectsOnSky && activeMode !== "birth") {
          applyAmbientPersonalAspects({ keepElapsed: false });
        }
      }
      compassState.prevAtlasStack = [];
      compassState.prevInspected = null;
      if (!silent) soundEngine.play("panelClose");
    }
    syncCompassUi();
  }

  function assignCompassPoint(pt) {
    if (!pt) return;
    if (!compassState.active) {
      setCompassMeasureActive(true, { silent: true });
    }
    compassState.openedByReading = false;
    const canonicalKey = (p) => {
      if (!p) return null;
      // In Birth Mode, sky planets ARE the natal planets at the exact birth epoch —
      // unify `sky:<Body>` and `natal:<Body>` so Birth Sun <-> Natal Sun never self-collides!
      if (activeMode === "birth" && typeof p.sourceKey === "string") {
        const m = p.sourceKey.match(/^(?:sky|natal):(.+)$/i);
        if (m) return `birth:${m[1].trim().toLowerCase()}`;
      }
      return p.sourceKey || null;
    };
    const isSame = (other) => {
      if (!other) return false;
      const k1 = canonicalKey(pt);
      const k2 = canonicalKey(other);
      if (k1 && k2 && k1 === k2) return true;
      return Boolean(
        (!pt.sourceKey && !other.sourceKey && pt.entityIndex != null && other.entityIndex != null && pt.entityIndex === other.entityIndex) ||
        (!pt.sourceKey && !other.sourceKey && pt.label && other.label && pt.label === other.label)
      );
    };
    if (isSame(compassState.pointA)) {
      // A -> B cycling without losing existing Point B (swaps if B occupied; moves A -> B if B empty)
      if (compassState.pointB) {
        const prevB = compassState.pointB;
        compassState.pointA = prevB;
        compassState.pointB = pt;
        compassState.armedSlot = "B";
      } else {
        compassState.pointA = null;
        compassState.pointB = pt;
        compassState.armedSlot = "A";
      }
    } else if (isSame(compassState.pointB)) {
      // B -> Clear without losing Point A!
      compassState.pointB = null;
      compassState.armedSlot = compassState.pointA ? "B" : "A";
    } else if (compassState.armedSlot === "A" || !compassState.pointA) {
      compassState.pointA = pt;
      compassState.armedSlot = "B";
    } else {
      compassState.pointB = pt;
      compassState.armedSlot = compassState.pointA ? "B" : "A";
    }
    syncCompassConstellationSpotlight();
    projectCompassDemo({ animateOpen: true });
    syncCompassUi();
    soundEngine.play("tapSoft");
  }

  function normalizeCanonicalNatalKey(rawName) {
    const stripped = String(rawName || "").trim().replace(/^(?:natal|your|birth)\s+/i, "").trim();
    const lower = stripped.toLowerCase();
    if (lower === "rising" || lower === "ascendant" || lower === "asc") return "Ascendant";
    if (lower === "descendant" || lower === "dsc") return "Descendant";
    if (lower === "mc" || lower === "midheaven" || lower === "medium coeli") return "Midheaven";
    if (lower === "ic" || lower === "imum coeli" || lower === "imumcoeli") return "IC";
    if (lower === "mean node" || lower === "meannode" || lower === "mean north node" || lower === "meannorthnode") return "Mean North Node";
    if (lower === "north node" || lower === "northnode" || lower === "true node" || lower === "truenode" || lower === "true north node") return "North Node";
    if (lower === "south node" || lower === "southnode") return "South Node";
    return stripped || "Natal";
  }

  function resolveNatalEntryFromChart(rawName) {
    if (!rawName || !natalChart) return null;
    const canonical = normalizeCanonicalNatalKey(rawName);
    if (canonical === "Ascendant") return natalChart.risingSign || null;
    if (canonical === "Descendant") return natalChart.descendantSign || null;
    if (canonical === "Midheaven") return natalChart.mcSign || null;
    if (canonical === "IC") return natalChart.icSign || null;
    if (canonical === "Mean North Node") return natalChart.meanNorthNodeSign || null;
    if (canonical === "North Node") return natalChart.northNodeSign || null;
    if (canonical === "South Node") return natalChart.southNodeSign || null;
    const lowerC = canonical.toLowerCase();
    const pl = (natalChart.placements || []).find((p) => String(p?.name || "").toLowerCase() === lowerC);
    if (pl) return pl;
    if (lowerC === "sun") return natalChart.sunSign || null;
    if (lowerC === "moon") return natalChart.moonSign || null;
    return null;
  }

  function resolveNatalJ2000Vec(rawName, fallbackLonDeg = null) {
    const entry = resolveNatalEntryFromChart(rawName);
    if (Array.isArray(entry?.j2000Vec) && entry.j2000Vec.length >= 3 && entry.j2000Vec.every(Number.isFinite)) {
      return entry.j2000Vec;
    }
    const validLon = toFiniteNumberOrNull(fallbackLonDeg ?? entry?.eclLonDeg);
    if (validLon === null) return null;
    const birthJdUtc = toFiniteNumberOrNull(natalChart?.timeState?.jdUtc) ?? currentSkyState?.timeState?.jdUtc;
    const birthJdTt = toFiniteNumberOrNull(natalChart?.timeState?.jdTt)
      ?? (toFiniteNumberOrNull(birthJdUtc) !== null ? birthJdUtc + computeDeltaTSec(birthJdUtc) / 86400.0 : null);
    const birthOblDeg = toFiniteNumberOrNull(natalChart?.timeState?.obliquityDeg)
      ?? resolveActiveObliquityDeg(birthJdTt);
    return eclipticLonLatToJ2000Vec(validLon, 0, birthJdUtc, birthOblDeg);
  }

  function syncCompassToReadingAspect(hit, opts = {}) {
    if (!hit || isMobileViewport() || isTarotIntro || isGuidedTourOpen || isPrintStudioOpen) return;
    const planets = getAllLivePlanets(currentSkyState);
    const findSkyBody = (name) => {
      if (!name) return null;
      const lower = String(name).trim().toLowerCase();
      return planets.find((p) => String(p?.name || "").trim().toLowerCase() === lower) || null;
    };
    const normalizeNatalKey = normalizeCanonicalNatalKey;
    const resolveNatalLonAndSign = (rawName, existingLon, existingSign) => {
      let lon = toFiniteNumberOrNull(existingLon);
      let sign = existingSign || null;
      const entry = rawName ? resolveNatalEntryFromChart(rawName) : null;
      if (lon === null && entry) {
        lon = toFiniteNumberOrNull(entry.eclLonDeg);
      }
      if (!sign && entry) {
        sign = typeof entry.sign === "string"
          ? entry.sign
          : (entry.sign?.name || entry.zodiac?.name || entry.name || null);
      }
      return { lon, sign };
    };
    const makeNatalPt = (bodyName, label, lonVal, signName) => {
      const resolved = resolveNatalLonAndSign(bodyName || label, lonVal, signName);
      const validLon = resolved.lon;
      if (validLon === null) return null;
      const canonicalNatalKey = normalizeNatalKey(bodyName || label);
      const vec = resolveNatalJ2000Vec(canonicalNatalKey, validLon);
      const cleanLabel = String(label || canonicalNatalKey).trim();
      return {
        kind: "natal",
        sourceKey: `natal:${canonicalNatalKey}`,
        bodyName: canonicalNatalKey,
        shortName: cleanLabel,
        label: cleanLabel.toLowerCase().startsWith("natal") ? cleanLabel : `Natal ${cleanLabel}`,
        entityIndex: null,
        vec,
        eclLonDeg: validLon,
        signName: resolved.sign || signForLonDeg(validLon)?.name || null,
        isNatal: true,
      };
    };
    const makeSkyPt = (body, fallbackName) => {
      if (!body) return null;
      const prefix = activeMode === "birth" ? "Birth " : "Live ";
      return {
        kind: "sky",
        sourceKey: `sky:${body.name}`,
        bodyName: body.name,
        shortName: body.name,
        label: `${prefix}${body.name || fallbackName}`,
        entityIndex: body.entityIndex ?? null,
        vec: body.j2000Vec || null,
        eclLonDeg: toFiniteNumberOrNull(body.eclLonDeg),
        signName: body.zodiac?.name || null,
        isNatal: false,
      };
    };

    let ptA = null;
    let ptB = null;
    // Check natal_aspect / Birth Mode BEFORE global_aspect so Mars △ Midheaven resolves both natal endpoints!
    if (hit.kind === "natal_aspect" || hit.isTransit === false || (activeMode === "birth" && hit.kind !== "global_aspect")) {
      const nameA = hit.transitBodyName || hit.transitPlanet || hit.planetA || hit.bodyA || hit.planet;
      const nameB = hit.natalBodyName || hit.natalLabel || hit.planetB || hit.bodyB;
      ptA = makeNatalPt(nameA, hit.transitLabel || nameA, hit.transitLonDeg ?? hit.lonADeg, hit.transitSign);
      ptB = makeNatalPt(nameB, hit.natalLabel || nameB, hit.natalLonDeg ?? hit.lonBDeg, hit.natalSign);
    } else if (hit.kind === "global_aspect" || (hit.bodyA && hit.bodyB)) {
      const bA = findSkyBody(hit.bodyA || hit.transitBodyName);
      const bB = findSkyBody(hit.bodyB || hit.natalBodyName);
      ptA = makeSkyPt(bA, hit.bodyA);
      ptB = makeSkyPt(bB, hit.bodyB);
    } else {
      const tName = hit.transitBodyName || hit.transitPlanet || hit.planet || hit.bodyA;
      const liveBody = findSkyBody(tName);
      ptA = makeSkyPt(liveBody, tName);
      const nName = hit.natalBodyName || hit.natalPlanet || hit.natalBody || hit.natalLabel || hit.bodyB;
      const { lon: nLon, sign: nSign } = resolveNatalLonAndSign(nName, hit.natalLonDeg ?? hit.lonBDeg, hit.natalSign || null);
      const canonicalNatalKey = normalizeNatalKey(nName);
      const cleanNatalTitle = String(nName || "").replace(/^(?:natal|your)\s+/i, "").trim() || canonicalNatalKey;
      ptB = makeNatalPt(canonicalNatalKey, cleanNatalTitle, nLon, nSign);
    }

    if (!ptA && !ptB) return;
    const skipSkyDemo = Boolean(opts?.skipSkyDemo) || Boolean(activeDemo && activeDemo.kind === "transit_aspect") || appView === "wheel";
    const wasAlreadyActive = Boolean(compassState.active);
    const inOnboardingTour = Boolean(typeof document !== "undefined" && document.body?.classList?.contains("is-onboarding-tour-open"));
    if (!wasAlreadyActive && appView !== "wheel" && !inOnboardingTour) {
      setCompassMeasureActive(true, { silent: true, preserveSkyDemo: true, skipSkyDemo: true });
      compassState.openedByReading = true;
    }
    if (compassState.active) {
      compassState.pointA = ptA;
      compassState.pointB = ptB;
      compassState.armedSlot = ptA && ptB ? "B" : (ptA ? "B" : "A");
      syncCompassUi({ refreshGrid: true });
      if (!skipSkyDemo) {
        projectCompassDemo({ animateOpen: !wasAlreadyActive });
      }
    }
  }

  function resolveMapTapToCompassPoint(clientX, clientY) {
    const hit = engine.pickAtClientPoint(clientX, clientY);
    const recoverTappedJ2000Vec = () => {
      const sheetPt = engine.clientToSheetPoint(clientX, clientY);
      if (!sheetPt || !Number.isFinite(sheetPt.u) || !Number.isFinite(sheetPt.v)) return null;
      const u = sheetPt.u, v = sheetPt.v;
      const r2 = u * u + v * v;
      if (r2 > 1.0 || !currentSkyState?.skyMatrix) return null;
      const ez = (1.0 - r2) / (1.0 + r2);
      const ex = (-2.0 * u) / (1.0 + r2);
      const ey = (2.0 * v) / (1.0 + r2);
      // Multiply by M^T (column-major transpose of skyMatrix) to recover J2000 unit vector
      const M = currentSkyState.skyMatrix;
      const jx = M[0] * ex + M[1] * ey + M[2] * ez;
      const jy = M[3] * ex + M[4] * ey + M[5] * ez;
      const jz = M[6] * ex + M[7] * ey + M[8] * ez;
      const jl = Math.hypot(jx, jy, jz);
      if (!Number.isFinite(jl) || jl < 1e-12) return null;
      return [jx / jl, jy / jl, jz / jl];
    };

    if (hit && hit.entityIndex != null) {
      const idx = hit.entityIndex;
      if (idx >= 100 && idx <= 111) {
        const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === idx);
        if (body) {
          const prefix = activeMode === "birth" ? "Birth " : "Live ";
          return {
            kind: "sky",
            sourceKey: `sky:${body.name}`,
            bodyName: body.name,
            label: `${prefix}${body.name}`,
            entityIndex: idx,
            vec: body.j2000Vec || null,
            eclLonDeg: toFiniteNumberOrNull(body.eclLonDeg),
            signName: body.zodiac?.name || null,
          };
        }
      } else if (idx >= 1 && idx <= 88) {
        const conMeta = catalogs?.constellationByEntity?.get?.(idx) || null;
        const cv = (Array.isArray(conMeta?.centroidJ2000) && conMeta.centroidJ2000.length >= 3)
          ? conMeta.centroidJ2000
          : (engine.layers?.constellations?.getEntityJ2000Centroid?.(idx) || null);
        return {
          kind: "constellation",
          sourceKey: `con:${idx}`,
          label: conMeta?.name || entityDisplayName(idx, catalogs),
          entityIndex: idx,
          constellationEntityIndex: idx,
          iauCode: conMeta?.iauCode ?? null,
          angularRadiusDeg: toFiniteNumberOrNull(conMeta?.angularRadiusDeg),
          vec: cv,
          eclLonDeg: null,
        };
      } else if (idx === ENTITY_SLOTS.POLE_STAR) {
        const polaris = (catalogs?.meta?.namedStars || []).find(
          (s) => String(s?.name || "").toLowerCase() === "polaris"
        );
        const pos = catalogs?.stars?.positions;
        if (polaris && Number.isInteger(polaris.starIndex) && pos && polaris.starIndex * 3 + 2 < pos.length) {
          const i3 = polaris.starIndex * 3;
          return {
            kind: "fixed_star",
            sourceKey: "star:Polaris",
            label: "Polaris",
            entityIndex: null,
            starIndex: polaris.starIndex,
            vec: [pos[i3], pos[i3 + 1], pos[i3 + 2]],
            eclLonDeg: null,
          };
        }
        return {
          kind: "sky_point",
          sourceKey: "sky:ncp",
          label: "North Celestial Pole",
          entityIndex: null,
          vec: [0, 0, 1],
          eclLonDeg: null,
        };
      } else if (idx === ENTITY_SLOTS.ZENITH && currentSkyState?.skyMatrix) {
        const M = currentSkyState.skyMatrix;
        const zx = M[2], zy = M[5], zz = M[8];
        const zl = Math.hypot(zx, zy, zz) || 1.0;
        return {
          kind: "sky_point",
          sourceKey: "sky:zenith",
          label: "Local Zenith",
          entityIndex: null,
          vec: [zx / zl, zy / zl, zz / zl],
          eclLonDeg: null,
        };
      } else if (idx >= 120 && idx <= 127) {
        const vec = recoverTappedJ2000Vec();
        if (vec) {
          const eq = j2000VecToEquatorial(vec);
          const featureName = entityDisplayName(idx, catalogs) || "Sky";
          return {
            kind: "sky_point",
            sourceKey: eq ? `sky:${idx}:${Math.round(eq.raDeg * 10)}:${Math.round(eq.decDeg * 10)}` : `sky:${idx}`,
            label: formatCompactRaDecLabel(vec, featureName),
            entityIndex: null,
            vec,
            eclLonDeg: null,
            signName: null,
          };
        }
      }
    }
    // Inverse stereographic projection for arbitrary sky point inside the celestial disc:
    // Strictly astronomical J2000 RA/Dec coordinate (`eclLonDeg: null`, never promoted to a zodiac sign!).
    const vec = recoverTappedJ2000Vec();
    if (vec) {
      const eq = j2000VecToEquatorial(vec);
      return {
        kind: "sky_point",
        sourceKey: eq ? `pt:${Math.round(eq.raDeg * 10)}:${Math.round(eq.decDeg * 10)}` : `pt:sky`,
        label: formatCompactRaDecLabel(vec, "Sky"),
        entityIndex: null,
        vec,
        eclLonDeg: null,
        signName: null,
      };
    }
    return null;
  }

  const handleCompassToggle = (e) => {
    e?.stopPropagation?.();
    setCompassMeasureActive(!compassState.active);
  };
  btnCompassMeasure?.addEventListener("click", handleCompassToggle);
  btnTopCompass?.addEventListener("click", handleCompassToggle);
  btnMobileCompass?.addEventListener("click", handleCompassToggle);
  btnFsCompass?.addEventListener("click", handleCompassToggle);

  const armCompassSlotA = (e) => {
    e?.stopPropagation?.();
    compassState.armedSlot = "A";
    syncCompassUi();
  };
  const armCompassSlotB = (e) => {
    e?.stopPropagation?.();
    compassState.armedSlot = "B";
    syncCompassUi();
  };
  compassSlotABtn?.addEventListener("click", armCompassSlotA);
  compassSlotBBtn?.addEventListener("click", armCompassSlotB);
  compassTraySlotABtn?.addEventListener("click", armCompassSlotA);
  compassTraySlotBBtn?.addEventListener("click", armCompassSlotB);

  const handleCompassSwap = (e) => {
    e?.stopPropagation?.();
    if (!compassState.pointA || !compassState.pointB) return;
    const tmp = compassState.pointA;
    compassState.pointA = compassState.pointB;
    compassState.pointB = tmp;
    projectCompassDemo({ animateOpen: false });
    syncCompassUi();
    soundEngine.play("tapSoft");
  };
  btnCompassSwap?.addEventListener("click", handleCompassSwap);
  btnSkyCompassSwap?.addEventListener("click", handleCompassSwap);
  btnCompassTraySwap?.addEventListener("click", handleCompassSwap);

  const handleCompassClear = (e) => {
    e?.stopPropagation?.();
    compassState.pointA = null;
    compassState.pointB = null;
    compassState.armedSlot = "A";
    engine.clearSkyDemo?.();
    engine.setHorizonPull?.(null);
    syncCompassConstellationSpotlight();
    syncCompassUi();
    soundEngine.play("panelClose");
  };
  btnCompassClear?.addEventListener("click", handleCompassClear);
  btnCompassTrayClear?.addEventListener("click", handleCompassClear);

  const handleCompassDone = (e) => {
    e?.stopPropagation?.();
    setCompassMeasureActive(false);
  };
  btnCompassDone?.addEventListener("click", handleCompassDone);
  btnSkyCompassClear?.addEventListener("click", handleCompassDone);
  btnCompassTrayClose?.addEventListener("click", handleCompassDone);

  const birthMarkerToggleBtns = Array.from(document.querySelectorAll('[data-birth-markers-toggle="true"]'));
  const skyMapLegendEl = document.getElementById("sky-map-legend");
  const btnLegendGold = document.getElementById("btn-legend-gold");
  const btnLegendCyan = document.getElementById("btn-legend-cyan");
  const btnLegendBeams = document.getElementById("btn-legend-beams");
  const skyFocusPinEl = document.getElementById("sky-focus-pin");
  const skyFocusPinGlyphEl = document.getElementById("sky-focus-pin-glyph");
  const skyFocusPinLabelEl = document.getElementById("sky-focus-pin-label");
  const skyLiveClockEl = document.getElementById("sky-live-clock");
  const skyLiveClockModeEl = document.getElementById("sky-live-clock-mode");
  const skyLiveClockTimeEl = document.getElementById("sky-live-clock-time");
  const skyLiveClockLocEl = document.getElementById("sky-live-clock-loc");
  const btnSkyClockNow = document.getElementById("btn-sky-clock-now");
  const btnTimelineNow = document.getElementById("btn-timeline-now");

  let showGoldMarkers = true;
  let showCyanMarkers = true;
  // Keep ambient transit arcs off by default across desktop & mobile (specific clicked aspects still draw their own arc!)
  let showAspectBeams = false;
  let skySpinAnim = null;

  function resolvePlanetWithHostStack(planetEntityIndex) {
    // Focus strictly the selected planet (Option A — prevents a precessed IAU constellation
    // with a different name from unexpectedly lighting up underneath a tropical zodiac planet;
    // the true IAU star backdrop is shown explicitly and clickable inside the Reading card!).
    return [planetEntityIndex];
  }

  function getLiveLocalMinuteOfDay() {
    const tzMin = localBaseTime?.tzOffsetMin ?? -600;
    const nowUtcMs = Date.now();
    const localMs = nowUtcMs + tzMin * 60000;
    const d = new Date(localMs);
    return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  }

  function jumpToLiveNow({ silent = false } = {}) {
    skySpinAnim = null;
    if (activeMode !== "local") setMode("local");
    if (timelineSpan !== "24h") setTimelineSpan("24h");
    let nowMin = 0;
    if (!isBenchmarkMode) {
      // Refresh today's real local date, clock, and DST offset (critical after Saved Moments, Dune Showings, or midnight rollover!)
      const liveClock = computeLiveLocalClock(localProfile.ianaTz, localProfile.lonDeg);
      localProfile = {
        ...localProfile,
        dateStr: liveClock.dateStr,
        timeStr: "00:00:00",
        tzOffsetStr: liveClock.tzOffsetStr,
        tzLabel: liveClock.tzLabel,
      };
      localBaseTime = computeTimeState(
        localProfile.dateStr,
        localProfile.timeStr,
        localProfile.tzOffsetStr,
        localProfile.lonDeg
      );
      nowMin = liveClock.minuteOfDay;
      lastLocalMinuteOfDay = nowMin;
    }
    targetOffset = nowMin;
    applySkyAtContinuousOffset(nowMin, false, true);
    calendarJournalController?.syncObserverChange?.();
    if (!silent) soundEngine.play("tapSoft");
  }

  function jumpSkyToCalendarDate(dateStr, { openReading = false, surface = "desktop" } = {}) {
    if (!parseDateStrParts(dateStr)) return;
    if (isPlaying) setPlaying(false);
    skySpinAnim = null;
    if (appView !== "sky") setAppView("sky");
    if (activeMode !== "local") setMode("local", { bypassGate: true });
    if (timelineSpan !== "24h") setTimelineSpan("24h");
    const keepMinute = Number.isFinite(lastLocalMinuteOfDay) && lastLocalMinuteOfDay >= 0 && lastLocalMinuteOfDay < 1440
      ? lastLocalMinuteOfDay
      : 720;
    const targetHh = String(Math.floor(keepMinute / 60)).padStart(2, "0");
    const targetMm = String(Math.floor(keepMinute % 60)).padStart(2, "0");
    const ianaTz = localProfile?.ianaTz || null;
    const midnightTzInfo = ianaTz
      ? resolveTimezoneForDate(ianaTz, dateStr, localProfile.lonDeg, "00:00:00")
      : { tzOffsetStr: localProfile.tzOffsetStr || "+00:00", tzLabel: localProfile.tzLabel || "UTC" };
    const targetTzInfo = ianaTz
      ? resolveTimezoneForDate(ianaTz, dateStr, localProfile.lonDeg, `${targetHh}:${targetMm}:00`)
      : midnightTzInfo;
    localProfile = {
      ...localProfile,
      dateStr,
      timeStr: "00:00:00",
      tzOffsetStr: midnightTzInfo.tzOffsetStr,
      tzLabel: targetTzInfo.tzLabel,
    };
    localBaseTime = computeTimeState(
      localProfile.dateStr,
      localProfile.timeStr,
      localProfile.tzOffsetStr,
      localProfile.lonDeg
    );
    const targetTimeState = computeTimeState(
      dateStr,
      `${targetHh}:${targetMm}:00`,
      targetTzInfo.tzOffsetStr,
      localProfile.lonDeg
    );
    const exactMinuteFromBase = Number.isFinite(targetTimeState?.jdUtc) && Number.isFinite(localBaseTime?.jdUtc)
      ? Math.max(0, Math.min(1439, (targetTimeState.jdUtc - localBaseTime.jdUtc) * 1440))
      : keepMinute;
    lastLocalMinuteOfDay = exactMinuteFromBase;
    targetOffset = exactMinuteFromBase;
    renderedOffset = exactMinuteFromBase;
    syncScrubberBounds();
    applySkyAtContinuousOffset(exactMinuteFromBase, false, true);
    stateBus.dispatch(ACTION_TYPES.SET_OBSERVER, {
      latDeg: localProfile.latDeg,
      lonDeg: localProfile.lonDeg,
      label: localProfile.label,
      ianaTz: localProfile.ianaTz,
      tzOffsetStr: targetTzInfo.tzOffsetStr,
      dateStr,
    });
    calendarJournalController?.syncObserverChange?.();
    soundEngine.play("viewSwitch");
    if (openReading) {
      if (surface === "mobile" || isMobileViewport()) {
        openMobileSheet("reading", { toggle: false, detent: "full" });
      } else {
        openFsFloatingPanel("reading", { toggle: false });
      }
    }
  }

  function spinSkyToRevealTarget({ lonDeg = null, vec = null, label = "" } = {}) {
    if (activeMode !== "local" || isGuidedTourOpen || !localBaseTime) return false;
    if (timelineSpan !== "24h") setTimelineSpan("24h");
    const baseJd = localBaseTime.jdUtc;
    const latRad = (localProfile.latDeg * Math.PI) / 180.0;
    const sinLat = Math.sin(latRad);
    const cosLat = Math.cos(latRad);
    const curMin = Number.isFinite(renderedOffset) ? renderedOffset : 0;

    // Sample target J2000 unit vector at current JD, then precess J2000 -> of-date before computing enuZ
    let uVec = Array.isArray(vec) && vec.length >= 3 ? vec : null;
    if (!uVec && Number.isFinite(lonDeg)) {
      const targetJdUtc = baseJd + curMin / 1440.0;
      const targetJdTt = targetJdUtc + computeDeltaTSec(targetJdUtc) / 86400.0;
      uVec = eclipticLonLatToJ2000Vec(lonDeg, 0, targetJdUtc, trueObliquityDeg(targetJdTt));
    }
    if (!uVec) return false;

    const P = buildPrecessionNutationMatrix(baseJd + curMin / 1440.0);
    const px = P[0] * uVec[0] + P[3] * uVec[1] + P[6] * uVec[2];
    const py = P[1] * uVec[0] + P[4] * uVec[1] + P[7] * uVec[2];
    const pz = P[2] * uVec[0] + P[5] * uVec[1] + P[8] * uVec[2];

    const evalEnuZ = (minOff) => {
      const ts = computeTimeState({ jdUtc: baseJd + minOff / 1440.0, lonDeg: localProfile.lonDeg });
      const lstRad = (ts.lstDeg * Math.PI) / 180.0;
      const cL = Math.cos(lstRad);
      const sL = Math.sin(lstRad);
      return (cosLat * cL) * px + (cosLat * sL) * py + sinLat * pz;
    };

    if (evalEnuZ(curMin) >= 0.14) return false; // Already nicely visible above horizon

    // Scan 24h around current time to find highest culmination cleanly within [0, 1440]
    let bestMin = curMin;
    let bestZ = -2;
    for (let m = 0; m <= 1440; m += 15) {
      const z = evalEnuZ(m);
      if (z > bestZ) {
        bestZ = z;
        bestMin = m;
      }
    }
    if (bestZ < 0.05) return false; // Never rises at this latitude
    // Refine to nearest 2 minutes around bestMin
    let refMin = bestMin;
    for (let dm = -14; dm <= 14; dm += 2) {
      const cand = Math.max(0, Math.min(1440, bestMin + dm));
      const z = evalEnuZ(cand);
      if (z > bestZ) {
        bestZ = z;
        refMin = cand;
      }
    }
    if (isPlaying) setPlaying(false);
    skySpinAnim = {
      startOffset: curMin,
      endOffset: refMin,
      elapsedSec: 0,
      durationSec: 1.35,
      label,
    };
    return true;
  }

  function syncSkyLiveClock(readoutText) {
    if (!skyLiveClockEl || !skyLiveClockTimeEl || !skyLiveClockModeEl) return;
    const isBirth = activeMode === "birth";
    const nowMin = getLiveLocalMinuteOfDay();
    const isShifted = !isBirth && !isBenchmarkMode && (isMultiDayMode() || Math.abs((renderedOffset || 0) - nowMin) > 8);
    skyLiveClockEl.classList.toggle("is-birth", isBirth);
    skyLiveClockEl.classList.toggle("is-shifted", isShifted);
    skyLiveClockModeEl.textContent = isBirth ? "BIRTH SKY" : (isShifted ? "SHIFTED" : "LIVE");
    skyLiveClockTimeEl.textContent = readoutText || "Live Sky";
    if (skyLiveClockLocEl) {
      const rawLoc = isBirth ? (birthProfile.label || birthProfile.locationName) : (localProfile.label || localProfile.locationName);
      skyLiveClockLocEl.textContent = String(rawLoc || "Maui").split(",")[0].trim();
    }
    if (btnSkyClockNow) {
      btnSkyClockNow.hidden = !isShifted;
    }
  }

  btnSkyClockNow?.addEventListener("click", (e) => {
    e.stopPropagation();
    jumpToLiveNow();
  });
  btnTimelineNow?.addEventListener("click", (e) => {
    e.stopPropagation();
    jumpToLiveNow();
  });

  function syncMyAspectsButtons() {
    const anyOn = showMyAspectsOnSky && (showGoldMarkers || showCyanMarkers);
    if (btnMobileAspectsToggle) {
      btnMobileAspectsToggle.classList.toggle("is-active", anyOn);
      btnMobileAspectsToggle.setAttribute("aria-pressed", String(anyOn));
      btnMobileAspectsToggle.hidden = activeMode === "birth";
    }
    if (mobileAspectsSep) {
      mobileAspectsSep.hidden = activeMode === "birth";
    }
    for (const btn of birthMarkerToggleBtns) {
      btn.classList.toggle("is-active", anyOn);
      btn.setAttribute("aria-pressed", String(anyOn));
      const lbl = btn.querySelector(".sky-legend-toggle-label");
      if (lbl) {
        if (!anyOn) lbl.textContent = "Markers Off";
        else if (showGoldMarkers && showCyanMarkers) lbl.textContent = "Both On";
        else if (showGoldMarkers) lbl.textContent = "Gold Focus";
        else lbl.textContent = "Cyan Focus";
      }
    }
    if (btnLegendGold) {
      const on = showMyAspectsOnSky && showGoldMarkers;
      btnLegendGold.classList.toggle("is-active", on);
      btnLegendGold.classList.toggle("is-solo", on && !showCyanMarkers);
      btnLegendGold.setAttribute("aria-pressed", String(on));
    }
    if (btnLegendCyan) {
      const on = showMyAspectsOnSky && showCyanMarkers;
      btnLegendCyan.classList.toggle("is-active", on);
      btnLegendCyan.classList.toggle("is-solo", on && !showGoldMarkers);
      btnLegendCyan.setAttribute("aria-pressed", String(on));
    }
    if (btnLegendBeams) {
      const on = showMyAspectsOnSky && showAspectBeams && showGoldMarkers && showCyanMarkers;
      btnLegendBeams.classList.toggle("is-active", on);
      btnLegendBeams.setAttribute("aria-pressed", String(on));
    }
    if (skyMapLegendEl) {
      skyMapLegendEl.classList.toggle("is-markers-off", !anyOn);
      skyMapLegendEl.hidden = true; // Consolidated cleanly into the unified top instrument bar
    }
    if (btnFsLayerGold) {
      const gOn = showMyAspectsOnSky && showGoldMarkers;
      btnFsLayerGold.hidden = activeMode === "birth";
      btnFsLayerGold.classList.toggle("is-active", gOn);
      btnFsLayerGold.setAttribute("aria-pressed", String(gOn));
    }
    stearnsMargins.renderReadingInsert?.();
  }

  function isLivePlanetsLayerOn() {
    return activeMode === "birth" ? Boolean(showCyanMarkers) : Boolean(showMyAspectsOnSky && showCyanMarkers);
  }

  function refreshMarkerLayerOverlay() {
    const livePlanetsOn = isLivePlanetsLayerOn();
    if (!isGuidedTourOpen) {
      engine.setPlanetsSuppressed?.(!livePlanetsOn);
    }
    const anyOn = showMyAspectsOnSky && (showGoldMarkers || showCyanMarkers);
    if (anyOn && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen) {
      applyAmbientPersonalAspects({ keepElapsed: true });
    } else if (!anyOn && !activeDemo && !isGuidedTourOpen) {
      engine.clearSkyDemo?.();
    }
    syncMyAspectsButtons();
    syncFullScreenHud?.();
    const effectiveOverlay = isWheelOverlayEffectivelyVisible();
    const snap = {
      showLivePlanets: livePlanetsOn,
      showNatalGold: Boolean(showMyAspectsOnSky && showGoldMarkers),
      showAspects: Boolean(showMyAspectsOnSky && showAspectBeams),
      showWheelOverlay: effectiveOverlay,
      appView,
    };
    desktopInstruments?.syncViewState?.(snap);
    desktopInstruments?.syncSkyContext?.(snap);
    mobileInstruments?.syncViewState?.(snap);
    stearnsMargins?.renderEphemerisGrid?.();
    stearnsMargins?.renderNatalFolio?.();
    stateBus.dispatch(ACTION_TYPES.SET_LAYERS, {
      showGoldMarkers: Boolean(showGoldMarkers),
      showCyanMarkers: Boolean(showCyanMarkers),
      showAspectBeams: Boolean(showAspectBeams),
      showMyAspectsOnSky: Boolean(showMyAspectsOnSky),
    });
    stateBus.dispatch(ACTION_TYPES.SET_NATAL_WHEEL, {
      visible: Boolean((appView === "wheel" && !isTarotIntro) || effectiveOverlay),
      overlayMode: effectiveOverlay,
      ringMode: wheelRingMode,
    });
    engine.renderOnce?.(0);
  }

  function toggleSkyOverlayLayer(layerKey) {
    if (layerKey === "wheel") {
      // Dedicated standalone Wheel View (cancels out the underlying sky map cleanly; tap again to return to Sky)
      showWheelOverlay = false;
      setAppView(appView === "wheel" ? "sky" : "wheel");
      refreshMarkerLayerOverlay();
      syncNatalWheel?.({ force: true });
      recordMobileUndoSnapshot();
      return;
    }
    if (layerKey === "birth") {
      // Clicking Natal from standalone Wheel View exits smoothly back to Sky with Natal visible (never silently hiding behind wheel!)
      const wasInWheel = appView === "wheel";
      const nextGold = wasInWheel ? true : !(showMyAspectsOnSky && showGoldMarkers);
      showGoldMarkers = nextGold;
      showMyAspectsOnSky = showGoldMarkers || showCyanMarkers;
      if (!nextGold && activeDemo?.kind === "natal_placement") {
        clearSkyDemo({ preservePersonalOverlay: false });
        stearnsMargins.clearReadingContext?.();
      } else if (nextGold && activeDemo) {
        clearSkyDemo({ preservePersonalOverlay: false });
      }
      if (wasInWheel) {
        setAppView("sky");
        return;
      }
      refreshMarkerLayerOverlay();
      return;
    }
    if (layerKey === "tonight") {
      // Clicking Planets from standalone Wheel View exits smoothly back to Sky with Planets visible
      const wasInWheel = appView === "wheel";
      const nextCyan = wasInWheel ? true : !isLivePlanetsLayerOn();
      showCyanMarkers = nextCyan;
      if (activeMode !== "birth") {
        showMyAspectsOnSky = showGoldMarkers || showCyanMarkers;
      }
      if (!nextCyan && inspectedEntityIndex != null) {
        const isLivePl = (currentSkyState?.planets || []).some((p) => p.entityIndex === inspectedEntityIndex);
        if (isLivePl) clearAllIsolation();
      } else if (nextCyan && activeDemo) {
        clearSkyDemo({ preservePersonalOverlay: false });
      }
      if (wasInWheel) {
        setAppView("sky");
        return;
      }
      refreshMarkerLayerOverlay();
      return;
    }
    if (layerKey === "arcs") {
      showAspectBeams = !showAspectBeams;
      if (showAspectBeams) {
        showMyAspectsOnSky = true;
        showGoldMarkers = true;
        showCyanMarkers = true;
      }
      refreshMarkerLayerOverlay();
    }
  }

  function setMyAspectsOnSky(next) {
    showMyAspectsOnSky = Boolean(next);
    if (showMyAspectsOnSky && !showGoldMarkers && !showCyanMarkers) {
      showGoldMarkers = true;
      showCyanMarkers = true;
    }
    refreshMarkerLayerOverlay();
  }

  btnLegendGold?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSkyOverlayLayer("birth");
    soundEngine.play("tapSoft");
  });

  btnLegendCyan?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSkyOverlayLayer("tonight");
    soundEngine.play("tapSoft");
  });

  btnLegendBeams?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleSkyOverlayLayer("arcs");
    soundEngine.play("tapSoft");
  });

  btnMobileAspectsToggle?.addEventListener("click", () => setMyAspectsOnSky(!showMyAspectsOnSky));
  for (const btn of birthMarkerToggleBtns) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!showMyAspectsOnSky) {
        showMyAspectsOnSky = true;
        showGoldMarkers = true;
        showCyanMarkers = true;
      } else if (showGoldMarkers && showCyanMarkers) {
        showMyAspectsOnSky = false;
      } else {
        showGoldMarkers = true;
        showCyanMarkers = true;
      }
      refreshMarkerLayerOverlay();
      soundEngine.play("tapSoft");
    });
  }

  // ---------------------------------------------------------------------------
  // 5C. Full-Screen Voiced Guided Sky Experience (Locked Leda Studio Voice +
  //     Subtle Yoga Ambient Bed + Optimal Sky Rotation + Scrubber + Field Notebook)
  // ---------------------------------------------------------------------------
  const PRECESSION_START_JD = 1666700.5; // Mar 20, 150 BCE (Hipparchus epoch, IAU 1976 error < 0.08°)
  const PRECESSION_START_YR = -150;
  const PRECESSION_END_YR = Math.max(2026, new Date().getUTCFullYear());
  const SIDEREAL_DEG_PER_SOLAR_MIN = 360.98564736629 / 1440.0;

  let guidedState = {
    lessonIdx: 0,
    stepIdx: 0,
    completed: false,
    beatIdx: -1,
    stepElapsedSec: 0,
    stepDurationSec: 15.0,
    voiceEnabled: true,
    musicEnabled: true,
    playing: true,
    paceRate: 1.0,
    isScrubbing: false,
    wasPlayingBeforeScrub: false,
    detailedSkyView: false,
    userManualTapOverride: false,
    savedFocusStack: [],
    timerId: null,
    safetyTimerId: null,
    speechToken: 0,
    prevFullScreen: false,
    prevLayoutMode: "plate",
    prevAtlasStack: [],
    prevPlaying: false,
    prevOffset: 0,
    prevMode: "local",
    prevTimelineSpan: "24h",
    skyTargetOffset: null,
    precessionActive: false,
    precessionYear: PRECESSION_END_YR,
    precessionFocusPhase: null,
    lastPrecessionFrac: null,
    moonTimelapseActive: false,
    moonBaseJd: null,
    moonBaseLst: null,
    lastMoonFrac: null,
    orreryOpen: false,
    portalKind: "off",
    manualPortalOverride: null,
    lastOrreryKey: "",
    collarOpen: false,
    lastCollarKey: "",
    lastCollarMode: "",
    lastCollarUpdateMs: 0,
    manualCollarSweepStartMs: 0,
    activeHouseHighlight: null,
    elementSweepOffsets: null,
    prevPresetId: null,
    prevSkyVeilMode: null,
    prevBirthProfile: null,
    prevIsSampleBirthProfile: null,
    prevSelectedSkyKeyEntities: [],
    profileMutatedByTour: false,
    activeTransitHit: null,
    lastDiagramKey: "",
    loadingAudio: false,
    activePersonalTour: null,
    checkpointCount: 0,
    lastCheckpointReason: null,
    lastCheckpointKey: "",
    activeBeatId: null,
    activeRimBeacon: null,
    autoOffHorizonBeacons: [],
    readingFor: "other",
    readingForUserTouched: false,
    isGuidedFullscreen: false,
    lastMagicSquareKey: "",
    lastClockKey: "",
    lastGeomKey: "",
    lastAspectAngleDeg: null,
    pickedDateStr: null,
    datePickerRecompileOnChange: false,
    lastInteractiveBeatKey: "",
    interactiveBirthMode: false,
    interactiveStarsSignsMode: "zodiac_belt",
    interactiveHousesVisible: false,
    interactiveWhyOpen: false,
    interactiveActiveHorizon: null,
    interactiveJumpIso: null,
  };
  const IS_FIRST_SKY_ENTRY = typeof window !== "undefined" && window.__HEAVENS_ENTRY_MODE__ === "first_sky";
  const GUIDED_SIGNATURE_THEMES = Object.freeze([
    Object.freeze({ id: "ARCHIVAL_SUN", label: "Archival Sun (Light Paper)" }),
    Object.freeze({ id: "GILDED_OBSIDIAN", label: "Gilded Obsidian (Midnight Gold)" }),
    Object.freeze({ id: "ROSE_AMETHYST", label: "Archival Rose" }),
  ]);
  const personalGuideClient = createPersonalGuideClient();
  const guidedResolvedAudioUrls = new Map();
  function getStepAudioMemoryKey(step) {
    const base = String(step?.audioSource?.cacheKey || step?.clipId || "");
    const scr = String(step?.narrationScript || "");
    let h = 2166136261;
    for (let i = 0; i < scr.length; i++) {
      h ^= scr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${base}:${(h >>> 0).toString(16).padStart(8, "0")}`;
  }
  const GUIDED_PACE_STEPS = [0.85, 1.0, 1.25];
  const guidedCamera = createGuidedCameraController();
  const btnMobileGuide = document.getElementById("btn-mobile-guide");
  const btnGuidedPersonalize = document.getElementById("btn-guided-personalize");
  const guidedPersonalizeBtnLabel = document.getElementById("guided-personalize-btn-label");
  const guidedPersonalizeBarEl = document.getElementById("guided-personalize-bar");
  const guidedPersonalizeFormEl = document.getElementById("guided-personalize-form");
  const guidedPersonalizeNameEl = document.getElementById("guided-personalize-name");
  const guidedPersonalizeDateEl = document.getElementById("guided-personalize-date");
  const guidedPersonalizeSummaryEl = document.getElementById("guided-personalize-chart-summary");
  const btnGuidedEditBirth = document.getElementById("btn-guided-edit-birth");
  const btnGuidedFirstSky = document.getElementById("btn-guided-first-sky");
  const btnGuidedOriginalCourse = document.getElementById("btn-guided-original-course");
  const guidedPersonalizeStatusEl = document.getElementById("guided-personalize-status");
  const guidedInteractiveBarEl = document.getElementById("guided-interactive-bar");
  const guidedInteractivePromptEl = document.getElementById("guided-interactive-prompt");
  const guidedInteractiveActionsEl = document.getElementById("guided-interactive-actions");
  const guidedInteractiveFeedbackEl = document.getElementById("guided-interactive-feedback");
  const guidedWhyDrawerEl = document.getElementById("guided-why-drawer");

  function isValidGuidedIsoDate(dateStr) {
    const clean = String(dateStr || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
    const yr = toFiniteNumberOrNull(clean.slice(0, 4));
    if (yr === null || yr < 1800 || yr > 2050) return false;
    const ms = Date.parse(`${clean}T12:00:00Z`);
    if (!Number.isFinite(ms)) return false;
    return new Date(ms).toISOString().slice(0, 10) === clean;
  }

  function formatLocalDateIso(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function resolveGuidedPickedDateStr() {
    if (isValidGuidedIsoDate(guidedState.pickedDateStr)) {
      return guidedState.pickedDateStr;
    }
    if (guidedPersonalizeDateEl && isValidGuidedIsoDate(guidedPersonalizeDateEl.value)) {
      return guidedPersonalizeDateEl.value;
    }
    if (IS_FIRST_SKY_ENTRY) {
      const urlDate = params.get("date");
      if (isValidGuidedIsoDate(urlDate)) return urlDate;
    }
    if (isValidGuidedIsoDate(localProfile?.dateStr)) {
      return localProfile.dateStr;
    }
    return formatLocalDateIso(new Date());
  }

  function syncGuidedDateInput(overrideDateStr = null) {
    const resolved = isValidGuidedIsoDate(overrideDateStr)
      ? overrideDateStr
      : resolveGuidedPickedDateStr();
    guidedState.pickedDateStr = resolved;
    if (guidedPersonalizeDateEl && guidedPersonalizeDateEl.value !== resolved) {
      guidedPersonalizeDateEl.value = resolved;
    }
    return resolved;
  }

  function clearGuidedInteractiveUi() {
    guidedState.lastInteractiveBeatKey = "";
    guidedState.interactiveWhyOpen = false;
    guidedState.interactiveBirthMode = false;
    guidedState.interactiveHousesVisible = false;
    guidedState.interactiveActiveHorizon = null;
    guidedState.interactiveJumpIso = null;
    if (guidedInteractiveBarEl) guidedInteractiveBarEl.hidden = true;
    if (guidedInteractivePromptEl) guidedInteractivePromptEl.textContent = "";
    if (guidedInteractiveActionsEl) guidedInteractiveActionsEl.textContent = "";
    if (guidedInteractiveFeedbackEl) {
      guidedInteractiveFeedbackEl.hidden = true;
      guidedInteractiveFeedbackEl.textContent = "";
    }
    if (guidedWhyDrawerEl) {
      guidedWhyDrawerEl.hidden = true;
      guidedWhyDrawerEl.textContent = "";
    }
  }

  function setGuidedInteractiveFeedback({ headline = "", body = "" } = {}) {
    if (!guidedInteractiveFeedbackEl) return;
    guidedInteractiveFeedbackEl.textContent = "";
    const head = String(headline || "").trim();
    const detail = String(body || "").trim();
    if (!head && !detail) {
      guidedInteractiveFeedbackEl.hidden = true;
      return;
    }
    if (head) {
      const headEl = document.createElement("span");
      headEl.className = "guided-interactive-feedback-head";
      headEl.textContent = head;
      guidedInteractiveFeedbackEl.appendChild(headEl);
    }
    if (detail) {
      const bodyEl = document.createElement("span");
      bodyEl.className = "guided-interactive-feedback-body";
      bodyEl.textContent = detail;
      guidedInteractiveFeedbackEl.appendChild(bodyEl);
    }
    guidedInteractiveFeedbackEl.hidden = false;
  }

  function renderGuidedWhyDrawerContent(whyData) {
    if (!guidedWhyDrawerEl) return;
    guidedWhyDrawerEl.textContent = "";
    if (!whyData || typeof whyData !== "object") {
      const fallback = document.createElement("div");
      fallback.className = "guided-why-val";
      fallback.textContent = "Computed directly from Pathfindr\u2019s analytical ephemeris and classical Western tropical rules.";
      guidedWhyDrawerEl.appendChild(fallback);
      return;
    }
    const appendRow = (labelText, valueText) => {
      const clean = String(valueText || "").trim();
      if (!clean) return;
      const row = document.createElement("div");
      row.className = "guided-why-row";
      const lbl = document.createElement("span");
      lbl.className = "guided-why-label";
      lbl.textContent = labelText;
      const val = document.createElement("span");
      val.className = "guided-why-val";
      val.textContent = clean;
      row.appendChild(lbl);
      row.appendChild(val);
      guidedWhyDrawerEl.appendChild(row);
    };
    appendRow("GEOMETRY & EPHEMERIS", whyData.geometrySummary);
    appendRow("CLASSICAL TRADITION", whyData.traditionSummary);

    const passages = Array.isArray(whyData.primaryPassages) ? whyData.primaryPassages : [];
    if (passages.length > 0) {
      const row = document.createElement("div");
      row.className = "guided-why-row";
      const lbl = document.createElement("span");
      lbl.className = "guided-why-label";
      lbl.textContent = "PRIMARY PASSAGES";
      const ul = document.createElement("ul");
      ul.className = "guided-why-passages";
      for (const p of passages) {
        const li = document.createElement("li");
        li.className = "guided-why-passage";
        if (typeof p === "string") {
          li.textContent = p;
        } else if (p && typeof p === "object") {
          const src = String(p.source || p.author || "").trim();
          const loc = String(p.passage || p.ref || "").trim();
          const rule = String(p.ruleSummary || p.rule || p.summary || p.text || "").trim();
          const prefix = src ? (loc ? `${src} (${loc}): ` : `${src}: `) : (loc ? `${loc}: ` : "");
          li.textContent = `${prefix}${rule}`.trim();
        }
        if (li.textContent) ul.appendChild(li);
      }
      if (ul.childElementCount > 0) {
        row.appendChild(lbl);
        row.appendChild(ul);
        guidedWhyDrawerEl.appendChild(row);
      }
    }

    const citations = Array.isArray(whyData.citations) ? whyData.citations : [];
    if (citations.length > 0) {
      const srcEl = document.createElement("div");
      srcEl.className = "guided-why-sources";
      const prefixSpan = document.createElement("span");
      prefixSpan.textContent = "Sources: ";
      srcEl.appendChild(prefixSpan);
      let added = 0;
      for (const c of citations) {
        let label = "";
        let openUrl = null;
        if (typeof c === "string") {
          label = c.trim();
        } else if (c && typeof c === "object") {
          const auth = String(c.author || "").trim();
          const title = String(c.title || c.work || "").trim();
          label = [auth, title].filter(Boolean).join(" \u2014 ");
          if (typeof c.openAccessUrl === "string" && /^https?:\/\//i.test(c.openAccessUrl.trim())) {
            openUrl = c.openAccessUrl.trim();
          }
        }
        if (!label) continue;
        if (added > 0) {
          srcEl.appendChild(document.createTextNode(" \u00b7 "));
        }
        if (openUrl) {
          const a = document.createElement("a");
          a.href = openUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.className = "guided-why-link";
          a.textContent = label;
          srcEl.appendChild(a);
        } else {
          srcEl.appendChild(document.createTextNode(label));
        }
        added += 1;
      }
      if (added > 0) {
        guidedWhyDrawerEl.appendChild(srcEl);
      }
    }
  }

  function handleGuidedInteractiveAction(spec, action, btn, { lesson, step, beat } = {}) {
    if (!spec || !spec.action || btn?.disabled) return;
    const kind = String(spec.action);

    if (kind === "toggle_birth_live") {
      if (guidedState.playing) pauseGuidedTour();
      guidedState.interactiveBirthMode = !guidedState.interactiveBirthMode;
      btn.classList.toggle("is-active", guidedState.interactiveBirthMode);
      btn.setAttribute("aria-pressed", String(guidedState.interactiveBirthMode));

      if (guidedState.interactiveBirthMode && birthProfile?.dateStr) {
        const bTime = birthProfile.timeUnknown ? "12:00:00" : (birthProfile.timeStr || "12:00:00");
        const bLon = toFiniteNumberOrNull(birthProfile.lonDeg) ?? toFiniteNumberOrNull(localProfile?.lonDeg);
        const bLat = toFiniteNumberOrNull(birthProfile.latDeg) ?? toFiniteNumberOrNull(localProfile?.latDeg);
        if (bLat === null || bLon === null) return;
        const bTz = birthProfile.tzOffsetStr || "+00:00";
        const bTs = computeTimeState(birthProfile.dateStr, bTime, bTz, bLon);
        const skyState = computeSkyState(
          {
            latDeg: bLat,
            lonDeg: bLon,
            jdUtc: bTs.jdUtc,
            tzOffsetStr: bTz,
            skipStarCounts: true,
            cachedStarCounts: currentSkyState?.starCounts || null,
          },
          catalogs
        );
        skyState.locationName = birthProfile.locationName || birthProfile.label || localProfile.locationName;
        skyState.titleLocation = birthProfile.titleLocation || localProfile.titleLocation;
        skyState.dateStr = birthProfile.dateStr;
        skyState.timeStr = birthProfile.timeUnknown ? "NOON CHART" : bTime.slice(0, 5);
        skyState.tzLabel = birthProfile.tzLabel || "";
        skyState.showSun = true;
        engine.setSkyState(skyState, { isScrubbing: false });
        currentSkyState = skyState;
        guidedState.realDateActive = true;
        const bUtcMs = (bTs.jdUtc - 2440587.5) * 86400000.0;
        guidedState.realDateIso = Number.isFinite(bUtcMs) ? `${new Date(bUtcMs).toISOString().slice(0, 19)}Z` : null;
        engine.renderOnce?.(0);
        setGuidedInteractiveFeedback({
          headline: `Birth Sky \u00b7 ${birthProfile.dateStr}${birthProfile.timeUnknown ? " (Noon Chart)" : ` ${bTime.slice(0, 5)}`}`,
          body: `${birthProfile.label || "Birth Location"} \u2014 fixed gold birth snapshot on the live astrolabe.`,
        });
      } else {
        const picked = resolveGuidedPickedDateStr();
        const pLon = toFiniteNumberOrNull(localProfile?.lonDeg) ?? toFiniteNumberOrNull(birthProfile?.lonDeg);
        const pLat = toFiniteNumberOrNull(localProfile?.latDeg) ?? toFiniteNumberOrNull(birthProfile?.latDeg);
        if (pLat === null || pLon === null) return;
        const pLocalTime = "21:00:00";
        const pIanaTz = localProfile?.ianaTz || birthProfile?.ianaTz || null;
        const pTz = pIanaTz
          ? resolveTimezoneForDate(pIanaTz, picked, pLon, pLocalTime)
          : (localProfile?.tzOffsetStr
              ? { tzOffsetStr: localProfile.tzOffsetStr, tzLabel: localProfile.tzLabel || "LOC" }
              : resolveTimezoneForDate(null, picked, pLon, pLocalTime));
        const pTzOffsetStr = pTz.tzOffsetStr || "+00:00";
        const pTzLabel = pTz.tzLabel || "UTC";
        const pTs = computeTimeState(picked, pLocalTime, pTzOffsetStr, pLon);
        const skyState = computeSkyState(
          {
            latDeg: pLat,
            lonDeg: pLon,
            jdUtc: pTs.jdUtc,
            tzOffsetStr: pTzOffsetStr,
            skipStarCounts: true,
            cachedStarCounts: currentSkyState?.starCounts || null,
          },
          catalogs
        );
        skyState.locationName = localProfile?.locationName || birthProfile?.label || "Observer Sky";
        skyState.titleLocation = localProfile?.titleLocation || birthProfile?.titleLocation || "OBSERVER";
        skyState.dateStr = picked;
        skyState.timeStr = `21:00 ${pTzLabel}`;
        skyState.tzLabel = pTzLabel;
        skyState.showSun = true;
        engine.setSkyState(skyState, { isScrubbing: false });
        currentSkyState = skyState;
        guidedState.realDateActive = true;
        const pUtcMs = (pTs.jdUtc - 2440587.5) * 86400000.0;
        guidedState.realDateIso = Number.isFinite(pUtcMs) ? `${new Date(pUtcMs).toISOString().slice(0, 19)}Z` : null;
        engine.renderOnce?.(0);
        setGuidedInteractiveFeedback({
          headline: `Picked Sky \u00b7 ${picked} (21:00 ${pTzLabel})`,
          body: `${skyState.locationName || "Observer Sky"} \u2014 live ephemeris sky for the selected date.`,
        });
      }
      return;
    }

    if (kind === "open_date_picker") {
      if (guidedState.playing) pauseGuidedTour();
      if (guidedPersonalizeBarEl) {
        guidedPersonalizeBarEl.hidden = false;
        btnGuidedPersonalize?.setAttribute("aria-expanded", "true");
        btnGuidedPersonalize?.classList.add("is-active");
      }
      syncGuidedPersonalizeUi();
      const curDate = syncGuidedDateInput();
      guidedState.datePickerRecompileOnChange = true;
      setGuidedInteractiveFeedback({
        headline: `Pick Sky Date (Currently ${curDate})`,
        body: "Choose any date (1800\u20132050) in the Sky Date control above to recompile this interactive guide.",
      });
      setTimeout(() => {
        guidedPersonalizeDateEl?.focus();
        try { guidedPersonalizeDateEl?.showPicker?.(); } catch {}
      }, 45);
      return;
    }

    if (kind === "toggle_stars_signs") {
      if (guidedState.playing) pauseGuidedTour();
      const nextVeil = guidedState.interactiveStarsSignsMode === "pure" ? "zodiac_belt" : "pure";
      guidedState.interactiveStarsSignsMode = nextVeil;
      btn.classList.toggle("is-active", nextVeil === "pure");
      btn.setAttribute("aria-pressed", String(nextVeil === "pure"));
      if (nextVeil === "pure") {
        engine.setGuidedConstellationVeil?.("off");
        engine.setSkyVeilMode?.("figures", { immediate: true });
        if (activeDemo?.lastSpec) {
          engine.setSkyDemo?.({
            ...activeDemo.lastSpec,
            tropicalWedges: [],
            showAllTwelveDivisions: false,
            dimBackground: false,
            paused: true,
          });
        }
        setGuidedInteractiveFeedback({
          headline: "Astronomy Layer \u00b7 88 IAU Constellations",
          body: "Showing real deep-space star groups and official IAU constellation boundaries (unequal sizes).",
        });
      } else {
        if (lesson && step && Array.isArray(beat?.sceneDirective?.tropicalWedges) && beat.sceneDirective.tropicalWedges.length > 0) {
          applyGuidedBeat(lesson, guidedState.stepIdx, Math.max(0, guidedState.beatIdx), { manualRetrigger: true });
        } else {
          ensureZodiacIdsRegistered();
          engine.setGuidedConstellationVeil?.("zodiac_belt");
          const sunLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
          if (sunLon !== null) {
            const sunIdx = Math.floor(mod360(sunLon) / 30) % 12;
            const sunName = natalChart?.sunSign?.name || ZODIAC_SIGNS[sunIdx]?.name || "Aries";
            engine.setSkyDemo?.({
              mode: "precession",
              signIndex: sunIdx,
              signName: sunName,
              tropicalStartDeg: sunIdx * 30,
              tropicalEndDeg: sunIdx * 30 + 30,
              showDriftArc: false,
              showPoleCaliper: false,
              showAllTwelveDivisions: true,
              showRimHighlight: true,
              highlightLonDeg: sunLon,
              dimBackground: false,
              paused: true,
            });
          }
        }
        setGuidedInteractiveFeedback({
          headline: "Astrology Layer \u00b7 12 \u00d7 30\u00b0 Tropical Zodiac Signs",
          body: "Showing twelve equal 30\u00b0 seasonal ecliptic bands anchored at 0\u00b0 Aries (March Equinox).",
        });
      }
      engine.renderOnce?.(0);
      return;
    }

    if (kind === "toggle_houses") {
      const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);
      if (isNoon) {
        setGuidedInteractiveFeedback({
          headline: "Noon Chart \u00b7 Local Houses Veiled",
          body: "Exact birth time is required to lock the eastern horizon and compute Whole-Sign Houses.",
        });
        return;
      }
      if (guidedState.playing) pauseGuidedTour();
      guidedState.interactiveHousesVisible = !guidedState.interactiveHousesVisible;
      btn.classList.toggle("is-active", guidedState.interactiveHousesVisible);
      btn.setAttribute("aria-pressed", String(guidedState.interactiveHousesVisible));
      if (guidedState.interactiveHousesVisible) {
        const ascLon = toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg);
        if (ascLon === null) return;
        const mcLon = toFiniteNumberOrNull(natalChart?.mcSign?.eclLonDeg) ?? mod360(ascLon + 270);
        const houseAnchors = [];
        const sLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
        const mLon = toFiniteNumberOrNull(natalChart?.moonSign?.eclLonDeg);
        if (sLon !== null) houseAnchors.push({ label: "Natal Sun", lonDeg: sLon });
        if (mLon !== null) houseAnchors.push({ label: "Natal Moon", lonDeg: mLon });
        const activeH = toFiniteNumberOrNull(
          beat?.stage?.activeHouse
          ?? beat?.sceneDirective?.spotlight?.activeHouse
          ?? beat?.collar?.activeHouse
          ?? natalChart?.sunSign?.house
        ) ?? 1;
        setGuidedSkyTargetLons([ascLon], { risingOnEast: true, immediate: true });
        engine.setSkyDemo?.({
          mode: "houses",
          ascLonDeg: ascLon,
          mcLonDeg: mcLon,
          activeHouse: Math.round(activeH),
          natalAnchors: houseAnchors,
          dimBackground: false,
          paused: true,
        });
        engine.renderOnce?.(0);
        setGuidedInteractiveFeedback({
          headline: `Whole-Sign Houses Active \u00b7 ${natalChart.risingSign.name} Rising (House ${Math.round(activeH)})`,
          body: `House 1 locked to ${natalChart.risingSign.name} on the eastern horizon across all 12 local rooms.`,
        });
      } else {
        engine.clearSkyDemo?.();
        engine.setGuidedConstellationVeil?.("spotlight");
        engine.setSkyDemoDim?.(false);
        engine.renderOnce?.(0);
        setGuidedInteractiveFeedback({
          headline: "Whole-Sign Houses Hidden",
          body: "Restored open sky view without local house divisions.",
        });
      }
      return;
    }

    if (kind === "toggle_why_drawer") {
      guidedState.interactiveWhyOpen = !guidedState.interactiveWhyOpen;
      btn.classList.toggle("is-active", guidedState.interactiveWhyOpen);
      btn.setAttribute("aria-pressed", String(guidedState.interactiveWhyOpen));
      if (guidedWhyDrawerEl) {
        if (guidedState.interactiveWhyOpen) {
          renderGuidedWhyDrawerContent(action?.whyData || null);
          guidedWhyDrawerEl.hidden = false;
        } else {
          guidedWhyDrawerEl.hidden = true;
        }
      }
      return;
    }

    if (kind === "replay_compass") {
      guidedState.manualCollarSweepStartMs = performance.now();
      if ((guidedState.orreryOpen && guidedState.portalKind === "aspect_hinge") || beat?.portal?.kind === "aspect_hinge") {
        const ang = toFiniteNumberOrNull(beat?.portal?.angleDeg ?? beat?.aspectAngle ?? step?.aspectAngle);
        if (ang === null) return;
        const startAng = ang === 0 ? 18 : 0;
        const aspectName = beat?.aspectName ?? step?.aspectName ?? "Aspect";
        setGuidedPortalState("aspect_hinge", {
          angleDeg: ang,
          fromAngleDeg: startAng,
          storyStage: beat?.portal?.storyStage || null,
          goldLabel: beat?.portal?.goldLabel,
          blueLabel: beat?.portal?.blueLabel,
          footTitle: beat?.portal?.footTitle,
          footSub: beat?.portal?.footSub,
          aspectName,
          sweepFrac: 0.02,
          startAngleDeg: startAng,
        });
        guidedState.manualPortalOverride = {
          kind: "aspect_hinge",
          startMs: performance.now(),
          angleDeg: ang,
          fromAngleDeg: startAng,
          storyStage: beat?.portal?.storyStage || null,
          goldLabel: beat?.portal?.goldLabel,
          blueLabel: beat?.portal?.blueLabel,
          footTitle: beat?.portal?.footTitle,
          footSub: beat?.portal?.footSub,
          glideSec: toFiniteNumberOrNull(beat?.portal?.glideSec) ?? 1.8,
          aspectName,
        };
        if (lesson && step) syncGuidedCollar(lesson, step, beat, 0.02, { force: true });
        pulseCollarAndEl(btn);
      } else {
        if (activeDemo?.lastSpec) {
          engine.setSkyDemo?.({
            ...activeDemo.lastSpec,
            drawLiveCompass: true,
            animateBeams: true,
            paused: false,
            animated: true,
            keepElapsed: false,
          });
          engine.setSkyDemoElapsed?.(0);
        }
        retriggerCurrentGuidedInstrument({ sourceEl: btn });
      }
      setGuidedInteractiveFeedback({
        headline: "Brass Compass Sweep Replayed",
        body: "Measuring exact tropical ecliptic separation from 0\u00b0 live on the instrument.",
      });
      return;
    }

    if (kind === "preview_horizon") {
      if (guidedState.playing) pauseGuidedTour();
      const hKey = String(spec.horizon || "");
      guidedState.interactiveActiveHorizon = hKey;
      guidedInteractiveActionsEl?.querySelectorAll('[data-action="preview_horizon"]').forEach((el) => {
        const on = el === btn;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-pressed", String(on));
      });
      const snap = action?.horizonSnapshots?.[hKey] || null;
      if (snap) {
        const metaParts = [];
        const pk = toFiniteNumberOrNull(snap.exactPeakCount);
        const lun = toFiniteNumberOrNull(snap.lunationCount);
        if (pk !== null && pk > 0) metaParts.push(`${pk} exact peak${pk === 1 ? "" : "s"}`);
        if (lun !== null && lun > 0) metaParts.push(`${lun} lunation${lun === 1 ? "" : "s"}`);
        const suffix = metaParts.length ? ` (${metaParts.join(" \u00b7 ")})` : "";
        setGuidedInteractiveFeedback({
          headline: `${snap.label || hKey.toUpperCase()} \u00b7 ${snap.headline || "Horizon Preview"}${suffix}`,
          body: snap.overview || snap.leadItem?.summary || "",
        });
      } else {
        setGuidedInteractiveFeedback({
          headline: `${hKey.toUpperCase()} Horizon`,
          body: "No horizon snapshot available for this date.",
        });
      }
      return;
    }

    if (kind === "jump_to_date") {
      if (guidedState.playing) pauseGuidedTour();
      const iso = String(spec.iso || "").trim();
      const parsedMs = Date.parse(iso);
      if (!iso || !Number.isFinite(parsedMs)) return;
      guidedState.interactiveJumpIso = iso;
      guidedInteractiveActionsEl?.querySelectorAll('[data-action="jump_to_date"]').forEach((el) => {
        const on = el === btn;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-pressed", String(on));
      });
      const dateLabel = iso.slice(0, 10);
      applyGuidedRealDate({
        iso,
        liveBody: spec.liveBody || "Moon",
        natalLon: toFiniteNumberOrNull(spec.natalLon),
        dateLabel,
      });
      if (lesson && step) {
        syncGuidedInstrumentWings(lesson, step, beat, 0.5, { force: true });
        syncGuidedCollar(lesson, step, beat, 0.5, { force: true });
      }
      engine.renderOnce?.(0);
      setGuidedInteractiveFeedback({
        headline: `Sky Slewed to ${spec.labelText || spec.label || dateLabel}`,
        body: `Live instrument updated to ${dateLabel} UTC (${iso.slice(11, 16)} UTC).`,
      });
      return;
    }

    if (kind === "cycle_theme") {
      const curIdx = GUIDED_SIGNATURE_THEMES.findIndex((t) => t.id === activePresetId);
      const nextTheme = GUIDED_SIGNATURE_THEMES[(curIdx + 1) % GUIDED_SIGNATURE_THEMES.length];
      engine.setPreset(nextTheme.id, { immediate: true });
      syncPresetButtons(nextTheme.id);
      guidedState.preGuidedPresetId = nextTheme.id;
      document.body.dataset.plateLight = nextTheme.id === "ARCHIVAL_SUN" ? "true" : "false";
      guidedState.lastMagicSquareKey = "";
      guidedState.lastTarotPlateKey = "";
      guidedState.lastClockKey = "";
      guidedState.lastGeomKey = "";
      if (lesson && step) {
        syncGuidedInstrumentWings(lesson, step, beat, 0.5, { force: true });
        syncGuidedCollar(lesson, step, beat, 0.5, { force: true });
      }
      engine.renderOnce?.(0);
      setGuidedInteractiveFeedback({
        headline: `Plate Theme \u00b7 ${nextTheme.label}`,
        body: "Click again to cycle Archival Sun, Gilded Obsidian, and Archival Rose.",
      });
      return;
    }

    if (kind === "exit_to_reading") {
      const picked = resolveGuidedPickedDateStr();
      closeGuidedTour();
      if (activeMode !== "local") {
        setMode("local", { immediate: true });
      }
      if (isValidGuidedIsoDate(picked) && picked !== localProfile?.dateStr) {
        localProfile = { ...localProfile, dateStr: picked };
        localBaseTime = computeTimeState(
          localProfile.dateStr,
          localProfile.timeStr,
          localProfile.tzOffsetStr,
          localProfile.lonDeg
        );
        applySkyAtContinuousOffset(renderedOffset, false, true);
      }
      if (isMobileViewport()) {
        openMobileSheet("reading", { toggle: false, detent: "half" });
      } else if (isFullScreenMode) {
        openFsFloatingPanel("reading", { toggle: false });
      } else if (isMobileBroadsheet()) {
        setMobileActiveTab("now");
        jumpToMobileFolio("reading");
      } else {
        if (isDrawerMode()) {
          setDrawerPane("survey");
          setMenuOpen(true);
        }
        if (stReadingPlateEl) {
          stReadingPlateEl.hidden = false;
          stearnsMargins?.renderReadingInsert?.();
          requestAnimationFrame(() => {
            stReadingPlateEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
        }
      }
      return;
    }

    if (kind === "launch_template") {
      const targetTemplate = String(spec.templateId || "intro_astrology_course");
      if (listEpisodeTemplates().includes(targetTemplate)) {
        launchGuidedMicroEpisode(targetTemplate);
      }
    }
  }

  function renderGuidedInteractiveBar(lesson, step, beat) {
    if (!guidedInteractiveBarEl || !guidedInteractiveActionsEl) return;
    const action = beat?.interactiveAction || null;
    if (!action || !Array.isArray(action.buttons) || action.buttons.length === 0) {
      clearGuidedInteractiveUi();
      return;
    }
    const beatKey = `${guidedState.activePersonalTour?.mode || ""}|${guidedState.lessonIdx}|${guidedState.stepIdx}|${beat?.beatId || guidedState.beatIdx}|${guidedState.pickedDateStr || ""}`;
    if (beatKey === guidedState.lastInteractiveBeatKey && !guidedInteractiveBarEl.hidden) {
      return;
    }
    guidedState.lastInteractiveBeatKey = beatKey;
    guidedState.interactiveWhyOpen = false;
    guidedState.interactiveBirthMode = false;
    guidedState.interactiveHousesVisible = Boolean(beat?.sceneDirective?.layerMode === "houses" || beat?.stage?.mode === "houses");
    const hasSignsLayer = Boolean(
      beat?.sceneDirective?.clutterDim?.veilMode === "zodiac_belt"
      || beat?.stage?.veilMode === "zodiac_belt"
      || (Array.isArray(beat?.sceneDirective?.tropicalWedges) && beat.sceneDirective.tropicalWedges.length > 0)
    );
    guidedState.interactiveStarsSignsMode = hasSignsLayer ? "zodiac_belt" : "pure";
    guidedState.interactiveActiveHorizon = null;
    guidedState.interactiveJumpIso = null;

    if (guidedInteractivePromptEl) {
      const promptText = String(action.prompt || "").trim();
      guidedInteractivePromptEl.textContent = promptText;
      guidedInteractivePromptEl.hidden = !promptText;
    }
    if (guidedInteractiveFeedbackEl) {
      guidedInteractiveFeedbackEl.hidden = true;
      guidedInteractiveFeedbackEl.textContent = "";
    }
    if (guidedWhyDrawerEl) {
      guidedWhyDrawerEl.hidden = true;
      guidedWhyDrawerEl.textContent = "";
    }

    guidedInteractiveActionsEl.textContent = "";
    for (const spec of action.buttons) {
      if (!spec || typeof spec !== "object") continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "guided-interactive-btn";
      btn.dataset.action = String(spec.action || "");
      if (spec.id) btn.dataset.btnId = String(spec.id);
      if (spec.horizon) btn.dataset.horizon = String(spec.horizon);
      if (spec.iso) btn.dataset.iso = String(spec.iso);
      if (spec.templateId) btn.dataset.templateId = String(spec.templateId);
      btn.textContent = String(spec.label || spec.action || "Try");
      btn.title = String(spec.title || spec.tooltip || spec.label || "");
      if (spec.disabled) {
        btn.disabled = true;
        btn.setAttribute("aria-disabled", "true");
        if (spec.action === "toggle_houses") {
          btn.title = "Exact birth time required for Whole-Sign Houses (Noon Chart)";
        }
      } else {
        btn.setAttribute("aria-pressed", "false");
      }
      btn.addEventListener("click", () => {
        handleGuidedInteractiveAction(spec, action, btn, { lesson, step, beat });
      });
      guidedInteractiveActionsEl.appendChild(btn);
    }
    guidedInteractiveBarEl.hidden = guidedInteractiveActionsEl.childElementCount === 0;
  }
  const btnGuidedPace = document.getElementById("btn-guided-pace");
  const guidedPaceLabel = document.getElementById("guided-pace-label");
  const guidedCollarPortalEl = document.getElementById("guided-collar-portal");
  const guidedCollarHostEl = document.getElementById("guided-collar-host");
  const guidedOrreryPortalEl = document.getElementById("guided-orrery-portal");
  const guidedOrreryHostEl = document.getElementById("guided-orrery-host");
  const guidedCaptionControlsEl = document.getElementById("guided-caption-controls");
  const guidedOutroActionsEl = document.getElementById("guided-outro-actions");
  const btnGuidedExploreTonight = document.getElementById("btn-guided-explore-tonight");
  const btnGuidedOpenBirth = document.getElementById("btn-guided-open-birth");
  const btnGuidedReplay = document.getElementById("btn-guided-replay");

  // Pure Leda Studio MP3 player (ZERO window.speechSynthesis fallback — voice NEVER switches!)
  let guidedAudio = null;
  let guidedPreloadAudio = null;
  let guidedMusicAudio = null;
  let guidedLoadedClipUrl = "";
  let guidedPreloadUrl = "";
  let guidedPendingSeekSec = null;
  let guidedAudioCleanup = null;
  let guidedMusicCurVol = 0.0;
  let guidedMusicPlayToken = 0;
  let isWindowBlurred = false;
  let isPageHiding = false;
  let isNativeBackgrounded = false;
  let guidedMusicInterruptedByBackground = false;
  let guidedTourInterruptedByBackground = false;
  let zodiacIdsRegistered = false;

  function isBrowserAudioInactive() {
    return Boolean(
      (typeof document !== "undefined" && (document.hidden || document.visibilityState === "hidden")) ||
      isWindowBlurred ||
      isPageHiding ||
      isNativeBackgrounded
    );
  }

  function ensureZodiacIdsRegistered() {
    if (zodiacIdsRegistered) return;
    const ids = ZODIAC_SIGNS
      .map((z) => findZodiacConstellationEntity(z.name))
      .filter((id) => id != null);
    if (ids.length) {
      engine.setZodiacEntityIds?.(ids);
      zodiacIdsRegistered = true;
    }
  }

  function syncGuidedOrreryBounds() {
    const b = engine.getPosterScreenBounds?.();
    const validBounds = Boolean(b && Number.isFinite(b.discRadiusPx) && b.discRadiusPx >= 40);
    // Lock the outer circular aperture clip 1:1 on #poster-viewport-slot in Guided Tour
    // AND whenever Explorer "stage" mode is zoomed (> 1.005x) so interior zoom NEVER expands the circle!
    if (posterSlotEl) {
      const curZoom = engine.getZoom?.() ?? zenithZoom ?? 1.0;
      const inGuidedClip = isGuidedTourOpen && !guidedState.detailedSkyView && validBounds;
      const inExplorerStageZoomClip = Boolean(
        !isGuidedTourOpen &&
        !isTarotIntro &&
        !isPrintStudioOpen &&
        engine.getLayoutMode?.() === "stage" &&
        currentView === "zenith" &&
        curZoom > 1.005 &&
        validBounds
      );
      if (inGuidedClip) {
        const slotRect = posterSlotEl.getBoundingClientRect?.();
        const localCx = b.discCenterX - (slotRect?.left || 0);
        const localCy = b.discCenterY - (slotRect?.top || 0);
        // In Explorer stage zoom (`inExplorerStageZoomClip`), WebGL `lockedApertureMaskMesh` already masks the
        // zoomed starfield seamlessly at r = SHEET.discRM while preserving the full edge-to-edge textured chalkboard!
        // CSS clip-path is reserved strictly for Guided Tour portal framing (`inGuidedClip`).
        const collarOuterPx = Math.max(
          b.discOuterRadiusPx || b.discRadiusPx,
          b.discRadiusPx * ((SHEET.discOuterRimRM + 0.0080) / SHEET.discRM)
        );
        const clipR = (inGuidedClip && curZoom <= 1.002)
          ? ((b.discOuterRadiusPx || b.discRadiusPx) + 1.5)
          : collarOuterPx;
        applyApertureClip(
          posterSlotEl,
          { cx: localCx, cy: localCy, r: clipR },
          { enabled: true }
        );
      } else {
        // Note: inExplorerStageZoomClip intentionally stays unclipped in CSS so chalkboard & instruments remain visible!
        applyApertureClip(posterSlotEl, null, { enabled: false });
      }
    }
    if (!validBounds) return;
    const r = Math.round(b.discRadiusPx);
    const d = r * 2;
    if (guidedOrreryPortalEl && guidedState.orreryOpen) {
      guidedOrreryPortalEl.style.width = `${d}px`;
      guidedOrreryPortalEl.style.height = `${d}px`;
      guidedOrreryPortalEl.style.left = `${Math.round(b.discCenterX - r)}px`;
      guidedOrreryPortalEl.style.top = `${Math.round(b.discCenterY - r)}px`;
    }
    if (guidedCollarPortalEl && isGuidedTourOpen && !guidedState.detailedSkyView) {
      // Exact 1:1 exterior lock: disc diameter (2 * discRadiusPx) maps to (2 * COLLAR_DISC_R) in COLLAR_VIEWBOX_SIZE!
      const collarSize = Math.round(b.discRadiusPx * (COLLAR_VIEWBOX_SIZE / COLLAR_DISC_R));
      const half = Math.round(collarSize * 0.5);
      guidedCollarPortalEl.style.width = `${collarSize}px`;
      guidedCollarPortalEl.style.height = `${collarSize}px`;
      guidedCollarPortalEl.style.left = `${Math.round(b.discCenterX - half)}px`;
      guidedCollarPortalEl.style.top = `${Math.round(b.discCenterY - half)}px`;
    }
    if (isMobileViewport() && activeMobileSheet && mobileSheetEl && !mobileSheetEl.hidden && appView === "wheel") {
      syncMobileDynamicMapScale();
    } else {
      natalWheelController?.syncBounds?.(b);
    }
  }

  function setGuidedPortalState(kind, ctx = {}) {
    if (!guidedOrreryPortalEl || !guidedOrreryHostEl) return;
    const want = Boolean(kind && kind !== "off" && isGuidedTourOpen && !guidedState.detailedSkyView);
    if (want) {
      const wasOpen = guidedState.orreryOpen && guidedState.portalKind === kind;
      guidedState.orreryOpen = true;
      guidedState.portalKind = kind;
      guidedOrreryPortalEl.hidden = false;
      guidedOrreryPortalEl.setAttribute("aria-hidden", "false");
      syncGuidedOrreryBounds();
      const q = ctx.u != null
        ? Math.round(Number(ctx.u) * 120)
        : (ctx.sweepFrac != null
            ? Math.round(Number(ctx.sweepFrac) * 90)
            : (ctx.phaseFrac != null ? Math.round(Number(ctx.phaseFrac) * 90) : 0));
      const key = `${kind}|${ctx.storyStage || ctx.stepMode || ctx.focus || ""}|${ctx.planetName || ""}|${ctx.signName || ""}|${ctx.fromAngleDeg ?? ""}|${ctx.angleDeg ?? ""}|${ctx.goldLabel || ""}|${ctx.blueLabel || ""}|${q}`;
      if (key !== guidedState.lastOrreryKey) {
        guidedState.lastOrreryKey = key;
        guidedOrreryHostEl.innerHTML = renderInCircleMechanicalPortal(kind, {
          ...ctx,
          presetId: activePresetId,
        });
      }
      if (!wasOpen) {
        guidedOrreryPortalEl.classList.remove("is-open", "is-rippling");
        void guidedOrreryPortalEl.offsetWidth;
        guidedOrreryPortalEl.classList.add("is-open", "is-rippling");
      } else {
        guidedOrreryPortalEl.classList.add("is-open");
      }
    } else if (guidedState.orreryOpen || !guidedOrreryPortalEl.hidden) {
      guidedState.orreryOpen = false;
      guidedState.portalKind = "off";
      guidedState.lastOrreryKey = "";
      guidedOrreryPortalEl.classList.remove("is-open", "is-rippling");
      guidedOrreryPortalEl.setAttribute("aria-hidden", "true");
      setTimeout(() => {
        if (!guidedState.orreryOpen && guidedOrreryPortalEl) {
          guidedOrreryPortalEl.hidden = true;
          guidedOrreryHostEl.textContent = "";
        }
      }, 420);
    }
  }

  function setGuidedOrreryState(open, u = 0.5, stepMode = "overtake", extra = {}) {
    setGuidedPortalState(open ? "retrograde" : "off", { ...extra, u, stepMode });
  }

  function setGuidedCollarVisible(open) {
    if (!guidedCollarPortalEl || !guidedCollarHostEl) return;
    const want = Boolean(open && isGuidedTourOpen && !guidedState.detailedSkyView);
    if (want) {
      guidedState.collarOpen = true;
      guidedCollarPortalEl.hidden = false;
      guidedCollarPortalEl.setAttribute("aria-hidden", "false");
      syncGuidedOrreryBounds();
      guidedCollarPortalEl.classList.add("is-open");
    } else if (guidedState.collarOpen || !guidedCollarPortalEl.hidden) {
      guidedState.collarOpen = false;
      guidedState.lastCollarKey = "";
      guidedCollarPortalEl.classList.remove("is-open");
      guidedCollarPortalEl.setAttribute("aria-hidden", "true");
      guidedCollarPortalEl.hidden = true;
    }
  }

  function evalEclipticDiscUv(lonDeg, lstDegOverride = null) {
    const latDeg = localProfile?.latDeg ?? 20.8;
    const phi = (latDeg * Math.PI) / 180;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const oblDeg = resolveActiveObliquityDeg();
    const eq = eclipticLonToEqOfDate(lonDeg, oblDeg);
    const lstDeg = lstDegOverride != null ? lstDegOverride : (currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg);
    const ha = ((lstDeg - eq.raDeg) * Math.PI) / 180;
    const sinD = Math.sin(eq.decRad);
    const cosD = Math.cos(eq.decRad);
    const enuX = -cosD * Math.sin(ha);
    const enuY = cosP * sinD - sinP * cosD * Math.cos(ha);
    const enuZ = sinP * sinD + cosP * cosD * Math.cos(ha);
    const inv = 1.0 / (1.0 + Math.max(0.0, enuZ));
    const u = -enuX * inv;
    const v = enuY * inv;
    const r = Math.hypot(u, v);
    const cl = r > 0.96 ? 0.96 / r : 1.0;
    const uCl = u * cl;
    const vCl = v * cl;
    // Compute aperture-centered screen direction when zoomed/panned so exterior collar pointer matches visible sky position!
    const camSt = guidedCamera.getState();
    const panU = (camSt.panX || 0) / SHEET.discRM;
    const panV = (camSt.panY || 0) / SHEET.discRM;
    const du = uCl - panU;
    const dv = vCl - panV;
    const useVec = Math.hypot(du, dv) > 0.14 ? [du, dv] : [uCl, vCl];
    const clockDeg = mod360((Math.atan2(useVec[0], useVec[1]) * 180) / Math.PI);
    return { u: uCl, v: vCl, enuZ, visible: enuZ > 0.0, clockDeg };
  }

  function evalVisibleEclipticPoleUv(lstDegOverride = null) {
    const latDeg = localProfile?.latDeg ?? 20.8;
    const phi = (latDeg * Math.PI) / 180;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const oblDeg = resolveActiveObliquityDeg();
    const lstDeg = lstDegOverride != null ? lstDegOverride : (currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg);
    // North Ecliptic Pole in epoch-of-date equatorial coords: RA = 270°, Dec = 90° - oblDeg
    const ha = ((lstDeg - 270.0) * Math.PI) / 180;
    const decRad = ((90.0 - oblDeg) * Math.PI) / 180;
    const sinD = Math.sin(decRad);
    const cosD = Math.cos(decRad);
    let enuX = -cosD * Math.sin(ha);
    let enuY = cosP * sinD - sinP * cosD * Math.cos(ha);
    let enuZ = sinP * sinD + cosP * cosD * Math.cos(ha);
    if (enuZ < 0) {
      enuX = -enuX;
      enuY = -enuY;
      enuZ = -enuZ;
    }
    const inv = 1.0 / (1.0 + Math.max(0.0, enuZ));
    return { u: -enuX * inv, v: enuY * inv, enuZ, visible: enuZ >= 0.12 };
  }

  function fitPointsInAperture(pts, maxZ = 1.85, targetRadius = 0.74) {
    const valid = (pts || []).filter((p) => p && Number.isFinite(p.u) && Number.isFinite(p.v));
    if (!valid.length) return { u: 0, v: 0, maxSafeZoom: 1.0 };
    const minU = Math.min(...valid.map((p) => p.u));
    const maxU = Math.max(...valid.map((p) => p.u));
    const minV = Math.min(...valid.map((p) => p.v));
    const maxV = Math.max(...valid.map((p) => p.v));
    const cx = (minU + maxU) * 0.5;
    const cy = (minV + maxV) * 0.5;
    const maxR = Math.max(...valid.map((p) => Math.hypot(p.u - cx, p.v - cy)));
    const maxSafeZoom = Math.max(1.0, Math.min(maxZ, targetRadius / Math.max(0.26, maxR + 0.14)));
    return { u: cx, v: cy, maxSafeZoom };
  }

  function evalJ2000VecDiscUv(vec, lstDegOverride = null) {
    if (!Array.isArray(vec) || vec.length < 3) return { u: 0, v: 0, enuZ: 1, visible: true, clockDeg: 0 };
    const [vx, vy, vz] = vec;
    let enuX, enuY, enuZ;
    if (lstDegOverride == null && currentSkyState?.skyMatrix) {
      const M = currentSkyState.skyMatrix;
      enuX = M[0] * vx + M[3] * vy + M[6] * vz;
      enuY = M[1] * vx + M[4] * vy + M[7] * vz;
      enuZ = M[2] * vx + M[5] * vy + M[8] * vz;
    } else {
      const jdRef = currentSkyState?.timeState?.jdUtc ?? localBaseTime?.jdUtc;
      const P = buildPrecessionNutationMatrix(jdRef);
      const dx = P[0] * vx + P[3] * vy + P[6] * vz;
      const dy = P[1] * vx + P[4] * vy + P[7] * vz;
      const dz = P[2] * vx + P[5] * vy + P[8] * vz;
      const raDeg = mod360((Math.atan2(dy, dx) * 180) / Math.PI);
      const decRad = Math.asin(Math.max(-1, Math.min(1, dz)));
      const latDeg = localProfile?.latDeg ?? 20.8;
      const phi = (latDeg * Math.PI) / 180;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const lstDeg = lstDegOverride != null ? lstDegOverride : (currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg);
      const ha = ((lstDeg - raDeg) * Math.PI) / 180;
      const sinD = Math.sin(decRad);
      const cosD = Math.cos(decRad);
      enuX = -cosD * Math.sin(ha);
      enuY = cosP * sinD - sinP * cosD * Math.cos(ha);
      enuZ = sinP * sinD + cosP * cosD * Math.cos(ha);
    }
    const inv = 1.0 / (1.0 + Math.max(0.0, enuZ));
    const u = -enuX * inv;
    const v = enuY * inv;
    const r = Math.hypot(u, v);
    const cl = r > 0.96 ? 0.96 / r : 1.0;
    const uCl = u * cl;
    const vCl = v * cl;
    const camSt = guidedCamera.getState();
    const panU = (camSt.panX || 0) / SHEET.discRM;
    const panV = (camSt.panY || 0) / SHEET.discRM;
    const du = uCl - panU;
    const dv = vCl - panV;
    const useVec = Math.hypot(du, dv) > 0.14 ? [du, dv] : [uCl, vCl];
    const clockDeg = mod360((Math.atan2(useVec[0], useVec[1]) * 180) / Math.PI);
    return { u: uCl, v: vCl, enuZ, visible: enuZ > 0.0, clockDeg };
  }

  function resolveGuidedCameraFocusUv(focusSpec, lstOverrideOrBeat = null, opts = null) {
    if (!focusSpec || focusSpec === "center") return { u: 0, v: 0, maxSafeZoom: null };
    const rawLst = (opts && typeof opts === "object" && opts.lstOverride !== undefined)
      ? opts.lstOverride
      : (lstOverrideOrBeat && typeof lstOverrideOrBeat === "object" && lstOverrideOrBeat.lstOverride !== undefined
        ? lstOverrideOrBeat.lstOverride
        : lstOverrideOrBeat);
    const lstOverride = toFiniteNumberOrNull(rawLst);
    const planets = currentSkyState?.planets || [];
    if (focusSpec.startsWith("planet:")) {
      const name = focusSpec.slice(7);
      const p = planets.find((b) => b.name === name && Number.isFinite(b.eclLonDeg));
      if (p) return { ...evalEclipticDiscUv(p.eclLonDeg, lstOverride), maxSafeZoom: null };
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec.startsWith("natal:")) {
      const targetKey = focusSpec.slice(6).trim();
      const entry = resolveNatalEntryFromChart(targetKey);
      if (Array.isArray(entry?.j2000Vec) && entry.j2000Vec.length >= 3) {
        return { ...evalJ2000VecDiscUv(entry.j2000Vec, lstOverride), maxSafeZoom: null };
      }
      const lon = toFiniteNumberOrNull(entry?.eclLonDeg);
      if (lon !== null) return { ...evalEclipticDiscUv(lon, lstOverride), maxSafeZoom: null };
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec.startsWith("constellation:")) {
      const tok = focusSpec.slice(14).trim().toLowerCase();
      const conList = Array.isArray(catalogs?.meta?.constellations)
        ? catalogs.meta.constellations
        : (Array.isArray(catalogs?.constellations) ? catalogs.constellations : []);
      const con = conList.find(
        (c) => String(c?.iauCode || "").toLowerCase() === tok || String(c?.name || "").toLowerCase() === tok
      );
      if (Array.isArray(con?.centroidJ2000) && con.centroidJ2000.length >= 3) {
        return { ...evalJ2000VecDiscUv(con.centroidJ2000, lstOverride), maxSafeZoom: null };
      }
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec.startsWith("sign_slice:")) {
      const sName = focusSpec.slice(11);
      const idx = ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === sName.toLowerCase());
      if (idx >= 0) {
        const s0 = idx * 30;
        const pts = [
          evalEclipticDiscUv(s0, lstOverride),
          evalEclipticDiscUv(s0 + 15, lstOverride),
          evalEclipticDiscUv(s0 + 30, lstOverride),
        ];
        // Also frame the IAU constellation's real centroidJ2000 so precessed star artwork stays centered inside aperture!
        const cLon = getConstellationCentroidEclLon(sName);
        if (Number.isFinite(cLon)) {
          const cPt = evalEclipticDiscUv(cLon, lstOverride);
          if (cPt.visible) pts.push(cPt);
        }
        return fitPointsInAperture(pts, 1.64, 0.72);
      }
      return { u: 0, v: 0, maxSafeZoom: 1.0 };
    }
    if (focusSpec === "precession_wedge") {
      const pole = evalVisibleEclipticPoleUv(lstOverride);
      const pts = [
        evalEclipticDiscUv(0, lstOverride),
        evalEclipticDiscUv(15, lstOverride),
        evalEclipticDiscUv(30, lstOverride),
      ];
      if (pole.visible) pts.push(pole);
      return fitPointsInAperture(pts, 1.38, 0.74);
    }
    if (focusSpec.startsWith("sign:")) {
      const sName = focusSpec.slice(5);
      const idx = ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === sName.toLowerCase());
      if (idx >= 0) return { ...evalEclipticDiscUv(idx * 30 + 15, lstOverride), maxSafeZoom: null };
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec === "moon") {
      const m = planets.find((b) => b.name === "Moon" && Number.isFinite(b.eclLonDeg));
      if (m) return { ...evalEclipticDiscUv(m.eclLonDeg, lstOverride), maxSafeZoom: null };
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec === "natal_core") {
      const pts = [];
      if (natalChart?.sunSign) pts.push(evalEclipticDiscUv(natalChart.sunSign.eclLonDeg, lstOverride));
      if (natalChart?.moonSign) pts.push(evalEclipticDiscUv(natalChart.moonSign.eclLonDeg, lstOverride));
      if (!birthProfile?.timeUnknown && natalChart?.risingSign) {
        pts.push(evalEclipticDiscUv(natalChart.risingSign.eclLonDeg, lstOverride));
      }
      const vis = pts.filter((p) => p.visible);
      const use = vis.length ? vis : pts;
      if (use.length) {
        return fitPointsInAperture(use, 1.62, 0.72);
      }
      return { u: 0, v: 0, maxSafeZoom: null };
    }
    if (focusSpec === "live_planets") {
      const pts = planets
        .filter((b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg))
        .map((b) => evalEclipticDiscUv(b.eclLonDeg, lstOverride))
        .filter((p) => p.visible);
      if (pts.length) {
        return fitPointsInAperture(pts, 1.48, 0.72);
      }
      return { u: 0, v: 0, maxSafeZoom: 1.0 };
    }
    if (focusSpec === "outer_pair") {
      const outer = planets.filter((b) => (b.name === "Jupiter" || b.name === "Saturn") && Number.isFinite(b.eclLonDeg));
      if (outer.length >= 2) {
        const a = evalEclipticDiscUv(outer[0].eclLonDeg, lstOverride);
        const b = evalEclipticDiscUv(outer[1].eclLonDeg, lstOverride);
        const chord = Math.hypot(a.u - b.u, a.v - b.v);
        const maxSafeZoom = Math.max(1.0, Math.min(1.45, 1.25 / Math.max(0.65, chord * 0.55 + 0.24)));
        return { u: (a.u + b.u) * 0.5, v: (a.v + b.v) * 0.5, maxSafeZoom };
      }
      if (outer.length === 1) return { ...evalEclipticDiscUv(outer[0].eclLonDeg, lstOverride), maxSafeZoom: null };
      return { u: 0, v: 0, maxSafeZoom: 1.0 };
    }
    if (focusSpec === "horizon:east") {
      const ascLon = toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg);
      if (ascLon !== null) {
        const p = evalEclipticDiscUv(ascLon, lstOverride);
        return { u: p.u * 0.65, v: p.v * 0.65, maxSafeZoom: 1.32 };
      }
      return { u: -0.52, v: 0.0, maxSafeZoom: 1.32 };
    }
    if (focusSpec === "transit_beam") {
      const hit = guidedState.activeTransitHit || (currentDailyBrief?.highlights || []).find((h) => h.kind === "aspect");
      if (hit && Number.isFinite(hit.transitLonDeg) && Number.isFinite(hit.natalLonDeg)) {
        const a = evalEclipticDiscUv(hit.transitLonDeg, lstOverride);
        const b = evalEclipticDiscUv(hit.natalLonDeg, lstOverride);
        const chord = Math.hypot(a.u - b.u, a.v - b.v);
        // Dynamically fit zoom so BOTH the live transit planet and Gold Birth Diamond stay cleanly inside r <= 0.78!
        const maxSafeZoom = Math.max(1.05, Math.min(2.05, 1.32 / Math.max(0.45, chord * 0.55 + 0.24)));
        return { u: (a.u + b.u) * 0.5, v: (a.v + b.v) * 0.5, maxSafeZoom };
      }
      return { u: 0, v: 0, maxSafeZoom: 1.25 };
    }
    if (focusSpec === "aspect_pair" || focusSpec === "aspect_hinge") {
      const spec = activeDemo?.lastSpec;
      if (spec && Number.isFinite(spec.lonADeg) && Number.isFinite(spec.lonBDeg)) {
        const a = evalEclipticDiscUv(spec.lonADeg, lstOverride);
        const b = evalEclipticDiscUv(spec.lonBDeg, lstOverride);
        const pole = evalVisibleEclipticPoleUv(lstOverride);
        // Frame ALL THREE vertices (Visible Ecliptic Pole brass hinge + both rim planets) cleanly inside r <= 0.74!
        const pts = pole.visible ? [a, b, pole] : [a, b];
        return fitPointsInAperture(pts, 1.48, 0.74);
      }
      return { u: 0, v: 0, maxSafeZoom: 1.12 };
    }
    return { u: 0, v: 0, maxSafeZoom: null };
  }

  function resolveTruthfulIauHostEntity(j2000Vec) {
    if (!Array.isArray(j2000Vec) || j2000Vec.length < 3 || !(catalogs?.meta?.boundaries || catalogs?.boundaries)) return null;
    const hit = findIauConstellationForJ2000Vec(j2000Vec, catalogs);
    if (!hit) return null;
    if (Number.isInteger(hit.entityIndex)) return hit.entityIndex;
    const codeLower = String(hit.iauCode || "").toLowerCase();
    const nameLower = String(hit.name || "").toLowerCase();
    const conList = Array.isArray(catalogs?.meta?.constellations)
      ? catalogs.meta.constellations
      : (Array.isArray(catalogs?.constellations) ? catalogs.constellations : []);
    const con = conList.find(
      (c) => (codeLower && String(c.iauCode || "").toLowerCase() === codeLower)
        || (nameLower && String(c.name || "").toLowerCase() === nameLower)
    );
    return con?.entityIndex ?? null;
  }

  function resolveIauConstellationEntity(nameOrCode) {
    if (!nameOrCode) return null;
    const tok = String(nameOrCode).trim().toLowerCase();
    if (!tok) return null;
    const conList = Array.isArray(catalogs?.meta?.constellations)
      ? catalogs.meta.constellations
      : (Array.isArray(catalogs?.constellations) ? catalogs.constellations : []);
    const con = conList.find(
      (c) => String(c.iauCode || "").toLowerCase() === tok || String(c.name || "").toLowerCase() === tok
    );
    if (con?.entityIndex != null) return con.entityIndex;
    return findZodiacConstellationEntity(nameOrCode);
  }

  function validateTropicalWedgesForDemo(wedges) {
    if (!Array.isArray(wedges) || wedges.length === 0) return [];
    const out = [];
    for (const w of wedges) {
      if (!w || typeof w !== "object") continue;
      const startDeg = toFiniteNumberOrNull(w.startDeg);
      const endDeg = toFiniteNumberOrNull(w.endDeg);
      if (startDeg === null || endDeg === null) continue;
      out.push(w);
      if (out.length >= 12) break;
    }
    return out;
  }

  function resolveSignStylePair(chart, collarCfg = null, directive = null) {
    const primarySign = String(
      collarCfg?.primarySign
      || directive?.spotlight?.primarySign
      || chart?.sunSign?.name
      || "Libra"
    );
    const pMeta = CONSENSUS_SIGNS?.[primarySign] || null;
    const pIdx = ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === primarySign.toLowerCase());
    const fallbackContrast = ZODIAC_SIGNS[((pIdx >= 0 ? pIdx : 6) + 11) % 12]?.name || "Virgo";
    const contrastSign = String(
      collarCfg?.contrastSign
      || directive?.spotlight?.contrastSign
      || pMeta?.contrastSign
      || fallbackContrast
    );
    const cMeta = CONSENSUS_SIGNS?.[contrastSign] || null;
    return {
      primarySign,
      primaryStyle: String(collarCfg?.primaryStyle || pMeta?.styleTag || "STYLE").toUpperCase(),
      contrastSign,
      contrastStyle: String(collarCfg?.contrastStyle || cMeta?.styleTag || "CONTRAST").toUpperCase(),
    };
  }

  function getGuidedCheckpointState() {
    const apertureState = engine.getApertureState?.() ?? null;
    return {
      checkpointCount: guidedState.checkpointCount,
      lastCheckpointReason: guidedState.lastCheckpointReason,
      userManualTapOverride: Boolean(guidedState.userManualTapOverride),
      apertureState,
      activeBeatId: guidedState.activeBeatId,
      activeRimBeacon: guidedState.activeRimBeacon ? { ...guidedState.activeRimBeacon } : null,
      autoOffHorizonBeacons: Array.isArray(guidedState.autoOffHorizonBeacons) ? guidedState.autoOffHorizonBeacons.map((b) => ({ ...b })) : [],
      readingFor: guidedState.readingFor,
      isGuidedFullscreen: Boolean(guidedState.isGuidedFullscreen),
      demoMode: activeDemo?.lastSpec?.mode || null,
      drawLiveCompass: Boolean(activeDemo?.lastSpec?.drawLiveCompass),
      clockText: guidedInstrumentClockEl ? String(guidedInstrumentClockEl.textContent || "").replace(/\s+/g, " ").trim() : "",
      magicSquareLitBodies: guidedMagicSquareHostEl
        ? Array.from(guidedMagicSquareHostEl.querySelectorAll(".msq-cell.is-lit")).map((el) => el.dataset.msqBody)
        : [],
    };
  }

  function enforceGuidedViewportCheckpoint(reason, { lesson = null, step = null, beat = null, immediate = false } = {}) {
    const normReason = reason === "chapter" || reason === "midpoint" ? reason : "step";
    const resolvedLesson = lesson || activeGuidedLessons[guidedState.lessonIdx] || null;
    const resolvedStep = step || resolvedLesson?.steps?.[guidedState.stepIdx] || null;
    const resolvedBeat = beat || resolvedStep?.beats?.[Math.max(0, guidedState.beatIdx)] || resolvedStep?.beats?.[0] || null;
    const directive = resolvedBeat?.sceneDirective || null;

    // 1. Reclaim ALL manual user overrides, stray portal overrides, and detailed-sky toggles
    guidedState.userManualTapOverride = false;
    guidedState.manualPortalOverride = null;
    guidedState.detailedSkyView = false;
    guidedState.manualCollarSweepStartMs = 0;

    // 2. Clear stray user-clicked star/nebula/constellation focus & clear rim beacon unless beat activates one
    clearAllIsolation();
    const beatKeepsRimBeacon = Boolean(
      directive?.demoRimBeacon?.active &&
      Array.isArray(directive.demoRimBeacon.j2000Vec) &&
      directive.demoRimBeacon.j2000Vec.length >= 3
    );
    if (!beatKeepsRimBeacon) {
      engine.setHorizonPull?.(null);
      guidedState.activeRimBeacon = null;
    }

    // 3. Reclaim camera zoom/pan cleanly (force-clearing manual pinch/wheel zoom even if guidedCamera thought zoom === 1.0)
    zenithZoom = 1.0;
    zenithPanX = 0;
    zenithPanY = 0;
    guidedCamera.reset({ immediate: true });
    engine.setZoom?.(1.0);
    engine.setPan?.(0, 0);

    const camSpec = directive?.camera || resolvedBeat?.camera || null;
    const rawZoom = toFiniteNumberOrNull(camSpec?.zoom);
    const desiredZoom = normReason === "midpoint"
      ? (rawZoom !== null ? Math.max(1.0, Math.min(2.4, rawZoom)) : 1.0)
      : 1.0;
    if (desiredZoom > 1.02) {
      const uv = resolveGuidedCameraFocusUv(camSpec?.focus || "center", null);
      const effZoom = uv.maxSafeZoom != null ? Math.min(desiredZoom, uv.maxSafeZoom) : desiredZoom;
      guidedCamera.setApertureTarget({
        zoom: effZoom,
        u: uv.u,
        v: uv.v,
        durationSec: immediate ? 0 : (toFiniteNumberOrNull(camSpec?.easeSec) ?? 0.9),
        immediate: Boolean(immediate),
        easing: "quint",
      });
      if (immediate) {
        const camSt = guidedCamera.getState();
        engine.setZoom?.(camSt.zoom);
        engine.setPan?.(camSt.panX, camSt.panY);
        zenithZoom = camSt.zoom;
        zenithPanX = camSt.panX;
        zenithPanY = camSt.panY;
      }
    }

    // 4. Restore canonical veil, collar & diagram caches, aperture bounds & whisper cue
    const desiredVeil = directive?.clutterDim?.veilMode || getGuidedDesiredVeilMode(resolvedLesson);
    engine.setGuidedConstellationVeil?.(desiredVeil);
    guidedState.lastCollarKey = "";
    guidedState.lastDiagramKey = "";
    syncGuidedOrreryBounds();
    syncGuidedWhisperCue();

    // 5. Record deterministic checkpoint telemetry verified against engine.getApertureState()
    guidedState.checkpointCount += 1;
    guidedState.lastCheckpointReason = normReason;
    guidedState.activeBeatId = directive?.beatId
      || resolvedBeat?.beatId
      || `${resolvedStep?.clipId || "step"}_b${Math.max(0, guidedState.beatIdx)}`;
    stateBus.dispatch(ACTION_TYPES.SET_GUIDED_BEAT, {
      beatId: guidedState.activeBeatId,
      activeMode: "guided",
      activeWedges: validateTropicalWedgesForDemo(directive?.tropicalWedges || resolvedBeat?.stage?.tropicalWedges),
      caption: guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : "",
      truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    });
    return getGuidedCheckpointState();
  }

  function applyGuidedCameraForBeat(beat, { lstOverride = null, immediate = false, manual = false } = {}) {
    if (!isGuidedTourOpen || guidedState.detailedSkyView) return;
    const cam = beat?.sceneDirective?.camera || beat?.camera || { zoom: 1.0, focus: "center", easeSec: 1.2 };
    // Locked Outer Brass Rim + Smooth Internal Aperture Lens Zoom (1.0x -> 2.1x):
    // Outer brass rim & all 4 horizons remain 100% locked/unclipped via `lockedApertureCollarGroup`
    // while the starfield inside the circular aperture zooms smoothly with quintic S-curve easing!
    const rawZoom = toFiniteNumberOrNull(cam.zoom);
    const targetZoom = rawZoom !== null ? Math.max(1.0, Math.min(2.1, rawZoom)) : 1.0;
    const uv = targetZoom > 1.02
      ? resolveGuidedCameraFocusUv(cam.focus || "center", lstOverride)
      : { u: 0, v: 0, maxSafeZoom: null };
    const zoom = uv.maxSafeZoom != null ? Math.min(targetZoom, uv.maxSafeZoom) : targetZoom;
    guidedCamera.setApertureTarget({
      zoom,
      u: uv.u,
      v: uv.v,
      durationSec: toFiniteNumberOrNull(cam.easeSec) ?? 1.2,
      immediate: Boolean(immediate),
      easing: "quint",
      manual: Boolean(manual),
    });
    if (immediate) {
      const st = guidedCamera.getState();
      engine.setZoom?.(st.zoom);
      engine.setPan?.(st.panX, st.panY);
      zenithZoom = st.zoom;
      zenithPanX = st.panX;
      zenithPanY = st.panY;
    }
    stateBus.dispatch(ACTION_TYPES.SET_VIEW_TRANSFORM, {
      zoom,
      apertureZoom: zoom,
      panX: uv.u,
      panY: uv.v,
    });
  }

  /**
   * Collect automatic planet-colored emissive rim beacons for ANY active/spoken
   * planet in the current beat that sits below the local horizon (`enuZ <= 0.02`).
   */
  function collectAutoOffHorizonBeacons(beat, directive, freshPlanets = [], rdRes = null) {
    const out = [];
    const seen = new Set();
    const isLightPaper = activePresetId === "ARCHIVAL_SUN";
    const addCandidate = (bodyName, lonDeg, sign = "") => {
      if (!bodyName) return;
      const key = String(bodyName).toLowerCase();
      if (seen.has(key)) return;
      const safeLon = toFiniteNumberOrNull(lonDeg);
      if (safeLon === null) return;
      const pt = evalEclipticDiscUv(safeLon);
      if (pt && pt.enuZ <= 0.02) {
        seen.add(key);
        const resolvedSign = sign || ZODIAC_SIGNS[Math.floor(mod360(safeLon) / 30) % 12]?.name || "";
        out.push({
          bodyName,
          sign: resolvedSign,
          lonDeg: safeLon,
          clockDeg: pt.clockDeg,
          enuZ: Number(pt.enuZ.toFixed(3)),
          colorHex: resolvePlanetHex(bodyName, isLightPaper),
          glyph: PLANET_CANONICAL_GLYPHS[bodyName] || "\u25CE",
        });
      }
    };

    if (guidedState.activeRimBeacon?.active && guidedState.activeRimBeacon.bodyName) {
      const rb = guidedState.activeRimBeacon;
      const az = toFiniteNumberOrNull(rb.azimuthDeg);
      const clockDeg = az !== null ? mod360(360 - az) : 0;
      const key = String(rb.bodyName).toLowerCase();
      seen.add(key);
      out.push({
        bodyName: rb.bodyName,
        sign: "",
        clockDeg,
        enuZ: -0.25,
        colorHex: resolvePlanetHex(rb.bodyName, isLightPaper),
        glyph: PLANET_CANONICAL_GLYPHS[rb.bodyName] || "\u25CE",
      });
    }

    if (rdRes?.liveObj && Number.isFinite(rdRes.liveObj.eclLonDeg)) {
      addCandidate(rdRes.liveObj.name, rdRes.liveObj.eclLonDeg, rdRes.liveObj.zodiacSign || "");
    }
    const dirBeam = directive?.aspectBeam || null;
    if (dirBeam?.fromBody && toFiniteNumberOrNull(dirBeam.fromLonDeg) !== null) {
      addCandidate(dirBeam.fromBody, dirBeam.fromLonDeg, dirBeam.fromSign || "");
    }
    if (dirBeam?.toNatalBody && toFiniteNumberOrNull(dirBeam.toLonDeg) !== null) {
      addCandidate(dirBeam.toNatalBody, dirBeam.toLonDeg, dirBeam.toSign || "");
    }
    const focusName = directive?.spotlight?.focusedTransitName || beat?.stage?.focusPlanet || beat?.realDate?.liveBody || null;
    if (focusName) {
      const pObj = freshPlanets.find((b) => b.name === focusName && Number.isFinite(b.eclLonDeg));
      if (pObj) addCandidate(pObj.name, pObj.eclLonDeg, pObj.zodiacSign || "");
    }
    if (Array.isArray(beat?.stage?.elementPlacements)) {
      for (const ep of beat.stage.elementPlacements) {
        addCandidate(ep.name, ep.lonDeg, ep.sign || "");
      }
    }
    if (beat?.stage?.cusp?.body && toFiniteNumberOrNull(beat.stage.cusp.eclLonDeg) !== null) {
      addCandidate(beat.stage.cusp.body, beat.stage.cusp.eclLonDeg, beat.stage.cusp.sign || "");
    }
    // Angularly separate rim beacon labels (>= 26° spacing) so rim text never overlaps!
    const placedDegs = [];
    for (const item of out) {
      let lbl = mod360(item.clockDeg + (item.clockDeg > 180 ? 28 : -28));
      for (let pass = 0; pass < 6; pass++) {
        let bumped = false;
        for (const prev of placedDegs) {
          let diff = lbl - prev;
          if (diff > 180) diff -= 360;
          if (diff < -180) diff += 360;
          if (Math.abs(diff) < 26) {
            lbl = mod360(prev + (diff >= 0 ? 26 : -26));
            bumped = true;
          }
        }
        if (!bumped) break;
      }
      item.labelClockDeg = Number(lbl.toFixed(2));
      placedDegs.push(item.labelClockDeg);
    }
    return out;
  }

  /**
   * Sync the Right Archival Wing: Dynamic Chronometer Clock, Shirt-Style Natal Magic Square,
   * and Live Geometry Readout — called on every beat entry and continuously during playback!
   */
  function syncGuidedInstrumentWings(lesson, step, beat, frac = 0, { force = false } = {}) {
    if (!isGuidedTourOpen || guidedState.completed) return;
    const directive = beat?.sceneDirective || null;
    const st = beat?.stage || {};
    const cs = beat?.clockSpec || null;
    const isLightPaper = activePresetId === "ARCHIVAL_SUN";
    const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);

    // Canonical StoryEngine Frame Evaluation (beat-local progress + unified precession year across Clock, Collar & Tarot!)
    const prevBeat = guidedState.beatIdx > 0 ? (step?.beats?.[guidedState.beatIdx - 1] || null) : null;
    const bStartFrac = toFiniteNumberOrNull(beat?.atFrac) ?? 0;
    const nextBeatObj = step?.beats?.[guidedState.beatIdx + 1] || null;
    const bEndFrac = toFiniteNumberOrNull(nextBeatObj?.atFrac) ?? 1.0;
    const beatLocalFrac = Math.max(0, Math.min(1, (frac - bStartFrac) / Math.max(0.05, bEndFrac - bStartFrac)));
    const engineFrame = evaluateEngineFrame({
      beat,
      prevBeat,
      step,
      lesson,
      localFrac: beatLocalFrac,
      skyState: currentSkyState,
      natalChart,
      birthProfile,
      readingFor: guidedState.readingFor || "other",
      isLightPaper,
      precessionYearOverride: guidedState.precessionActive ? guidedState.precessionYear : null,
    });
    guidedState.lastEngineFrame = engineFrame;

    // 1. Dynamic Pathfindr Chronometer / Epoch Clock
    if (guidedInstrumentClockEl) {
      let clockState;
      if (guidedState.precessionActive || (cs && cs.mode === "precession")) {
        const yr = guidedState.precessionActive ? guidedState.precessionYear : (cs?.endYear ?? PRECESSION_END_YR);
        const y = Math.round(yr);
        const yrTxt = y <= 0 ? `${y === 0 ? 1 : Math.abs(y)} BCE` : `${y} CE`;
        const sweepT = guidedState.precessionActive
          ? Math.max(0, Math.min(1, (yr - PRECESSION_START_YR) / (PRECESSION_END_YR - PRECESSION_START_YR)))
          : engineFrame.clock.progressFrac;
        clockState = {
          mode: "precession",
          kicker: cs?.kicker || "EPOCH CHRONOMETER",
          dateLabel: guidedState.precessionActive ? yrTxt : (cs?.dateLabel || yrTxt),
          subLabel: guidedState.precessionActive
            ? `Drift ${(sweepT * 30.4).toFixed(1)}\u00b0 · 150 BCE \u2192 ${PRECESSION_END_YR} CE`
            : (cs?.subLabel || "26,000-yr axial wobble"),
          progressFrac: sweepT,
        };
      } else if (cs && cs.mode === "retrograde") {
        const rxDemo = engine.getSkyDemoState?.();
        const isStationDir = st.clampPhase === "station_dir" || engineFrame.retrograde.isStationDirect;
        const rxProg = toFiniteNumberOrNull(rxDemo?.progress) ?? engineFrame.retrograde.progress;
        const rxPhaseLbl = isStationDir
          ? "STATION DIRECT · FORWARD →"
          : (rxDemo?.phase === "retrograde" ? "← RETROGRADE LOOP (℞)" : engineFrame.retrograde.displaySubLabel);
        clockState = {
          mode: "retrograde",
          kicker: isStationDir ? "STATION DIRECT" : (cs.kicker || "RETROGRADE S-LOOP"),
          dateLabel: engineFrame.clock.dateLabel || cs.dateLabel || beat?.realDate?.dateLabel || "LIVE SKY",
          subLabel: rxPhaseLbl,
          progressFrac: rxProg,
        };
      } else {
        clockState = engineFrame.clock;
      }
      const cKey = `${clockState.mode}|${clockState.dateLabel}|${clockState.subLabel}|${Math.round((clockState.progressFrac || 0) * 24)}`;
      if (force || cKey !== guidedState.lastClockKey) {
        guidedState.lastClockKey = cKey;
        guidedInstrumentClockEl.innerHTML = renderInstrumentClockHtml(clockState);
        stateBus.dispatch(ACTION_TYPES.SET_CHRONOMETER, {
          mode: clockState.mode,
          isoUtc: engineFrame.epoch?.isoUtc || null,
          jdUtc: engineFrame.epoch?.jdUtc ?? null,
          dateIso: engineFrame.epoch?.dateIso || "",
          dateLabel: clockState.dateLabel || "",
          exactStamp: [clockState.dateLabel, clockState.subLabel].filter(Boolean).join(" · "),
          kicker: clockState.kicker || "",
          subLabel: clockState.subLabel || "",
          lstMode: engineFrame.epoch?.lstMode || "real_time",
          progressFrac: clockState.progressFrac ?? 0,
        });
      }
    }

    // 2. Live Geometry / Compass Equation Readout (strictly obeys `engineFrame.compass.visible` — ZERO "0° RETROGRADE"!)
    if (guidedGeometryReadoutEl) {
      const formulaTxt = beat?.formula || "";
      const showCompassHdr = Boolean(engineFrame.compass.visible && engineFrame.compass.angleDeg !== null && engineFrame.compass.aspectName);
      if (formulaTxt || showCompassHdr) {
        const gKicker = showCompassHdr
          ? `LIVE COMPASS · ${Math.round(engineFrame.compass.angleDeg)}\u00b0 ${String(engineFrame.compass.aspectName).toUpperCase()}`
          : (st.mode === "precession" ? "PRECESSION GEOMETRY" : (st.mode === "retrograde" ? "RETROGRADE GEOMETRY" : (st.mode === "cusp_gate" ? "CUSP THRESHOLD" : "ACTIVE MEASURE")));
        const gEq = formulaTxt || `${Math.round(engineFrame.compass.angleDeg)}\u00b0 ${engineFrame.compass.aspectName}`;
        const gKey = `${gKicker}|${gEq}`;
        guidedGeometryReadoutEl.hidden = false;
        if (force || gKey !== guidedState.lastGeomKey) {
          guidedState.lastGeomKey = gKey;
          guidedGeometryReadoutEl.textContent = "";
          const kEl = document.createElement("span");
          kEl.className = "geom-kicker";
          kEl.textContent = gKicker;
          const eEl = document.createElement("span");
          eEl.className = "geom-eq";
          eEl.textContent = gEq;
          guidedGeometryReadoutEl.append(kEl, eEl);
        }
      } else {
        guidedGeometryReadoutEl.hidden = true;
      }
    }

    // 3. Always-Accessible Archival Natal Magic Square (STRICT live vs natal sync via StoryEngine!)
    if (guidedMagicSquareHostEl && natalChart) {
      const activeBodies = engineFrame.magicSquare.activeBodies;
      const activeSigns = engineFrame.magicSquare.activeSigns;
      const activeElement = engineFrame.magicSquare.activeElement;

      const msqKey = `${guidedState.readingFor}|${birthProfile?.firstName || ""}|${isLightPaper}|${activeElement || ""}|${activeBodies.join(",")}|${activeSigns.join(",")}`;
      if (force || msqKey !== guidedState.lastMagicSquareKey) {
        guidedState.lastMagicSquareKey = msqKey;
        guidedMagicSquareHostEl.innerHTML = renderNatalMagicSquareHtml(natalChart, {
          activeBodies,
          activeSigns,
          activeElement,
          readingFor: guidedState.readingFor,
          ownerName: guidedState.activePersonalTour?.displayName || birthProfile?.firstName || "",
          timeUnknown: isNoon,
          isLightPaper,
        });
      }
    }

    // 4. Dynamic Right-Wing & Mobile Chalkboard Esoteric Tarot Plate (10-Theme Unified Simultaneous Diagram!)
    if (guidedTarotPlateEl || guidedMobileChalkboardPlateEl) {
      const tarotProg = guidedState.precessionActive
        ? engineFrame.precession.driftFrac
        : beatLocalFrac;
      const tarotSpec = engineFrame.esotericDiagram;
      const tKey = `${tarotSpec.kind}|${JSON.stringify(tarotSpec.data || {})}|${activePresetId}|${Math.round(tarotProg * 20)}`;
      if (force || tKey !== guidedState.lastTarotPlateKey) {
        guidedState.lastTarotPlateKey = tKey;
        const plateHtml = renderEsotericTarotPlateHtml(tarotSpec, {
          progressFrac: tarotProg,
          isLightPaper,
          presetId: activePresetId,
        });
        if (guidedTarotPlateEl) guidedTarotPlateEl.innerHTML = plateHtml;
        if (guidedMobileChalkboardPlateEl) guidedMobileChalkboardPlateEl.innerHTML = plateHtml;
      }
    }
  }

  function buildGuidedCollarCtx(lesson, step, beat, frac = 0) {
    const collarCfg = beat?.collar || {};
    const mode = collarCfg.mode || (
      lesson?.kind === "elements" ? "element_triad"
        : lesson?.kind === "precession" ? "precession_dial"
        : lesson?.kind === "aspect_tour" ? "aspect_vernier"
        : "dual_layer"
    );
    const camSt = guidedCamera.getState();
    const planets = currentSkyState?.planets || [];
    const portalActive = Boolean(guidedState.orreryOpen && guidedState.portalKind && guidedState.portalKind !== "off");

    // Helper: map any ecliptic longitude to exact 600×600 collar SVG coordinates synced 1:1 with live camera zoom & pan!
    const lonToSvgXY = (lonDeg) => {
      const pt = evalEclipticDiscUv(lonDeg);
      const panU = (camSt.panX || 0) / SHEET.discRM;
      const panV = (camSt.panY || 0) / SHEET.discRM;
      const z = camSt.zoom || 1.0;
      return {
        x: 300 + (pt.u - panU) * z * COLLAR_DISC_R,
        y: 300 - (pt.v - panV) * z * COLLAR_DISC_R,
        visible: pt.visible,
        clockDeg: pt.clockDeg,
      };
    };

    // Build crisp beginner-proof On-Sky Pinned Callouts for Module 1 (Steps 1–6) so ZERO node is ever mysterious!
    const pinnedCallouts = [];
    if (!portalActive && beat?.realDate) {
      const rd = beat.realDate;
      const liveObj = planets.find((b) => b.name === rd.liveBody && Number.isFinite(b.eclLonDeg));
      const natalLon = toFiniteNumberOrNull(rd.natalLon);
      if (rd.headline) {
        pinnedCallouts.push({
          x: 300,
          y: rd.headlineY ?? 116,
          title: rd.headline,
          sub: rd.subline || "",
          accent: rd.accent || "gold",
          fixedPos: true,
        });
      }
      if (natalLon !== null && rd.natalLabel) {
        const xyN = lonToSvgXY(natalLon);
        const dxN = xyN.x - 300, dyN = xyN.y - 300, dN = Math.hypot(dxN, dyN);
        const cxN = dN > 220 ? 300 + (dxN / dN) * 212 : xyN.x;
        const cyN = dN > 220 ? 300 + (dyN / dN) * 212 : xyN.y;
        pinnedCallouts.push({
          x: cxN,
          y: cyN,
          dy: rd.natalDy ?? 82,
          title: rd.natalLabel,
          sub: rd.natalSub || "Birth Sky (Frozen)",
          accent: "gold",
        });
      }
      if (liveObj && rd.liveLabel) {
        const xyL = lonToSvgXY(liveObj.eclLonDeg);
        const dxL = xyL.x - 300, dyL = xyL.y - 300, dL = Math.hypot(dxL, dyL);
        const cxL = dL > 220 ? 300 + (dxL / dL) * 212 : xyL.x;
        const cyL = dL > 220 ? 300 + (dyL / dL) * 212 : xyL.y;
        pinnedCallouts.push({
          x: cxL,
          y: cyL,
          dy: rd.liveDy ?? -74,
          title: rd.liveLabel,
          sub: rd.liveSub || rd.dateLabel || "",
          accent: "cyan",
        });
      }
    } else if (lesson?.kind === "formula" && !portalActive) {
      const sIdxNow = guidedState.stepIdx;
      const bIdxNow = Math.max(0, guidedState.beatIdx);
      const findP = (name) => planets.find((b) => b.name === name && Number.isFinite(b.eclLonDeg)) || null;
      if (sIdxNow === 0) {
        if (bIdxNow === 0) {
          const sunLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
          const sunDeg = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
          const sunSignTxt = natalChart?.sunSign?.name
            ? (sunDeg !== null ? `${Math.floor(sunDeg)}° ${natalChart.sunSign.name.toUpperCase()}` : natalChart.sunSign.name.toUpperCase())
            : "BIRTH SKY";
          const ownerTxt = String(birthProfile?.firstName || "YOUR CHART").toUpperCase();
          const xy = sunLon !== null ? lonToSvgXY(sunLon) : { x: 300, y: 210, visible: true };
          pinnedCallouts.push({
            x: xy.visible ? xy.x : 300,
            y: xy.visible ? xy.y : 210,
            title: `${ownerTxt} · ${sunSignTxt}`,
            sub: "Birth sky snapshot · Whole sky",
            accent: "gold",
            fixedPos: !xy.visible,
          });
        } else if (bIdxNow === 1) {
          const sunLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
          const xy = sunLon !== null ? lonToSvgXY(sunLon) : { x: 300, y: 220, visible: true };
          pinnedCallouts.push({
            x: xy.visible ? xy.x : 300,
            y: xy.visible ? xy.y : 220,
            title: "◆ GOLD DIAMOND · TRIGGER SPOT",
            sub: "Frozen birth sky snapshot",
            accent: "gold",
            fixedPos: !xy.visible,
          });
        } else {
          const liveP = findP("Saturn") || findP("Jupiter") || findP("Moon") || planets.find((b) => b.visible && b.name !== "Sun");
          const xy = liveP ? lonToSvgXY(liveP.eclLonDeg) : { x: 300, y: 340, visible: true };
          pinnedCallouts.push({
            x: xy.visible ? xy.x : 300,
            y: xy.visible ? xy.y : 340,
            title: "◎ BLUE RING · LIVE PLANET",
            sub: "Lights up gold spots when aligned",
            accent: "cyan",
            fixedPos: !xy.visible,
          });
        }
      } else if (sIdxNow === 1) {
        if (bIdxNow === 0) {
          pinnedCallouts.push({ x: 185, y: 175, title: "FIXED STARS", sub: "Like a clock face", accent: "ivory", fixedPos: true });
          const midLon = findP("Venus")?.eclLonDeg ?? 219;
          const xy = lonToSvgXY(midLon);
          pinnedCallouts.push({ x: xy.x, y: xy.y, dy: 52, title: "GOLDEN TRACK (ECLIPTIC)", sub: "Path of Sun, Moon & planets", accent: "gold" });
        } else if (bIdxNow === 1) {
          const sunP = findP("Sun");
          if (sunP) {
            const xy = lonToSvgXY(sunP.eclLonDeg);
            pinnedCallouts.push({ x: xy.x, y: xy.y, dx: 24, dy: 52, title: "SUN · CORE SELF", sub: "Your core identity", accent: "gold" });
          }
          const moonP = findP("Moon");
          if (moonP && moonP.visible) {
            const xyM = lonToSvgXY(moonP.eclLonDeg);
            pinnedCallouts.push({ x: xyM.x, y: xyM.y, dy: -48, title: "MOON · MOOD", sub: "Your daily feelings", accent: "cyan" });
          }
        } else if (bIdxNow === 2) {
          const p = findP("Mercury");
          if (p) {
            const xy = lonToSvgXY(p.eclLonDeg);
            pinnedCallouts.push({ x: xy.x, y: xy.y, dx: 28, dy: 56, title: "MERCURY · YOUR MIND", sub: "Thoughts & communication", accent: "cyan" });
          }
        } else if (bIdxNow === 3) {
          const p = findP("Venus");
          if (p) {
            const xy = lonToSvgXY(p.eclLonDeg);
            pinnedCallouts.push({ x: xy.x, y: xy.y, dy: -52, title: "VENUS · LOVE & MONEY", sub: "What you love & value", accent: "gold" });
          }
        } else {
          const p = findP("Jupiter");
          if (p) {
            const xy = lonToSvgXY(p.eclLonDeg);
            pinnedCallouts.push({ x: xy.x, y: xy.y, dy: -58, title: "◎ LIVE JUPITER TONIGHT", sub: "Blue ring = growth & luck", accent: "cyan" });
          }
        }
      } else if (sIdxNow === 2) {
        const signPair = resolveSignStylePair(natalChart, collarCfg, beat?.sceneDirective);
        if (bIdxNow === 0) {
          pinnedCallouts.push({ x: 300, y: 170, title: "PLANET = WHAT · SIGN = HOW", sub: "12 equal zodiac slices along the golden circle", accent: "gold", fixedPos: true });
        } else if (bIdxNow === 1) {
          const sunLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
          const sunDeg = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
          const xy = sunLon !== null ? lonToSvgXY(sunLon) : { x: 300, y: 220 };
          pinnedCallouts.push({
            x: xy.x,
            y: xy.y,
            dy: -58,
            title: `YOUR SUN · ${sunDeg !== null ? `${Math.floor(sunDeg)}° ` : ""}${signPair.primarySign.toUpperCase()}`,
            sub: CONSENSUS_SIGNS?.[signPair.primarySign]?.style || "Your core style",
            accent: "cyan",
          });
        } else {
          const cIdx = ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === signPair.contrastSign.toLowerCase());
          const cLon = cIdx >= 0 ? cIdx * 30 + 15 : 45;
          const xy = lonToSvgXY(cLon);
          pinnedCallouts.push({
            x: xy.x,
            y: xy.y,
            dy: -58,
            title: `SAME SUN · IN ${signPair.contrastSign.toUpperCase()}`,
            sub: CONSENSUS_SIGNS?.[signPair.contrastSign]?.style || "Contrasting sign style",
            accent: "gold",
          });
        }
      } else if (sIdxNow === 3) {
        const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);
        if (bIdxNow === 0) {
          pinnedCallouts.push({ x: 300, y: 178, title: "EARTH SPINS ALL DAY", sub: isNoon ? "Noon chart · Add birth time for houses" : "Your birth minute locks your exact horizon sky", accent: "gold", fixedPos: true });
        } else if (bIdxNow === 1) {
          const ascLon = isNoon ? null : toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg);
          const ascDeg = isNoon ? null : toFiniteNumberOrNull(natalChart?.risingSign?.degInSign);
          const xy = ascLon !== null ? lonToSvgXY(ascLon) : { x: 110, y: 270 };
          pinnedCallouts.push({
            x: xy.x,
            y: xy.y,
            dx: 64,
            dy: -36,
            title: isNoon
              ? "NOON CHART · BIRTH SKY"
              : `EAST HORIZON · ${ascDeg !== null ? `${Math.floor(ascDeg)}° ` : ""}${String(natalChart.risingSign.name || "").toUpperCase()} RISING`,
            sub: isNoon ? "Add birth time to unlock the Ascendant" : "Locked by your exact birth minute & place",
            accent: "cyan",
          });
        } else if (bIdxNow === 2) {
          pinnedCallouts.push({ x: 300, y: 175, title: isNoon ? "NOON CHART · SKY MAP" : "12 HOUSES · ROOMS OF LIFE", sub: isNoon ? "Sun, Moon & planets remain exact" : "Self · Home · Love · Career · Friends", accent: "gold", fixedPos: true });
        } else if (!isNoon) {
          const sunHouse = toFiniteNumberOrNull(natalChart?.sunSign?.house);
          pinnedCallouts.push({ x: 222, y: 136, title: sunHouse ? `◆ HOUSE ${Math.round(sunHouse)} · SUN PLACEMENT` : "◆ YOUR NATAL SUN HOUSE", sub: "Where your natal Sun lands", accent: "gold", fixedPos: true });
          pinnedCallouts.push({ x: 138, y: 312, title: `HOUSE 1 · SELF (${String(natalChart.risingSign.name || "").toUpperCase()})`, accent: "cyan", fixedPos: true });
          pinnedCallouts.push({ x: 462, y: 312, title: "HOUSE 7 · LOVE", accent: "gold", fixedPos: true });
          pinnedCallouts.push({ x: 300, y: 478, title: "HOUSE 4 · HOME", accent: "gold", fixedPos: true });
        }
      }
    } else if (!portalActive && beat?.pinnedCallouts && Array.isArray(beat.pinnedCallouts)) {
      for (const c of beat.pinnedCallouts) {
        pinnedCallouts.push(c);
      }
    }

    const directive = beat?.sceneDirective || null;
    const base = {
      mode,
      presetId: activePresetId,
      apertureZoom: camSt.zoom,
      badge: collarCfg.badge || "",
      portalActive,
      portalKind: guidedState.portalKind || "off",
      rxPhase: step?.rxPhase || "retrograde",
      pinnedCallouts,
      offHorizonBeacons: guidedState.autoOffHorizonBeacons,
      showZodiacWheelDivisions: Boolean(directive?.spotlight?.showZodiacWheelDivisions || collarCfg.showZodiacWheelDivisions),
      timeUnknown: Boolean(birthProfile?.timeUnknown),
    };

    if (mode === "dual_layer") {
      const phaseRaw = collarCfg.phase || (beat?.legendKey === "natal_diamond" || beat?.legendKey === "gold_diamond" ? "birth"
        : beat?.legendKey === "live_planet" || beat?.legendKey === "cyan_marker" ? "tonight"
        : beat?.legendKey === "beam" || beat?.legendKey === "angle" ? "beam" : "overview");
      const activeLayer = collarCfg.activeLayer
        || (phaseRaw === "intro" ? "none"
          : phaseRaw === "birth" ? "birth"
          : phaseRaw === "tonight" ? "live"
          : (phaseRaw === "beam" || phaseRaw === "active_beam") ? "transit"
          : "both");
      const showTransitPill = activeLayer === "transit";
      const hit = showTransitPill ? (guidedState.activeTransitHit || (currentDailyBrief?.highlights || []).find((h) => h.kind === "aspect")) : null;
      const rawHitOrb = toFiniteNumberOrNull(hit?.orbDeg);
      const hitOrb = rawHitOrb !== null ? Math.abs(rawHitOrb) : null;
      const hitPt = hit && Number.isFinite(hit.transitLonDeg) ? evalEclipticDiscUv(hit.transitLonDeg) : null;
      return {
        ...base,
        activeLayer,
        birthLabel: collarCfg.birthLabel || undefined,
        liveLabel: collarCfg.liveLabel || undefined,
        orbDeg: showTransitPill ? hitOrb : null,
        transitBadge: showTransitPill
          ? (hit && hitOrb != null
              ? `${(hit.transitBodyName || "TRANSIT").toUpperCase()} ${String(hit.aspectName || "").toUpperCase()} · ${hitOrb.toFixed(1)}° ORB`
              : (hitOrb != null ? `LIVE TRANSIT · ${hitOrb.toFixed(1)}° ORB` : "LIVE TRANSIT · ACTIVE BEAM"))
          : "",
        transitAngleDeg: hitPt ? hitPt.clockDeg : 90,
      };
    }

    if (mode === "degree_tracker") {
      const explicitSign = (collarCfg.signName ?? collarCfg.activeSign) || null;
      const explicitBody = collarCfg.activeBody !== undefined
        ? collarCfg.activeBody
        : (["Mercury", "Venus", "Jupiter", "Saturn", "Moon"].includes(beat?.legendKey) ? beat.legendKey : null);
      if (!explicitBody && !explicitSign) {
        return {
          ...base,
          bodyName: "",
          activeBody: "",
          signName: "",
          badge: collarCfg.badge || "FIXED STARS · MOVING PLANETS",
        };
      }
      const targetBody = explicitBody || "Mercury";
      const bodyObj = planets.find((b) => b.name === targetBody && Number.isFinite(b.eclLonDeg))
        || planets.find((b) => b.visible && b.name !== "Sun" && Number.isFinite(b.eclLonDeg))
        || null;
      const demoSignIdx = explicitSign
        ? ZODIAC_SIGNS.findIndex((z) => z.name.toLowerCase() === explicitSign.toLowerCase())
        : -1;
      const collarDegEcl = toFiniteNumberOrNull(collarCfg.eclLonDeg ?? collarCfg.lonDeg ?? collarCfg.degEcl);
      const lonDeg = collarDegEcl !== null
        ? mod360(collarDegEcl)
        : (demoSignIdx >= 0
            ? (demoSignIdx * 30 + (collarCfg.degInSign ?? 15))
            : (bodyObj ? mod360(bodyObj.eclLonDeg) : 75));
      const sIdx = Math.floor(mod360(lonDeg) / 30) % 12;
      const signName = (collarDegEcl !== null ? ZODIAC_SIGNS[sIdx]?.name : null) || explicitSign || ZODIAC_SIGNS[sIdx]?.name || "Aries";
      const degInSign = Math.round(mod360(lonDeg) % 30);
      const pt = evalEclipticDiscUv(lonDeg);
      const isExampleSign = demoSignIdx >= 0;
      const signPair = resolveSignStylePair(natalChart, collarCfg, directive);
      const matchedConsensus = CONSENSUS_SIGNS?.[signName] || null;
      const defaultStyle = isExampleSign
        ? String(matchedConsensus?.styleTag || matchedConsensus?.style || "").toUpperCase()
        : "";
      const isStationDirBeat = beat?.stage?.clampPhase === "station_dir" || collarCfg.rxPhase === "station_dir";
      const isRetro = isStationDirBeat
        ? false
        : (collarCfg.isRetrograde != null
            ? Boolean(collarCfg.isRetrograde)
            : (collarCfg.motionDir ? String(collarCfg.motionDir).toLowerCase() === "retrograde" : Boolean(bodyObj?.isRetrograde)));
      const roleTag = collarCfg.driveLabel || (targetBody === "Sun" ? "CORE SELF" : targetBody === "Moon" ? "FEELINGS" : targetBody === "Mercury" ? "MIND" : targetBody === "Venus" ? "VALUE" : targetBody === "Mars" ? "ACTION" : "GROWTH");
      const isContrastAccent = isExampleSign && signName.toLowerCase() === signPair.contrastSign.toLowerCase();
      return {
        ...base,
        pointerAngleDeg: pt.clockDeg,
        eclLonDeg: Math.round(lonDeg),
        degInSign,
        signName,
        bodyName: targetBody,
        isRetrograde: isRetro,
        motionDir: isRetro ? "retrograde" : "prograde",
        accent: collarCfg.accent || (isContrastAccent ? "gold" : "cyan"),
        driveLabel: roleTag,
        styleLabel: collarCfg.styleLabel || defaultStyle,
        driveModifier: collarCfg.driveModifier || (defaultStyle ? `${targetBody.toUpperCase()} (${roleTag}) × ${signName.toUpperCase()} (${defaultStyle})` : ""),
      };
    }

    if (mode === "houses_dial") {
      const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);
      const ascLon = isNoon ? null : toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg);
      const mcLonDeg = isNoon ? null : toFiniteNumberOrNull(natalChart?.mcSign?.eclLonDeg);
      const mcHouse = isNoon ? null : (natalChart?.mcSign?.house ?? null);
      const icHouse = isNoon ? null : (natalChart?.icSign?.house ?? null);
      const ascPt = ascLon !== null ? evalEclipticDiscUv(ascLon) : { clockDeg: 270 };
      const latDeg = toFiniteNumberOrNull(collarCfg.latDeg)
        ?? toFiniteNumberOrNull(birthProfile?.latDeg)
        ?? toFiniteNumberOrNull(localProfile?.latDeg)
        ?? 20.8;
      const directiveHouse = toFiniteNumberOrNull(directive?.spotlight?.activeHouse);
      const activeHouse = isNoon
        ? null
        : (directiveHouse !== null
            ? Math.round(directiveHouse)
            : (guidedState.activeHouseHighlight != null
                ? guidedState.activeHouseHighlight
                : (collarCfg.activeHouse ?? (beat?.legendKey === "asc" ? 1 : beat?.legendKey === "ic" ? (natalChart?.icSign?.house ?? 4) : beat?.legendKey === "dsc" ? 7 : beat?.legendKey === "mc" ? (natalChart?.mcSign?.house ?? 10) : null))));
      return {
        ...base,
        ascAngleDeg: ascPt.clockDeg,
        ascLonDeg: ascLon,
        mcLonDeg,
        mcHouse,
        icHouse,
        natalChart,
        latDeg,
        activeHouse,
        houseHighlightBodies: isNoon ? [] : (Array.isArray(directive?.spotlight?.houseHighlightBodies) ? directive.spotlight.houseHighlightBodies : []),
        rotating: Boolean(collarCfg.rotating),
        risingSign: isNoon ? "" : (natalChart?.risingSign?.name || ""),
        timeUnknown: isNoon,
      };
    }

    if (mode === "aspect_vernier") {
      const spec = activeDemo?.lastSpec || {};
      const angleDeg = beat?.aspectAngle ?? collarCfg.angleDeg ?? step?.aspectAngle ?? spec.angleDeg ?? 60;
      const aspectName = beat?.aspectName ?? collarCfg.aspectName ?? step?.aspectName ?? spec.aspectName ?? "Sextile";
      const lonA = Number.isFinite(spec.lonADeg) ? spec.lonADeg : getVisibleEclipticAnchorDeg();
      const lonB = Number.isFinite(spec.lonBDeg) ? spec.lonBDeg : mod360(lonA + angleDeg);
      const ptA = evalEclipticDiscUv(lonA);
      const ptB = evalEclipticDiscUv(lonB);
      const beatStart = beat?.atFrac != null ? beat.atFrac * getCurrentStepDuration() : (beat?.estSec ?? 0);
      let sweepFrac;
      if (guidedState.manualCollarSweepStartMs > 0) {
        const manSec = (performance.now() - guidedState.manualCollarSweepStartMs) / 1000.0;
        sweepFrac = Math.max(0.06, Math.min(1.0, manSec / 1.4));
        if (manSec >= 1.55) guidedState.manualCollarSweepStartMs = 0;
      } else {
        const localSec = Math.max(0, guidedState.stepElapsedSec - beatStart);
        sweepFrac = guidedState.playing ? Math.max(0.12, Math.min(1.0, localSec / 1.6)) : 1.0;
      }
      // Sync startAngleDeg to 0° (12 o'clock) when Module 1 progressive Sky Compass is open,
      // 315° (10:30) for Lesson III Conjunction portal, or exact live sky azimuth otherwise!
      const isHingePortal = portalActive && guidedState.portalKind === "aspect_hinge";
      const isBasicsCompass = isHingePortal && Boolean(beat?.portal?.storyStage);
      const startDeg = isBasicsCompass ? 0 : (isHingePortal ? 315 : ptA.clockDeg);
      const endDeg = isHingePortal ? null : ptB.clockDeg;
      return {
        ...base,
        offHorizonBeacons: guidedState.autoOffHorizonBeacons,
        angleDeg,
        aspectName,
        startAngleDeg: startDeg,
        endAngleDeg: endDeg,
        sweepFrac,
        divisor: angleDeg > 0 ? Math.round(360 / angleDeg) : 0,
      };
    }

    if (mode === "pace_compare") {
      const moonObj = planets.find((b) => b.name === "Moon" && Number.isFinite(b.eclLonDeg));
      const jupObj = planets.find((b) => b.name === "Jupiter" && Number.isFinite(b.eclLonDeg));
      const satObj = planets.find((b) => b.name === "Saturn" && Number.isFinite(b.eclLonDeg));
      const moonPt = moonObj ? evalEclipticDiscUv(moonObj.eclLonDeg) : { clockDeg: 325, visible: true };
      const jupPt = jupObj ? evalEclipticDiscUv(jupObj.eclLonDeg) : { clockDeg: 42, visible: true };
      const satPt = satObj ? evalEclipticDiscUv(satObj.eclLonDeg) : { clockDeg: 138, visible: true };
      const activeFocus = collarCfg.activeBody === "Moon" ? "moon"
        : collarCfg.activeBody === "Jupiter_Saturn" ? "outer" : "both";
      return {
        ...base,
        activeFocus,
        moonAngleDeg: moonPt.clockDeg,
        moonFrac: guidedState.lastMoonFrac ?? Math.min(1, Math.max(0, (frac - 0.19) / 0.40)),
        jupiterAngleDeg: jupPt.clockDeg,
        jupiterVisible: jupPt.visible,
        saturnAngleDeg: satPt.clockDeg,
        saturnVisible: satPt.visible,
      };
    }

    if (mode === "precession_dial") {
      const precPhase = collarCfg.phase || step?.precessionPhase || "time_travel";
      const sweepT = guidedState.precessionActive
        ? Math.max(0, Math.min(1, (guidedState.precessionYear - PRECESSION_START_YR) / (PRECESSION_END_YR - PRECESSION_START_YR)))
        : (precPhase === "equinox" ? 0.0 : 1.0);
      const equinoxPt = evalEclipticDiscUv(0);
      const dynamicDriftDeg = Number((30.4 * sweepT).toFixed(2));
      return {
        ...base,
        offHorizonBeacons: guidedState.autoOffHorizonBeacons,
        year: guidedState.precessionActive ? guidedState.precessionYear : (collarCfg.year ?? collarCfg.epochYear ?? PRECESSION_END_YR),
        driftDeg: (precPhase === "time_travel" || guidedState.precessionActive) ? dynamicDriftDeg : (collarCfg.driftDeg ?? dynamicDriftDeg),
        driftFrac: sweepT,
        equinoxAngleDeg: equinoxPt.clockDeg,
        phase: precPhase,
      };
    }

    if (mode === "element_triad") {
      const signIndices = collarCfg.signIndices || step?.signIndices || [0, 4, 8];
      const signs = signIndices.map((si) => {
        const pt = evalEclipticDiscUv(si * 30 + 15);
        return {
          name: ZODIAC_SIGNS[si]?.name || "",
          lonDeg: si * 30,
          angleDeg: pt.clockDeg,
        };
      });
      return {
        ...base,
        offHorizonBeacons: guidedState.autoOffHorizonBeacons,
        element: collarCfg.element || step?.element || "Fire",
        signs,
        signAnglesDeg: signs.map((s) => s.angleDeg),
        activeSign: collarCfg.activeSign || beat?.legendKey || null,
      };
    }

    return {
      ...base,
      offHorizonBeacons: guidedState.autoOffHorizonBeacons,
    };
  }

  function syncGuidedCollar(lesson, step, beat, frac = 0, { force = false } = {}) {
    if (!guidedCollarPortalEl || !guidedCollarHostEl) return;
    if (!isGuidedTourOpen || guidedState.detailedSkyView || guidedState.completed) {
      setGuidedCollarVisible(false);
      return;
    }
    const nowMs = performance.now();
    if (!force && (nowMs - guidedState.lastCollarUpdateMs) < 90) return;
    const ctx = buildGuidedCollarCtx(lesson, step, beat, frac);
    const quantKey = JSON.stringify([
      ctx.mode,
      ctx.presetId,
      Boolean(ctx.portalActive),
      ctx.portalKind || "",
      Math.round((ctx.apertureZoom || 1) * 20),
      ctx.activeLayer || "",
      ctx.transitBadge || "",
      ctx.bodyName || "",
      ctx.signName || "",
      ctx.driveModifier || "",
      ctx.eclLonDeg ?? "",
      ctx.activeHouse ?? "",
      toFiniteNumberOrNull(ctx.ascAngleDeg) !== null ? Math.round(ctx.ascAngleDeg / 2) : "",
      toFiniteNumberOrNull(ctx.latDeg) !== null ? Math.round(ctx.latDeg * 10) : "",
      ctx.angleDeg ?? "",
      Math.round((toFiniteNumberOrNull(ctx.sweepFrac) ?? 1) * 24),
      ctx.activeFocus || "",
      toFiniteNumberOrNull(ctx.pointerAngleDeg) !== null ? Math.round(ctx.pointerAngleDeg / 2) : "",
      toFiniteNumberOrNull(ctx.jupiterAngleDeg) !== null ? Math.round(ctx.jupiterAngleDeg / 2) : "",
      toFiniteNumberOrNull(ctx.saturnAngleDeg) !== null ? Math.round(ctx.saturnAngleDeg / 2) : "",
      ctx.year ?? "",
      ctx.activeSign || "",
      Boolean(ctx.rotating),
      Boolean(ctx.showZodiacWheelDivisions),
      Boolean(ctx.timeUnknown),
      ctx.rxPhase || "",
      (ctx.offHorizonBeacons || []).map((b) => `${b.bodyName}:${Math.round(b.clockDeg || 0)}`).join("|"),
      (ctx.pinnedCallouts || []).map((c) => `${c.title}:${Math.round(c.x / 3)}:${Math.round(c.y / 3)}`).join("|"),
    ]);
    setGuidedCollarVisible(true);
    if (!force && quantKey === guidedState.lastCollarKey) return;
    guidedState.lastCollarKey = quantKey;
    guidedState.lastCollarMode = ctx.mode;
    guidedState.lastCollarUpdateMs = nowMs;
    guidedCollarHostEl.innerHTML = renderExteriorInstrumentCollar(ctx);
    stateBus.markSurfaceSynced("outerCollar", {
      mode: ctx.mode || null,
      activeSign: ctx.signName || ctx.activeSign || null,
      activeBody: ctx.bodyName || null,
      activeHouse: ctx.timeUnknown ? null : toFiniteNumberOrNull(ctx.activeHouse),
    });
  }

  function pulseCollarAndEl(sourceEl) {
    if (guidedCollarPortalEl) {
      guidedCollarPortalEl.classList.remove("is-pulsing");
      void guidedCollarPortalEl.offsetWidth;
      guidedCollarPortalEl.classList.add("is-pulsing");
    }
    if (sourceEl) {
      sourceEl.classList.remove("is-retriggered");
      void sourceEl.offsetWidth;
      sourceEl.classList.add("is-retriggered");
    }
  }

  function getGuidedDesiredVeilMode(lesson = null) {
    if (!isGuidedTourOpen || guidedState.detailedSkyView) return "off";
    const l = lesson || activeGuidedLessons[guidedState.lessonIdx];
    return l?.kind === "elements" ? "zodiac_belt" : "spotlight";
  }

  const IOS_SILENT_WAV_DATA_URI =
    "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
  let iosGuidedAudioPrimed = false;

  function ensureGuidedAudio() {
    if (!guidedAudio && typeof Audio !== "undefined") {
      guidedAudio = new Audio();
      guidedAudio.preload = "auto";
      if (isNativeIOS()) {
        guidedAudio.playsInline = true;
        guidedAudio.setAttribute?.("playsinline", "");
      }
    }
    if (!guidedPreloadAudio && typeof Audio !== "undefined") {
      guidedPreloadAudio = new Audio();
      guidedPreloadAudio.preload = "auto";
      if (isNativeIOS()) {
        guidedPreloadAudio.playsInline = true;
        guidedPreloadAudio.setAttribute?.("playsinline", "");
      }
    }
    return guidedAudio;
  }

  function primeGuidedAudioForIOS() {
    if (!isNativeIOS() || iosGuidedAudioPrimed) return;
    const audioEl = ensureGuidedAudio();
    if (!audioEl) return;
    iosGuidedAudioPrimed = true;
    try {
      const prevSrc = audioEl.src;
      if (!prevSrc) {
        audioEl.src = IOS_SILENT_WAV_DATA_URI;
        const p = audioEl.play();
        if (p && typeof p.then === "function") {
          p.then(() => {
            try { audioEl.pause(); audioEl.currentTime = 0; } catch {}
          }).catch(() => { iosGuidedAudioPrimed = false; });
        }
      }
    } catch {
      iosGuidedAudioPrimed = false;
    }
  }

  function ensureGuidedMusic() {
    if (!guidedMusicAudio && typeof Audio !== "undefined") {
      guidedMusicAudio = new Audio("./assets/audio/guide/ambient_yoga.mp3");
      guidedMusicAudio.loop = true;
      guidedMusicAudio.preload = "auto";
      guidedMusicAudio.volume = 0.0;
      if (isNativeIOS()) {
        guidedMusicAudio.playsInline = true;
        guidedMusicAudio.setAttribute?.("playsinline", "");
      }
    }
    return guidedMusicAudio;
  }

  function startGuidedMusicIfEnabled() {
    if (!isGuidedTourOpen || !guidedState.musicEnabled || isBrowserAudioInactive()) return;
    // On iOS WebKit, HTMLMediaElement.volume is read-only 1.0, so pause background music while Leda voice is active to avoid blasting over narration.
    if (isNativeIOS() && guidedState.voiceEnabled) return;
    const m = ensureGuidedMusic();
    if (!m) return;
    if (m.paused) {
      const playToken = ++guidedMusicPlayToken;
      const p = m.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (!isGuidedTourOpen || !guidedState.musicEnabled || isBrowserAudioInactive()) {
            stopGuidedMusic();
            return;
          }
          if (playToken !== guidedMusicPlayToken) return;
        }).catch(() => {});
      }
    }
  }

  function stopGuidedMusic() {
    guidedMusicPlayToken++;
    if (!guidedMusicAudio) {
      guidedMusicCurVol = 0.0;
      return;
    }
    try {
      guidedMusicAudio.pause();
      guidedMusicAudio.volume = 0.0;
    } catch {}
    guidedMusicCurVol = 0.0;
  }

  function updateGuidedMusicGain(dtSec) {
    if (!guidedMusicAudio) return;
    if (isBrowserAudioInactive()) {
      if (!guidedMusicAudio.paused || guidedMusicCurVol > 0) {
        stopGuidedMusic();
      }
      return;
    }
    const active = isGuidedTourOpen && guidedState.musicEnabled && !isBrowserAudioInactive();
    const isSpeaking = Boolean(
      active && (guidedState.playing || guidedState.completed) && guidedState.voiceEnabled && guidedAudio && !guidedAudio.paused
    );
    // On iOS WebKit, HTMLMediaElement.volume is read-only (1.0); pause ambient music during voice playback so Leda stays clear.
    if (isNativeIOS() && (isSpeaking || (active && guidedState.voiceEnabled))) {
      if (!guidedMusicAudio.paused) {
        try { guidedMusicAudio.pause(); } catch {}
      }
      guidedMusicCurVol = 0.0;
      return;
    }
    const targetVol = !active ? 0.0 : (isSpeaking ? 0.055 : 0.145);
    const alpha = 1.0 - Math.exp(-3.0 * Math.max(0.005, dtSec));
    guidedMusicCurVol += (targetVol - guidedMusicCurVol) * alpha;
    try {
      guidedMusicAudio.volume = Math.max(0, Math.min(1, guidedMusicCurVol));
      if (!active && guidedMusicCurVol < 0.002 && !guidedMusicAudio.paused) {
        guidedMusicAudio.pause();
      }
    } catch {}
  }

  function getGuidedClipUrl(lessonIdx, stepIdx) {
    const lesson = activeGuidedLessons[lessonIdx];
    const step = lesson?.steps?.[stepIdx];
    if (!step) return null;
    if (step.audioSource?.kind === "none") return null;
    if (step.audioSource?.kind === "on_demand_tts") {
      const key = getStepAudioMemoryKey(step);
      const resolved = key ? guidedResolvedAudioUrls.get(key) : null;
      if (resolved && (!resolved.expiresAt || Date.parse(resolved.expiresAt) - Date.now() > 300000)) {
        return resolved.audioUrl;
      }
      return step.audioSource.audioUrl || null;
    }
    // Legacy static owner-PII MP3 clips are purged; fall back cleanly to live Leda TTS / captioned mode.
    return null;
  }

  function clearGuidedTimers() {
    if (guidedState.timerId) {
      clearTimeout(guidedState.timerId);
      guidedState.timerId = null;
    }
    if (guidedState.safetyTimerId) {
      clearTimeout(guidedState.safetyTimerId);
      guidedState.safetyTimerId = null;
    }
  }

  function stopGuidedSpeech({ resetTime = true } = {}) {
    guidedState.speechToken++;
    guidedState.loadingAudio = false;
    clearGuidedTimers();
    if (guidedAudioCleanup) {
      try { guidedAudioCleanup(); } catch {}
      guidedAudioCleanup = null;
    }
    if (guidedAudio) {
      try {
        guidedAudio.onended = null;
        guidedAudio.onerror = null;
        guidedAudio.onloadedmetadata = null;
        guidedAudio.oncanplay = null;
        guidedAudio.oncanplaythrough = null;
        guidedAudio.pause();
        if (resetTime && guidedAudio.readyState >= 1) {
          guidedAudio.currentTime = 0;
        }
      } catch {}
    }
    if (resetTime) guidedPendingSeekSec = null;
  }

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, "0")}`;
  }

  function getCurrentStepDuration() {
    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    const step = lesson?.steps?.[guidedState.stepIdx];
    const expectedUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
    if (
      guidedAudio &&
      expectedUrl &&
      guidedLoadedClipUrl === expectedUrl &&
      Number.isFinite(guidedAudio.duration) &&
      guidedAudio.duration > 1.0
    ) {
      return guidedAudio.duration;
    }
    return step?.estSec || guidedState.stepDurationSec || 15.0;
  }

  function syncGuidedScrubberUi(curSec, durSec) {
    const dur = Math.max(1.0, Number(durSec) || 15.0);
    const cur = Math.max(0.0, Math.min(dur, Number(curSec) || 0.0));
    const pct = (cur / dur) * 100.0;
    if (guidedScrubberFillEl) guidedScrubberFillEl.style.width = `${pct.toFixed(2)}%`;
    if (guidedScrubberThumbEl) guidedScrubberThumbEl.style.left = `${pct.toFixed(2)}%`;
    if (guidedScrubberEl && !guidedState.isScrubbing) {
      guidedScrubberEl.value = String(Math.round(pct * 10));
    }
    if (guidedTimeCurEl) guidedTimeCurEl.textContent = formatMmSs(cur);
    if (guidedTimeDurEl) guidedTimeDurEl.textContent = formatMmSs(dur);
  }

  function syncGuidedWhisperCue() {
    if (!guidedWhisperCueEl) return;
    if (guidedState.detailedSkyView) {
      guidedWhisperCueEl.textContent = "Full starfield · Tap circle to refocus";
      guidedWhisperCueEl.classList.add("is-detailed");
    } else {
      guidedWhisperCueEl.textContent = "Tap outside the circle for full starfield";
      guidedWhisperCueEl.classList.remove("is-detailed");
    }
  }

  function syncGuidedVoiceUi() {
    const supported = typeof Audio !== "undefined";
    if (btnGuidedVoice) {
      btnGuidedVoice.classList.toggle("is-active", guidedState.voiceEnabled && supported);
      btnGuidedVoice.setAttribute("aria-pressed", String(guidedState.voiceEnabled && supported));
    }
    if (guidedVoiceLabel) {
      guidedVoiceLabel.textContent = !supported ? "Text Only" : (guidedState.voiceEnabled ? "Voice On" : "Muted");
    }
    if (guidedVoiceWaves) {
      guidedVoiceWaves.style.opacity = guidedState.voiceEnabled && supported ? "1" : "0.18";
    }
    if (btnGuidedMusic) {
      btnGuidedMusic.classList.toggle("is-active", guidedState.musicEnabled && supported);
      btnGuidedMusic.setAttribute("aria-pressed", String(guidedState.musicEnabled && supported));
    }
    if (guidedMusicLabel) {
      guidedMusicLabel.textContent = guidedState.musicEnabled ? "Music On" : "Music Off";
    }
    if (btnGuidedPlay) {
      btnGuidedPlay.classList.toggle("is-active", guidedState.playing);
      btnGuidedPlay.setAttribute("aria-pressed", String(guidedState.playing));
      btnGuidedPlay.textContent = guidedState.playing ? "Pause" : "Play";
    }
    if (btnGuidedPrev) {
      const isFirstStep = guidedState.lessonIdx === 0 && guidedState.stepIdx === 0 && !guidedState.completed;
      btnGuidedPrev.disabled = isFirstStep;
      btnGuidedPrev.setAttribute("aria-disabled", String(isFirstStep));
    }
    if (guidedPaceLabel) {
      const r = guidedState.paceRate || 1.0;
      guidedPaceLabel.textContent = `${r === 1 ? "1" : r}\u00d7 Pace`;
    }
    if (btnGuidedPace) {
      btnGuidedPace.classList.toggle("is-active", (guidedState.paceRate || 1.0) !== 1.0);
    }
    syncGuidedWhisperCue();
  }

  // ---------------------------------------------------------------------------
  // Optimal Sky Rotation Solver (Astronomy Researcher 4-case exact LST solver)
  // ---------------------------------------------------------------------------
  function eclipticLonToEqOfDate(lonDeg, oblDeg = resolveActiveObliquityDeg()) {
    const lam = (mod360(lonDeg) * Math.PI) / 180;
    const eps = (oblDeg * Math.PI) / 180;
    const sl = Math.sin(lam);
    const cl = Math.cos(lam);
    const raRad = Math.atan2(sl * Math.cos(eps), cl);
    const decRad = Math.asin(Math.max(-1, Math.min(1, sl * Math.sin(eps))));
    return { raDeg: mod360((raRad * 180) / Math.PI), decRad };
  }

  function computeOptimalLstForTargets(lonsDeg, opts = {}) {
    const { isOpposition = false, isTriad = false } = opts;
    if (!Array.isArray(lonsDeg) || !lonsDeg.length) return null;
    const latDeg = localProfile?.latDeg ?? 20.8;
    const phi = (latDeg * Math.PI) / 180;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const oblDeg = resolveActiveObliquityDeg();
    const eqs = lonsDeg.map((l) => eclipticLonToEqOfDate(l, oblDeg));

    const evalPoint = (eq, lstDeg) => {
      const ha = ((lstDeg - eq.raDeg) * Math.PI) / 180;
      const sinD = Math.sin(eq.decRad);
      const cosD = Math.cos(eq.decRad);
      const enuZ = sinP * sinD + cosP * cosD * Math.cos(ha);
      const u = (-cosD * Math.sin(-ha)) / (1.0 + Math.max(0.0, enuZ));
      return { enuZ, u };
    };

    // Case 1: Eastern Horizon Rising (Ascendant!) — must run BEFORE single-target upper culmination!
    if (opts.risingOnEast && eqs.length >= 1) {
      const eq1 = eqs[0];
      const arg = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(eq1.decRad)));
      const dHa = (Math.acos(arg) * 180) / Math.PI;
      // Rising on East horizon corresponds to hour angle HA = -dHa => LST = RA - dHa
      return mod360(eq1.raDeg - dHa);
    }

    // Case 2: Single target / 30° bracket -> exact upper culmination
    if (eqs.length === 1) {
      return eqs[0].raDeg;
    }

    // Case 3: 180° Opposition -> place both endpoints cleanly on E/W horizon with overhead arc
    if (isOpposition) {
      const eq1 = eqs[0];
      const arg = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(eq1.decRad)));
      const dHa = (Math.acos(arg) * 180) / Math.PI;
      const cand1 = mod360(eq1.raDeg + dHa);
      const cand2 = mod360(eq1.raDeg - dHa);
      const midPlus = eclipticLonToEqOfDate(lonsDeg[0] + 90, oblDeg);
      const midMinus = eclipticLonToEqOfDate(lonsDeg[0] - 90, oblDeg);
      const peak1 = Math.max(evalPoint(midPlus, cand1).enuZ, evalPoint(midMinus, cand1).enuZ);
      const peak2 = Math.max(evalPoint(midPlus, cand2).enuZ, evalPoint(midMinus, cand2).enuZ);
      return peak1 >= peak2 ? cand1 : cand2;
    }

    // Case 3 & 4: 2 targets (< 175°) or 3-target Elemental Triad -> 360x1° scan (< 0.05ms)
    // Include Tropical Latitude Pole Guard (+0.12 * |poleEnuZ|) so the 3D Brass Compass Ecliptic Pole hinge stays comfortably on-disc!
    const epsRad = (oblDeg * Math.PI) / 180;
    const poleDecRad = Math.PI * 0.5 - epsRad;
    const poleRaDeg = 270.0;
    const evalPoleAbsZ = (lstDeg) => {
      const ha = ((lstDeg - poleRaDeg) * Math.PI) / 180;
      return Math.abs(sinP * Math.sin(poleDecRad) + cosP * Math.cos(poleDecRad) * Math.cos(ha));
    };
    let bestL = eqs[0].raDeg;
    let bestScore = -1e9;
    for (let L = 0; L < 360; L += 1) {
      const vals = eqs.map((eq) => evalPoint(eq, L));
      let score;
      if (isTriad && vals.length >= 3) {
        const sorted = [...vals].sort((a, b) => b.enuZ - a.enuZ);
        const uMid = 0.5 * (sorted[0].u + sorted[1].u);
        score = 0.75 * sorted[1].enuZ + 0.25 * sorted[0].enuZ - 0.10 * Math.abs(uMid);
      } else {
        const minZ = Math.min(...vals.map((v) => v.enuZ));
        const avgZ = vals.reduce((s, v) => s + v.enuZ, 0) / vals.length;
        const avgU = vals.reduce((s, v) => s + v.u, 0) / vals.length;
        // Apply Ecliptic Pole Guard ONLY for aspect-compass framing (never penalize wide planetary pairs like Jupiter+Saturn!)
        const poleGuard = opts.requirePoleVisible
          ? (() => { const pZ = evalPoleAbsZ(L); return pZ >= 0.22 ? 0.30 * pZ : -4.0 * (0.22 - pZ); })()
          : 0.0;
        score = minZ + 0.25 * avgZ - 0.10 * Math.abs(avgU) + poleGuard;
      }
      if (score > bestScore) {
        bestScore = score;
        bestL = L;
      }
    }
    return bestL;
  }

  function setGuidedSkyTargetLons(lonsDeg, opts = {}) {
    if (!isGuidedTourOpen || activeMode !== "local" || isMultiDayMode()) return null;
    const lstStar = computeOptimalLstForTargets(lonsDeg, opts);
    if (lstStar == null) return null;
    const curLst = currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg;
    let dLst = mod360(lstStar - curLst);
    if (dLst > 180) dLst -= 360;
    const dMin = dLst / SIDEREAL_DEG_PER_SOLAR_MIN;
    let nextOff = renderedOffset + dMin;
    while (nextOff < 0) nextOff += 1440;
    while (nextOff >= 1440) nextOff -= 1440;
    guidedState.skyTargetOffset = nextOff;
    if (opts.immediate) {
      targetOffset = nextOff;
      guidedCamera.setSkyOffset(nextOff);
      applySkyAtContinuousOffset(nextOff, false, false);
    } else {
      guidedCamera.setSkySlewTarget(renderedOffset, nextOff, {
        durationSec: opts.durationSec ?? 1.55,
        driftRateMinPerSec: opts.driftRate ?? 2.2,
        easing: "cubic",
        manual: Boolean(opts.manual),
      });
    }
    return lstStar;
  }

  // ---------------------------------------------------------------------------
  // Honest Live 2,200-Year Precession Sweep (150 BCE -> 2026 CE, < 0.08° error)
  // ---------------------------------------------------------------------------
  function applyPrecessionEpochAtFrac(u, { force = false } = {}) {
    const frac = Math.max(0, Math.min(1, Number(u) || 0));
    if (!force && guidedState.precessionActive && guidedState.lastPrecessionFrac != null && Math.abs(frac - guidedState.lastPrecessionFrac) < 1e-4) {
      return;
    }
    guidedState.lastPrecessionFrac = frac;
    const smoothstep = (x) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };
    // Complete the 150 BCE -> 2026 CE precession sweep smoothly across Beat 0 (0.04..0.55) so Beat 1 arrives cleanly at 2026 CE with zero snap!
    const sweepT = frac < 0.04 ? 0.0 : (frac > 0.55 ? 1.0 : smoothstep((frac - 0.04) / 0.51));
    const jdEnd = localBaseTime.jdUtc + renderedOffset / 1440.0;
    const sweepJd = PRECESSION_START_JD + (jdEnd - PRECESSION_START_JD) * sweepT;
    const year = Math.round(PRECESSION_START_YR + (PRECESSION_END_YR - PRECESSION_START_YR) * sweepT);
    const oblDeg = meanObliquityDeg(sweepJd);
    // Lock LST to 15° Aries upper culmination so the 0°–30° Tropical bracket stays pinned upright
    // while the real engraved star constellations visibly glide ~30° eastward!
    const ariesMidEq = eclipticLonToEqOfDate(15.0, oblDeg);

    guidedState.precessionActive = true;
    guidedState.precessionYear = year;
    const suppressStandishPlanets = sweepT < 0.96;
    // Hide Standish 1800-2050 planets & labels during deep-epoch sweep for 100% astronomical honesty!
    engine.setPlanetsSuppressed?.(suppressStandishPlanets);

    const skyState = computeSkyState(
      {
        latDeg: localProfile.latDeg,
        lonDeg: localProfile.lonDeg,
        jdUtc: sweepJd,
        tzOffsetStr: localProfile.tzOffsetStr,
        lstDegOverride: ariesMidEq.raDeg,
        skipStarCounts: true,
        cachedStarCounts: currentSkyState?.starCounts || null,
      },
      catalogs
    );
    if (suppressStandishPlanets) {
      skyState.planets = [];
    }
    skyState.locationName = localProfile.locationName;
    skyState.titleLocation = localProfile.titleLocation;
    const yDisp = Math.round(year);
    skyState.dateStr = yDisp <= 0 ? `${yDisp === 0 ? 1 : Math.abs(yDisp)} BCE` : `${yDisp} CE`;
    skyState.timeStr = "PRECESSION";
    skyState.tzLabel = "";
    skyState.showSun = false;
    skyState.natalSummary = null;
    engine.setSkyState(skyState, { isScrubbing: true });
    currentSkyState = skyState;

    // Illuminate Aries at 150 BCE (when March Equinox sits inside Aries stars!), then both Aries & Pisces as sky drifts to 2026 CE!
    const nextFocusPhase = sweepT < 0.35 ? "aries_only" : "aries_pisces";
    if (!guidedState.detailedSkyView && nextFocusPhase !== guidedState.precessionFocusPhase) {
      guidedState.precessionFocusPhase = nextFocusPhase;
      const ariesEnt = findZodiacConstellationEntity("Aries");
      const piscesEnt = findZodiacConstellationEntity("Pisces");
      if (nextFocusPhase === "aries_only" && ariesEnt != null) {
        replaceAtlasStack([ariesEnt], ariesEnt, { preserveReadingContext: true });
      } else {
        const pair = [piscesEnt, ariesEnt].filter((x) => x != null);
        if (pair.length) replaceAtlasStack(pair, pair[0], { preserveReadingContext: true });
      }
    }

    // Sync live 30.4° drift arc progress & epoch mini-diagram + live Epoch Chronometer Clock (preserving tropicalWedges!)
    if (activeDemo?.kind === "precession") {
      const prevWedges = Array.isArray(activeDemo.lastSpec?.tropicalWedges) ? activeDemo.lastSpec.tropicalWedges : [];
      const spec = {
        mode: "precession",
        signIndex: 0,
        signName: "Aries",
        tropicalStartDeg: 0,
        tropicalEndDeg: 30,
        showDriftArc: true,
        showVernalEquinoxAnchor: true,
        showPoleCaliper: false,
        driftSpanDeg: 30.4,
        driftFrac: sweepT,
        animateSweep: false,
        showRimHighlight: true,
        tropicalWedges: prevWedges,
        dimBackground: !guidedState.detailedSkyView,
        paused: !guidedState.playing,
        keepElapsed: true,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);
    }
    const curL = activeGuidedLessons[guidedState.lessonIdx];
    const curS = curL?.steps?.[guidedState.stepIdx];
    const curB = curS?.beats?.[Math.max(0, guidedState.beatIdx)] || curS?.beats?.[0] || null;
    if (curL && curS) {
      syncGuidedInstrumentWings(curL, curS, curB, frac);
    }
    if (guidedMiniDiagramEl) {
      const diagKey = `prec_${year}_${Math.round(sweepT * 20)}`;
      if (diagKey !== guidedState.lastDiagramKey) {
        guidedState.lastDiagramKey = diagKey;
        guidedMiniDiagramEl.innerHTML = renderGuidedMiniDiagram("precession_wobble", {
          precessionYear: year,
          precessionDriftDeg: Number((30.4 * sweepT).toFixed(1)),
          precessionPhase: "time_travel",
        });
      }
    }
  }

  function restorePrecessionIfActive() {
    if (!guidedState.precessionActive) return;
    guidedState.precessionActive = false;
    guidedState.precessionYear = PRECESSION_END_YR;
    guidedState.precessionFocusPhase = null;
    guidedState.lastPrecessionFrac = null;
    engine.setPlanetsSuppressed?.(false);
    applySkyAtContinuousOffset(renderedOffset, false, false);
  }

  // ---------------------------------------------------------------------------
  // True +24h ELP-2000 Fast Moon Time-Lapse (Lesson II Step 3 Beat 0)
  // Advances jdUtc by +1.0 day while gently gliding LST so Moon visibly races +13.2°!
  // ---------------------------------------------------------------------------
  function applyMoonTimelapseAtFrac(u, { force = false } = {}) {
    const frac = Math.max(0, Math.min(1, Number(u) || 0));
    if (!force && guidedState.moonTimelapseActive && guidedState.lastMoonFrac != null && Math.abs(frac - guidedState.lastMoonFrac) < 5e-4) {
      return;
    }
    if (!guidedState.moonTimelapseActive || guidedState.moonBaseJd == null) {
      guidedState.moonBaseJd = localBaseTime.jdUtc + renderedOffset / 1440.0;
      const moonNow = (currentSkyState?.planets || []).find((b) => b.name === "Moon" && Number.isFinite(b.eclLonDeg));
      const oblDeg = resolveActiveObliquityDeg();
      const moonEq = moonNow ? eclipticLonToEqOfDate(moonNow.eclLonDeg, oblDeg) : null;
      guidedState.moonBaseLst = moonEq ? mod360(moonEq.raDeg + 6.6) : (currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg);
      guidedState.moonTimelapseActive = true;
    }
    guidedState.lastMoonFrac = frac;
    const sweepJd = guidedState.moonBaseJd + frac * 1.0; // +24h -> Moon races ~13.2° across stars!
    const sweepLst = mod360(guidedState.moonBaseLst + 7.5 * frac);
    const skyState = computeSkyState(
      {
        latDeg: localProfile.latDeg,
        lonDeg: localProfile.lonDeg,
        jdUtc: sweepJd,
        tzOffsetStr: localProfile.tzOffsetStr,
        lstDegOverride: sweepLst,
        skipStarCounts: true,
        cachedStarCounts: currentSkyState?.starCounts || null,
      },
      catalogs
    );
    skyState.locationName = localProfile.locationName;
    skyState.titleLocation = localProfile.titleLocation;
    skyState.dateStr = `+${Math.round(frac * 24)}H`;
    skyState.timeStr = "MOON PACE";
    skyState.tzLabel = "";
    skyState.showSun = false;
    skyState.natalSummary = null;
    engine.setSkyState(skyState, { isScrubbing: true });
    currentSkyState = skyState;
    const liveMoon = (skyState.planets || []).find((b) => b.name === "Moon" && Number.isFinite(b.eclLonDeg));
    if (liveMoon) {
      engine.setSkyDemo?.({
        mode: "natal_transits",
        natalAnchors: [],
        transitPoints: [{ label: "Moon", lonDeg: liveMoon.eclLonDeg, spotlight: true, scale: 0.84, motionArcDeg: -13.2 * frac, forwardArcDeg: 13.2 }],
        beams: [],
        revealStage: 2,
        spotlight: true,
        dimBackground: !guidedState.detailedSkyView,
        paused: !guidedState.playing,
        keepElapsed: true,
      });
    }
  }

  function restoreMoonTimelapseIfActive() {
    if (!guidedState.moonTimelapseActive) return;
    guidedState.moonTimelapseActive = false;
    guidedState.moonBaseJd = null;
    guidedState.moonBaseLst = null;
    guidedState.lastMoonFrac = null;
    applySkyAtContinuousOffset(renderedOffset, false, false);
  }

  // ---------------------------------------------------------------------------
  // Guided Real-Date Star Map Jump (exact verified transit dates!)
  // ---------------------------------------------------------------------------
  function applyGuidedRealDate(realDateSpec, { preserveHorizonForRimBeacon = false } = {}) {
    if (!realDateSpec || !realDateSpec.iso) {
      if (guidedState.realDateActive) {
        guidedState.realDateActive = false;
        guidedState.realDateIso = null;
        applySkyAtContinuousOffset(renderedOffset, false, false);
      }
      return null;
    }
    const ms = Date.parse(realDateSpec.iso);
    if (!Number.isFinite(ms)) return null;
    const jdUtc = ms / 86400000.0 + 2440587.5;
    const probeSky = computeSkyState(
      {
        latDeg: localProfile.latDeg,
        lonDeg: localProfile.lonDeg,
        jdUtc,
        tzOffsetStr: localProfile.tzOffsetStr,
        skipStarCounts: true,
        cachedStarCounts: currentSkyState?.starCounts || null,
      },
      catalogs
    );
    const liveObj = (probeSky.planets || []).find((b) => b.name === realDateSpec.liveBody && Number.isFinite(b.eclLonDeg));
    const centerLons = [];
    const realDateNatalLon = toFiniteNumberOrNull(realDateSpec.natalLon);
    if (realDateNatalLon !== null) centerLons.push(realDateNatalLon);
    if (liveObj && Number.isFinite(liveObj.eclLonDeg)) centerLons.push(liveObj.eclLonDeg);
    let lstDeg = probeSky.timeState?.lstDeg ?? localBaseTime.lstDeg;
    if (!preserveHorizonForRimBeacon && centerLons.length > 0) {
      let isOpp = false;
      if (centerLons.length >= 2) {
        let d = Math.abs(mod360(centerLons[0]) - mod360(centerLons[1]));
        if (d > 180) d = 360 - d;
        isOpp = d > 145;
      }
      lstDeg = computeOptimalLstForTargets(centerLons, { isOpposition: isOpp });
    }
    const skyState = computeSkyState(
      {
        latDeg: localProfile.latDeg,
        lonDeg: localProfile.lonDeg,
        jdUtc,
        tzOffsetStr: localProfile.tzOffsetStr,
        lstDegOverride: lstDeg,
        skipStarCounts: true,
        cachedStarCounts: currentSkyState?.starCounts || null,
      },
      catalogs
    );
    skyState.locationName = localProfile.locationName;
    skyState.titleLocation = localProfile.titleLocation;
    skyState.dateStr = /^\d{4}-\d{2}-\d{2}/.test(String(realDateSpec.iso || ""))
      ? realDateSpec.iso.slice(0, 10)
      : (realDateSpec.dateLabel || "");
    skyState.timeStr = "REAL DATE";
    skyState.tzLabel = "";
    skyState.showSun = true;
    skyState.natalSummary = null;
    engine.setSkyState(skyState, { isScrubbing: true });
    currentSkyState = skyState;
    guidedState.realDateActive = true;
    guidedState.realDateIso = realDateSpec.iso;
    return { skyState, liveObj: (skyState.planets || []).find((b) => b.name === realDateSpec.liveBody && Number.isFinite(b.eclLonDeg)) };
  }

  function restoreGuidedRealDateIfActive() {
    if (!guidedState.realDateActive) return;
    guidedState.realDateActive = false;
    guidedState.realDateIso = null;
    applySkyAtContinuousOffset(renderedOffset, false, false);
  }

  // ---------------------------------------------------------------------------
  // Continuous Strictly-Forward 3-Sign Elemental Triad Sweep (Lesson VI)
  // ---------------------------------------------------------------------------
  function buildElementSweepOffsets(signIndices) {
    const oblDeg = resolveActiveObliquityDeg();
    const curLst = currentSkyState?.timeState?.lstDeg ?? localBaseTime.lstDeg;
    const ras = (signIndices || [0, 4, 8]).map((si) => eclipticLonToEqOfDate(si * 30 + 15, oblDeg).raDeg);
    const unwrappedRas = [ras[0]];
    for (let i = 1; i < ras.length; i++) {
      const stepDeg = mod360(ras[i] - ras[i - 1]) || 120;
      unwrappedRas.push(unwrappedRas[i - 1] + stepDeg);
    }
    let d0 = mod360(unwrappedRas[0] - curLst);
    if (d0 > 180) d0 -= 360;
    const baseOff = renderedOffset + d0 / SIDEREAL_DEG_PER_SOLAR_MIN;
    return unwrappedRas.map((ra) => baseOff + (ra - unwrappedRas[0]) / SIDEREAL_DEG_PER_SOLAR_MIN);
  }

  function applyElementSweepAtFrac(stepIdx, frac) {
    const offs = guidedState.elementSweepOffsets;
    if (!Array.isArray(offs) || offs.length < 3) return;
    const ease = (x) => {
      const t = Math.max(0, Math.min(1, x));
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    };
    let uOff;
    if (stepIdx === 0) {
      // Exact audio-locked Fire triad arrival: Aries (0.462), Leo (0.642), Sagittarius (0.818)
      if (frac < 0.44) {
        uOff = offs[0] - 42 * (1 - ease(frac / 0.44));
      } else if (frac < 0.63) {
        uOff = offs[0] + (offs[1] - offs[0]) * ease((frac - 0.44) / 0.19);
      } else if (frac < 0.81) {
        uOff = offs[1] + (offs[2] - offs[1]) * ease((frac - 0.63) / 0.18);
      } else {
        uOff = offs[2] + 22 * ((frac - 0.81) / 0.19);
      }
    } else {
      // Steps 2-4 (Earth, Air, Water): 3 equal beats (0.00-0.32, 0.32-0.64, 0.64-1.00).
      // Arrive at each spoken sign right as its beat begins so EVERY sign sits high & upright with its engraved label!
      if (frac < 0.22) {
        uOff = offs[0] - 10 + 20 * (frac / 0.22);
      } else if (frac < 0.38) {
        uOff = (offs[0] + 10) + ((offs[1] - 10) - (offs[0] + 10)) * ease((frac - 0.22) / 0.16);
      } else if (frac < 0.56) {
        uOff = (offs[1] - 10) + 20 * ((frac - 0.38) / 0.18);
      } else if (frac < 0.72) {
        uOff = (offs[1] + 10) + ((offs[2] - 10) - (offs[1] + 10)) * ease((frac - 0.56) / 0.16);
      } else {
        uOff = (offs[2] - 10) + 26 * ((frac - 0.72) / 0.28);
      }
    }
    let wrapped = uOff % 1440;
    if (wrapped < 0) wrapped += 1440;
    targetOffset = wrapped;
    applySkyAtContinuousOffset(wrapped, true, false);
  }

  // ---------------------------------------------------------------------------
  // Engraved Field Notebook Rendering (Chalk Reveal + Pulsing Legend + SVG)
  // ---------------------------------------------------------------------------
  function scrollActiveGuidedLegendIntoView() {
    if (!guidedLegendStripEl) return;
    const active = guidedLegendStripEl.querySelector(".guided-legend-item.is-beat-active");
    if (!active) return;
    const stripW = guidedLegendStripEl.clientWidth || 0;
    const scrollW = guidedLegendStripEl.scrollWidth || 0;
    if (scrollW <= stripW + 2) {
      guidedLegendStripEl.scrollLeft = 0;
      return;
    }
    const targetLeft = active.offsetLeft - Math.max(0, (stripW - active.offsetWidth) * 0.5);
    guidedLegendStripEl.scrollLeft = Math.max(0, Math.min(scrollW - stripW, targetLeft));
  }

  function retriggerCurrentGuidedInstrument({ beatIdxOverride = null, toggleOrbital = false, sourceEl = null } = {}) {
    if (!isGuidedTourOpen || guidedState.completed) return;
    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    const step = lesson?.steps?.[guidedState.stepIdx];
    if (!lesson || !step) return;
    const dur = getCurrentStepDuration();

    if (beatIdxOverride != null && step.beats?.[beatIdxOverride]) {
      const targetBeat = step.beats[beatIdxOverride];
      const targetFrac = targetBeat.atFrac != null
        ? targetBeat.atFrac
        : (dur > 0 ? Math.min(0.98, (targetBeat.estSec || 0) / dur) : 0);
      guidedState.manualPortalOverride = null;
      guidedState.manualCollarSweepStartMs = performance.now();
      seekGuidedStep(Math.min(0.98, targetFrac + 0.004), { manualRetrigger: true });
      // Ensure 3D sky demo unpauses & sweeps live even when user clicks a legend item while paused!
      if (activeDemo?.lastSpec) {
        engine.setSkyDemo?.({
          ...activeDemo.lastSpec,
          paused: false,
          animated: true,
          keepElapsed: false,
        });
        engine.setSkyDemoElapsed?.(0);
      }
      guidedCamera.retriggerZoomPulse({ zoomBoost: 0.16, durationSec: 0.95, manual: true });
      pulseCollarAndEl(sourceEl);
      return;
    }

    const activeBeatIdx = Math.max(0, guidedState.beatIdx);
    const beat = step.beats?.[activeBeatIdx] || step.beats?.[0] || null;
    const frac = dur > 0 ? guidedState.stepElapsedSec / dur : 0;

    // On Rhythm Compare (L2 S3), clicking the mini-diagram toggles the zoomed Solar System & Moon Pace Orrery!
    if (toggleOrbital && step.diagramKind === "rhythm_compare") {
      if (guidedState.orreryOpen && guidedState.portalKind === "planetary_pace") {
        guidedState.manualPortalOverride = "off";
        setGuidedPortalState("off");
      } else {
        guidedState.manualPortalOverride = "planetary_pace";
        setGuidedPortalState("planetary_pace", { phaseFrac: frac, activeFocus: "both" });
      }
      syncGuidedCollar(lesson, step, beat, frac, { force: true });
      pulseCollarAndEl(sourceEl);
      return;
    }

    // Re-run current step/beat instrument sweep cleanly from start (works even when paused!)
    guidedState.manualCollarSweepStartMs = performance.now();
      if (guidedState.orreryOpen && guidedState.portalKind === "aspect_hinge") {
      const ang = beat?.portal?.angleDeg ?? beat?.aspectAngle ?? step.aspectAngle ?? 0;
      setGuidedPortalState("aspect_hinge", {
        angleDeg: ang,
        fromAngleDeg: beat?.portal?.fromAngleDeg,
        storyStage: beat?.portal?.storyStage || null,
        goldLabel: beat?.portal?.goldLabel,
        blueLabel: beat?.portal?.blueLabel,
        footTitle: beat?.portal?.footTitle,
        footSub: beat?.portal?.footSub,
        aspectName: beat?.aspectName ?? step.aspectName ?? "Conjunction",
        sweepFrac: 0.02,
        startAngleDeg: beat?.portal?.storyStage ? 0 : 315,
      });
      guidedState.manualPortalOverride = {
        kind: "aspect_hinge",
        startMs: performance.now(),
        angleDeg: ang,
        fromAngleDeg: beat?.portal?.fromAngleDeg,
        storyStage: beat?.portal?.storyStage || null,
        goldLabel: beat?.portal?.goldLabel,
        blueLabel: beat?.portal?.blueLabel,
        footTitle: beat?.portal?.footTitle,
        footSub: beat?.portal?.footSub,
        glideSec: beat?.portal?.glideSec || 1.8,
        aspectName: beat?.aspectName ?? step.aspectName ?? "Conjunction",
      };
    } else if (guidedState.orreryOpen && guidedState.portalKind === "retrograde") {
      guidedState.manualPortalOverride = {
        kind: "retrograde",
        startMs: performance.now(),
        stepIdx: guidedState.stepIdx,
        planetName: beat?.portal?.planetName || "Jupiter",
        signName: beat?.portal?.signName || "Cancer",
        isInferiorPlanet: Boolean(beat?.portal?.isInferiorPlanet),
      };
      setGuidedPortalState("retrograde", {
        u: guidedState.stepIdx === 1 ? 0.08 : 0.36,
        stepMode: beat?.portal?.stepMode || (guidedState.stepIdx === 1 ? "station_rx" : "overtake"),
        planetName: beat?.portal?.planetName || "Jupiter",
        signName: beat?.portal?.signName || "Cancer",
        isInferiorPlanet: Boolean(beat?.portal?.isInferiorPlanet),
      });
    } else {
      // Unpause demo sweep briefly even if audio is paused so user watches the compass/vernier re-sweep live!
      if (activeDemo?.lastSpec) {
        engine.setSkyDemo?.({
          ...activeDemo.lastSpec,
          paused: false,
          animated: true,
          keepElapsed: false,
        });
      }
      engine.setSkyDemoElapsed?.(0);
      applyGuidedBeat(lesson, guidedState.stepIdx, activeBeatIdx, { frac, manualRetrigger: true });
      guidedCamera.retriggerZoomPulse({ zoomBoost: 0.18, durationSec: 1.0, manual: true });
    }
    syncGuidedCollar(lesson, step, beat, frac, { force: true });
    pulseCollarAndEl(sourceEl);
  }

  function renderGuidedLegend(step, activeLegendKey = null) {
    if (!guidedLegendStripEl) return;
    const items = Array.isArray(step?.legend) ? step.legend : [];
    guidedLegendStripEl.textContent = "";
    guidedLegendStripEl.hidden = items.length === 0;
    guidedLegendStripEl.scrollLeft = 0;
    items.forEach((item) => {
      const el = document.createElement("button");
      el.type = "button";
      const isLit = Boolean(activeLegendKey && item.key === activeLegendKey);
      el.className = `guided-legend-item is-clickable guided-legend-item--${item.color || "gold"}${isLit ? " is-beat-active" : ""}`;
      el.dataset.legendKey = item.key;
      el.title = `Show ${item.label} on the sky instrument`;
      el.innerHTML =
        `<span class="guided-legend-icon" aria-hidden="true">${renderLegendIcon(item.icon, 15)}</span>` +
        `<span class="guided-legend-label">${item.label}</span>` +
        `<span class="guided-legend-meaning">${item.meaning}</span>`;
      el.addEventListener("click", () => {
        const beats = Array.isArray(step?.beats) ? step.beats : [];
        const matchIdx = beats.findIndex((b) => b.legendKey === item.key);
        retriggerCurrentGuidedInstrument({
          beatIdxOverride: matchIdx >= 0 ? matchIdx : null,
          sourceEl: el,
        });
      });
      guidedLegendStripEl.appendChild(el);
    });
    scrollActiveGuidedLegendIntoView();
  }

  function updateGuidedDiagramOnly(step, beat, frac = 0) {
    if (!guidedMiniDiagramEl || !step?.diagramKind) return;
    if (step.diagramKind === "precession_wobble" && beat?.stage?.timeTravel === true) {
      return;
    }
    const directive = beat?.sceneDirective || null;
    const collarCfg = beat?.collar || {};
    const rxPhase = step.rxPhase || "retrograde";
    const rxBase = rxPhase === "forward_in" ? 0.14 : rxPhase === "station_rx" ? 0.28 : rxPhase === "retrograde" ? 0.50 : 0.78;
    const directiveBeam = directive?.aspectBeam || null;
    const realDateHit = beat?.realDate
      ? {
          headline: `${beat.realDate.dateLabel || "REAL SKY"} · ${beat.realDate.liveBody} ${beat.realDate.aspectName || ""}`,
          dateLabel: beat.realDate.dateLabel || "REAL SKY",
          customHeader: `${beat.realDate.dateLabel || "REAL SKY"} · ${beat.realDate.chartOwnerLabel || "YOUR CHART"}`,
          transitBodyName: beat.realDate.liveBody,
          natalLabel: beat.realDate.natalShort || beat.realDate.natalLabel || "Birth Placement",
          angleDeg: toFiniteNumberOrNull(beat.realDate.aspectAngle),
          aspectName: beat.realDate.aspectName || "Aspect",
          orbDeg: toFiniteNumberOrNull(beat.realDate.orbDeg),
        }
      : (directiveBeam
          ? {
              headline: `${directiveBeam.fromBody} ${directiveBeam.aspectName} ${directiveBeam.toNatalBody}`,
              dateLabel: collarCfg.liveLabel || "REAL SKY",
              customHeader: `${directiveBeam.fromBody} ${directiveBeam.aspectName} · YOUR CHART`,
              transitBodyName: directiveBeam.fromBody,
              natalLabel: `Natal ${directiveBeam.toNatalBody}`,
              angleDeg: toFiniteNumberOrNull(directiveBeam.angleDeg),
              aspectName: directiveBeam.aspectName || "Aspect",
              orbDeg: toFiniteNumberOrNull(directiveBeam.orbDeg),
            }
          : null);
    const signPair = resolveSignStylePair(natalChart, collarCfg, directive);
    const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);
    const dirHouse = toFiniteNumberOrNull(directive?.spotlight?.activeHouse);
    const diagPlanetName = beat?.portal?.planetName
      || beat?.stage?.planetName
      || directive?.spotlight?.focusedTransitName
      || beat?.realDate?.liveBody
      || "";
    const diagIsInferiorPlanet = Boolean(
      beat?.portal?.isInferiorPlanet || /^(mercury|venus)$/i.test(diagPlanetName)
    );
    const precYear = guidedState.precessionActive ? guidedState.precessionYear : PRECESSION_END_YR;
    const precSpan = Math.max(1, PRECESSION_END_YR - PRECESSION_START_YR);
    const precSweepT = Math.max(0, Math.min(1, (precYear - PRECESSION_START_YR) / precSpan));
    const diagCtx = {
      aspectAngle: beat?.aspectAngle ?? directiveBeam?.angleDeg ?? step.aspectAngle ?? 60,
      aspectName: beat?.aspectName ?? directiveBeam?.aspectName ?? step.aspectName ?? "Sextile",
      planetName: diagPlanetName,
      isInferiorPlanet: diagIsInferiorPlanet,
      rxPhase,
      rxFrac: Math.max(0.05, Math.min(0.95, rxBase + (frac - 0.5) * 0.22)),
      precessionYear: precYear,
      precessionDriftDeg: Number((30.4 * precSweepT).toFixed(1)),
      precessionPhase: step.precessionPhase || "equinox",
      natalChart,
      dailyBrief: currentDailyBrief,
      timeUnknown: isNoon,
      activeTransitHit: realDateHit || guidedState.activeTransitHit || null,
      activeLegendKey: collarCfg.activeSign || beat?.legendKey || null,
      activeHouse: isNoon ? null : (dirHouse !== null ? Math.round(dirHouse) : (guidedState.activeHouseHighlight ?? collarCfg.activeHouse ?? null)),
      element: collarCfg.element || step.element || "Fire",
      signIndices: collarCfg.signIndices || step.signIndices || [0, 4, 8],
      primarySign: signPair.primarySign,
      primaryStyle: signPair.primaryStyle,
      contrastSign: signPair.contrastSign,
      contrastStyle: signPair.contrastStyle,
    };
    const key = `${step.clipId}|${step.diagramKind}|${diagCtx.aspectAngle}|${diagCtx.planetName}|${diagCtx.isInferiorPlanet ? 1 : 0}|${diagCtx.precessionDriftDeg}|${diagCtx.element}|${diagCtx.primarySign}|${diagCtx.contrastSign}|${diagCtx.timeUnknown ? 1 : 0}|${diagCtx.activeLegendKey || ""}|${diagCtx.activeHouse ?? ""}|${diagCtx.activeTransitHit?.headline || ""}|${step.diagramKind === "retrograde_orbit" ? Math.round(diagCtx.rxFrac * 24) : 0}`;
    if (key !== guidedState.lastDiagramKey) {
      guidedState.lastDiagramKey = key;
      guidedMiniDiagramEl.innerHTML = renderGuidedMiniDiagram(step.diagramKind, diagCtx);
    }
  }

  function updateGuidedBoardForBeat(step, beat, frac = 0, { animateChalk = true } = {}) {
    if (!step) return;
    const nextChalk = beat?.chalk || "";
    const nextFormula = beat?.formula || "";
    const textChanged =
      (guidedChalkLineEl && guidedChalkLineEl.textContent !== nextChalk) ||
      (guidedFormulaLineEl && guidedFormulaLineEl.textContent !== nextFormula);
    if (guidedChalkLineEl) guidedChalkLineEl.textContent = nextChalk;
    if (guidedFormulaLineEl) guidedFormulaLineEl.textContent = nextFormula;
    if (guidedChalkNotesEl && animateChalk && textChanged && !guidedState.isScrubbing) {
      guidedChalkNotesEl.classList.remove("is-revealing");
      void guidedChalkNotesEl.offsetWidth;
      guidedChalkNotesEl.classList.add("is-revealing");
    }

    // Highlight active legend glyph with luminous pulse & keep it scrolled into view on narrow viewports
    if (guidedLegendStripEl) {
      const targetKey = beat?.legendKey || null;
      guidedLegendStripEl.querySelectorAll(".guided-legend-item").forEach((el) => {
        el.classList.toggle("is-beat-active", Boolean(targetKey && el.dataset.legendKey === targetKey));
      });
      scrollActiveGuidedLegendIntoView();
    }

    updateGuidedDiagramOnly(step, beat, frac);
  }

  function renderScrubberBeatTicks(step) {
    if (!guidedScrubberTicksEl) return;
    guidedScrubberTicksEl.textContent = "";
    const beats = Array.isArray(step?.beats) ? step.beats : [];
    beats.forEach((b, idx) => {
      if (b.atFrac > 0.02 && b.atFrac < 0.98) {
        const tick = document.createElement("span");
        tick.className = "guided-scrubber-tick";
        tick.style.left = `${(b.atFrac * 100).toFixed(1)}%`;
        tick.title = b.chalk || `Jump to beat ${idx + 1}`;
        tick.addEventListener("click", (ev) => {
          ev.stopPropagation();
          retriggerCurrentGuidedInstrument({ beatIdxOverride: idx, sourceEl: tick });
        });
        guidedScrubberTicksEl.appendChild(tick);
      }
    });
  }

  function toggleGuidedDetailedSky(forceNext = null) {
    if (!isGuidedTourOpen) return;
    const next = forceNext != null ? Boolean(forceNext) : !guidedState.detailedSkyView;
    if (next === guidedState.detailedSkyView) return;
    guidedState.detailedSkyView = next;
    guidedState.userManualTapOverride = false;
    if (next) {
      guidedState.savedFocusStack = [...atlasStack];
      clearAllIsolation();
      engine.setGuidedConstellationVeil?.("off");
      engine.setSkyDemoDim?.(false);
      guidedCamera.reset({ immediate: true });
      engine.setZoom?.(1.0);
      engine.setPan?.(0, 0);
      setGuidedCollarVisible(false);
      if (guidedState.orreryOpen) setGuidedPortalState("off");
      syncGuidedOrreryBounds();
    } else {
      engine.setGuidedConstellationVeil?.(getGuidedDesiredVeilMode());
      const lesson = activeGuidedLessons[guidedState.lessonIdx];
      const step = lesson?.steps?.[guidedState.stepIdx];
      const activeBeatIdx = Math.max(0, guidedState.beatIdx);
      const beat = step?.beats?.[activeBeatIdx] || step?.beats?.[0] || null;
      const dur = getCurrentStepDuration();
      const frac = dur > 0 ? guidedState.stepElapsedSec / dur : 0.5;
      if (lesson && step) {
        clearAllIsolation();
        applyGuidedBeat(lesson, guidedState.stepIdx, activeBeatIdx, { frac, manualRetrigger: true });
      } else if (guidedState.savedFocusStack.length > 0) {
        replaceAtlasStack(guidedState.savedFocusStack, guidedState.savedFocusStack[0], { preserveReadingContext: true });
      }
      const shouldDim = activeDemo?.lastSpec ? activeDemo.lastSpec.dimBackground !== false : true;
      engine.setSkyDemoDim?.(shouldDim);
      syncGuidedOrreryBounds();
      applyGuidedCameraForBeat(beat, { immediate: false });
      syncGuidedCollar(lesson, step, beat, frac, { force: true });
      if (step?.useOrreryPortal || beat?.portal?.kind === "retrograde") {
        const uOrr = guidedState.stepIdx === 1
          ? (0.08 + Math.min(1, frac / 0.72) * (0.357 - 0.08))
          : (0.357 + Math.min(1, frac / 0.72) * (0.72 - 0.357));
        setGuidedOrreryState(true, uOrr, beat?.portal?.stepMode || (guidedState.stepIdx === 1 ? "station_rx" : "overtake"), {
          planetName: beat?.portal?.planetName || beat?.stage?.planetName || "Jupiter",
          signName: beat?.portal?.signName || beat?.stage?.signName || beat?.collar?.signName || "Leo",
          isInferiorPlanet: Boolean(beat?.portal?.isInferiorPlanet),
        });
      } else if (beat?.portal?.kind && beat.portal.kind !== "off") {
        setGuidedPortalState(beat.portal.kind, { ...beat.portal, phaseFrac: frac });
      }
    }
    syncGuidedWhisperCue();
  }

  function advanceGuidedStep(delta = 1) {
    if (guidedState.completed) {
      if (delta < 0) {
        guidedState.completed = false;
        guidedState.lessonIdx = activeGuidedLessons.length - 1;
        guidedState.stepIdx = activeGuidedLessons[guidedState.lessonIdx].steps.length - 1;
        renderGuidedStep({ checkpointReason: "chapter" });
      }
      return;
    }
    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    if (!lesson) return;
    const prevLessonIdx = guidedState.lessonIdx;
    let nextStep = guidedState.stepIdx + delta;
    let nextLesson = guidedState.lessonIdx;
    if (nextStep >= lesson.steps.length) {
      if (guidedState.lessonIdx >= activeGuidedLessons.length - 1) {
        renderGuidedFinale();
        return;
      }
      nextLesson = guidedState.lessonIdx + 1;
      nextStep = 0;
    } else if (nextStep < 0) {
      // Strict first-step guard: NEVER wrap backwards from Lesson I Step 1 to the end of the presentation!
      if (guidedState.lessonIdx === 0) {
        syncGuidedVoiceUi();
        return;
      }
      nextLesson = guidedState.lessonIdx - 1;
      nextStep = activeGuidedLessons[nextLesson].steps.length - 1;
    }
    if (nextLesson > 0 && nextLesson !== prevLessonIdx && !requirePaidFeature("all_guide_lessons")) {
      pauseGuidedTour();
      return;
    }
    guidedState.completed = false;
    guidedState.lessonIdx = nextLesson;
    guidedState.stepIdx = nextStep;
    renderGuidedStep({ checkpointReason: nextLesson !== prevLessonIdx ? "chapter" : "step" });
  }

  function renderGuidedFinale() {
    if (!isGuidedTourOpen) return;
    restorePrecessionIfActive();
    restoreMoonTimelapseIfActive();
    restoreGuidedRealDateIfActive();
    engine.setHorizonPull?.(null);
    guidedState.activeRimBeacon = null;
    guidedState.activeTransitHit = null;
    guidedState.userManualTapOverride = false;
    setGuidedPortalState("off");
    setGuidedCollarVisible(false);
    guidedCamera.reset({ immediate: true });
    engine.setZoom?.(1.0);
    engine.setPan?.(0, 0);
    zenithZoom = 1.0;
    zenithPanX = 0;
    zenithPanY = 0;
    stopGuidedSpeech();
    guidedState.completed = true;
    guidedState.playing = false;
    guidedState.beatIdx = -1;
    guidedState.detailedSkyView = false;
    engine.setGuidedConstellationVeil?.("off");

    if (guidedTourLessonsEl) {
      guidedTourLessonsEl.querySelectorAll(".guided-lesson-tab").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
    }
    if (guidedCaptionKickerEl) {
      guidedCaptionKickerEl.textContent = GUIDED_FINALE_COPY.kicker;
    }
    if (guidedCaptionTitleEl) {
      guidedCaptionTitleEl.textContent = GUIDED_FINALE_COPY.title;
    }
    if (guidedCaptionTextEl) {
      guidedCaptionTextEl.textContent = GUIDED_FINALE_COPY.caption;
    }
    if (guidedChalkLineEl) {
      guidedChalkLineEl.textContent = "Personalized briefing complete · Live sky unlocked";
    }
    if (guidedFormulaLineEl) guidedFormulaLineEl.textContent = "TAP ANY PLANET, CONSTELLATION OR TRANSIT";
    if (guidedLegendStripEl) guidedLegendStripEl.textContent = "";
    if (guidedMiniDiagramEl) {
      guidedState.lastDiagramKey = "outro_natal";
      guidedMiniDiagramEl.innerHTML = renderGuidedMiniDiagram("natal_card", {
        natalChart,
        dailyBrief: currentDailyBrief,
        timeUnknown: Boolean(birthProfile?.timeUnknown),
      });
    }
    if (guidedScrubberRowEl) guidedScrubberRowEl.hidden = true;
    if (guidedCaptionControlsEl) guidedCaptionControlsEl.hidden = true;
    if (guidedOutroActionsEl) guidedOutroActionsEl.hidden = false;
    clearGuidedInteractiveUi();

    clearAllIsolation();
    if (natalChart && currentSkyState) {
      const natalAnchors = [];
      if (natalChart.sunSign) natalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg, sign: natalChart.sunSign.name });
      if (natalChart.moonSign) natalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg, sign: natalChart.moonSign.name });
      if (!birthProfile?.timeUnknown && natalChart.risingSign) {
        natalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg, sign: natalChart.risingSign.name });
      }
      const transitPoints = (currentSkyState.planets || [])
        .filter((b) => Number.isFinite(b.eclLonDeg))
        .map((b) => ({ label: b.name, lonDeg: b.eclLonDeg, isRetrograde: Boolean(b.isRetrograde) }));
      const beams = (currentDailyBrief?.highlights || [])
        .filter((h) => h.kind === "aspect" && Number.isFinite(h.transitLonDeg) && Number.isFinite(h.natalLonDeg))
        .slice(0, 4)
        .map((h) => ({
          fromLonDeg: h.transitLonDeg,
          toLonDeg: h.natalLonDeg,
          aspectName: h.aspectName,
          angleDeg: h.angleDeg,
          tone: h.tone || "flow",
        }));
      engine.setSkyDemo?.({
        mode: "natal_transits",
        natalAnchors,
        transitPoints,
        beams,
        revealStage: 3,
        spotlight: true,
        forceCyanRings: true,
        animateBeams: true,
        dimBackground: false,
      });
    } else {
      engine.clearSkyDemo?.();
    }
    syncGuidedVoiceUi();
  }

  /**
   * 60fps Audio-Synced Choreography Engine:
   * Synchronizes exact planet spotlights, constellation reveals, optimal sky rotations,
   * conformal Ecliptic Pole aspect protractor sweeps, staged birth/transit reveals,
   * chalkboard ink reveals, and pulsing symbol legends to Leda's live studio voice!
   */
  function dispatchGuidedBeatToBus(lesson, step, beat, directive) {
    const wedges = validateTropicalWedgesForDemo(
      directive?.tropicalWedges || beat?.stage?.tropicalWedges || activeDemo?.lastSpec?.tropicalWedges
    );
    const dirBeam = directive?.aspectBeam || null;
    const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown);
    const activeHouse = isNoon
      ? null
      : toFiniteNumberOrNull(directive?.spotlight?.activeHouse ?? guidedState.activeHouseHighlight);
    const focusedBody = directive?.spotlight?.focusedTransitName
      || dirBeam?.fromBody
      || directive?.demoRimBeacon?.bodyName
      || null;
    const liveObj = focusedBody
      ? (currentSkyState?.planets || []).find((p) => p?.name === focusedBody)
      : null;
    const liveLon = toFiniteNumberOrNull(liveObj?.eclLonDeg);
    const liveSignIdx = liveLon !== null ? (Math.floor((((liveLon % 360) + 360) % 360) / 30) % 12) : null;
    const liveSignName = liveSignIdx !== null ? ZODIAC_SIGNS[liveSignIdx]?.name || null : null;
    const liveDegInSign = liveLon !== null && liveSignIdx !== null ? ((((liveLon % 360) + 360) % 360) - liveSignIdx * 30) : null;

    stateBus.dispatch(ACTION_TYPES.SET_GUIDED_BEAT, {
      beatId: guidedState.activeBeatId,
      activeMode: "guided",
      activeWedges: wedges,
      selectedTarget: focusedBody
        ? {
            kind: "planet",
            id: focusedBody,
            name: focusedBody,
            entityIndex: liveObj?.entityIndex ?? null,
            signName: liveSignName || wedges[0]?.signName || null,
            degInSign: liveDegInSign,
            eclLonDeg: liveLon,
            altDeg: toFiniteNumberOrNull(liveObj?.altDeg ?? directive?.demoRimBeacon?.altDeg),
            isRetrograde: Boolean(liveObj?.isRetrograde),
            isAstrological: true,
            houseNum: activeHouse,
          }
        : null,
      activeAspect: dirBeam
        ? {
            transitBody: dirBeam.fromBody || null,
            natalBody: dirBeam.toNatalBody || null,
            aspectName: dirBeam.aspectName || null,
            exactAngleDeg: toFiniteNumberOrNull(dirBeam.angleDeg),
            orbDeg: toFiniteNumberOrNull(dirBeam.orbDeg),
            summary: `${dirBeam.fromBody || ""} ${dirBeam.aspectName || ""} Natal ${dirBeam.toNatalBody || ""}`.trim(),
          }
        : null,
      caption: beat?.caption || (guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : ""),
      collar: {
        mode: guidedState.lastCollarMode || beat?.collar?.mode || directive?.layerMode || "dual_layer",
        activeSign: beat?.collar?.signName || liveSignName || wedges[0]?.signName || null,
        activeBody: focusedBody,
        activeHouse,
      },
      truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    });
  }

  function applyGuidedBeat(lesson, stepIdx, beatIdx, { frac = null, manualRetrigger = false } = {}) {
    const step = lesson?.steps?.[stepIdx];
    const beat = step?.beats?.[beatIdx] || null;
    const directive = beat?.sceneDirective || null;
    try {
      return applyGuidedBeatInner(lesson, stepIdx, beatIdx, { frac, manualRetrigger });
    } finally {
      renderGuidedInteractiveBar(lesson, step, beat);
      dispatchGuidedBeatToBus(lesson, step, beat, directive);
    }
  }

  function applyGuidedBeatInner(lesson, stepIdx, beatIdx, { frac = null, manualRetrigger = false } = {}) {
    if (!guidedState.detailedSkyView) {
      guidedState.userManualTapOverride = false;
    }
    const step = lesson?.steps?.[stepIdx];
    const beat = step?.beats?.[beatIdx] || null;
    const directive = beat?.sceneDirective || null;
    const allPlanets = currentSkyState?.planets || [];
    const curFrac = frac != null ? frac : (getCurrentStepDuration() > 0 ? guidedState.stepElapsedSec / getCurrentStepDuration() : 0);
    const shouldPauseDemo = !guidedState.playing && !manualRetrigger;

    guidedState.activeBeatId = directive?.beatId
      || beat?.beatId
      || `${step?.clipId || "step"}_b${beatIdx}`;

    // Hard Viewport Reset Checkpoint on midpoint / chapter / step milestone beats
    const beatCp = directive?.checkpoint || null;
    if (beatCp === "midpoint" || beatCp === "chapter" || beatCp === "step") {
      const cpKey = `${guidedState.lessonIdx}:${stepIdx}:${beatIdx}:${beatCp}`;
      if (manualRetrigger || guidedState.lastCheckpointKey !== cpKey) {
        guidedState.lastCheckpointKey = cpKey;
        enforceGuidedViewportCheckpoint(beatCp, {
          lesson,
          step,
          beat,
          immediate: !guidedState.playing && !manualRetrigger,
        });
      }
    }

    const focusWithHostConstellation = (planetObj) => {
      if (!planetObj || guidedState.detailedSkyView) return;
      const ids = [];
      if (planetObj.entityIndex != null) ids.push(planetObj.entityIndex);
      const iauEnt = Array.isArray(planetObj.j2000Vec)
        ? resolveTruthfulIauHostEntity(planetObj.j2000Vec)
        : null;
      if (iauEnt != null && !ids.includes(iauEnt)) {
        ids.push(iauEnt);
      }
      if (ids.length > 0) {
        replaceAtlasStack(ids, ids[0], { preserveReadingContext: true });
      }
    };

    // =========================================================================
    // CANONICAL MODULE 3 `beat.sceneDirective` PLAYBACK CONSUMER
    // =========================================================================
    if (directive && typeof directive === "object") {
      restoreMoonTimelapseIfActive();

      // 1. Below-Horizon Rim Beacon vs. Normal Horizon Clear
      const hasRimBeacon = Boolean(
        directive.demoRimBeacon &&
        directive.demoRimBeacon.active &&
        Array.isArray(directive.demoRimBeacon.j2000Vec) &&
        directive.demoRimBeacon.j2000Vec.length >= 3
      );
      if (hasRimBeacon) {
        const vec3 = directive.demoRimBeacon.j2000Vec.slice(0, 3).map(toFiniteNumberOrNull);
        const vecValid = vec3.every((v) => v !== null);
        // M3-T1: Reset any prior Explorer/beat slewed LST offset back to baseline 0 ("Now")
        // AND verify enuZ < -0.02 against the live skyMatrix so a below-horizon demoRimBeacon
        // planet is mathematically guaranteed to sit below the horizon on the live disc!
        if (!beat?.realDate?.iso && !directive.observationIso) {
          if (guidedState.realDateActive) {
            restoreGuidedRealDateIfActive();
          }
          const baseOff = 0;
          let rimOff = baseOff;
          targetOffset = rimOff;
          guidedCamera.setSkyOffset(rimOff);
          applySkyAtContinuousOffset(rimOff, false, false);

          const calcEnuZ = (M, v) => (M && v ? (M[2] * v[0] + M[5] * v[1] + M[8] * v[2]) : null);
          let enuZ = vecValid ? calcEnuZ(currentSkyState?.skyMatrix, vec3) : null;
          if (enuZ !== null && enuZ >= -0.02) {
            // Deterministic anti-transit search (starting with +720 min = 12h sidereal flip)
            const candidateOffsets = [720, 540, 900, 360, 1080, 180, 1260];
            let bestOff = 720;
            let bestZ = enuZ;
            for (const cand of candidateOffsets) {
              const probe = applySkyAtContinuousOffset(cand, false, false);
              const z = calcEnuZ(probe?.skyMatrix || currentSkyState?.skyMatrix, vec3);
              if (z !== null && z < bestZ) {
                bestZ = z;
                bestOff = cand;
                if (z < -0.15) break;
              }
            }
            rimOff = bestOff;
            targetOffset = rimOff;
            guidedCamera.setSkyOffset(rimOff);
            applySkyAtContinuousOffset(rimOff, false, false);
          }
        }
        if (vecValid) {
          const M = currentSkyState?.skyMatrix || null;
          let liveAltDeg = toFiniteNumberOrNull(directive.demoRimBeacon.altDeg);
          let liveAzDeg = toFiniteNumberOrNull(directive.demoRimBeacon.azimuthDeg);
          if (M) {
            const ex = M[0] * vec3[0] + M[3] * vec3[1] + M[6] * vec3[2];
            const ey = M[1] * vec3[0] + M[4] * vec3[1] + M[7] * vec3[2];
            const ez = M[2] * vec3[0] + M[5] * vec3[1] + M[8] * vec3[2];
            liveAltDeg = Math.asin(Math.max(-1, Math.min(1, ez))) * (180 / Math.PI);
            liveAzDeg = ((Math.atan2(ex, ey) * 180) / Math.PI + 360) % 360;
          }
          const rimSpec = {
            vec: vec3,
            tone: directive.demoRimBeacon.tone || "cyan",
            label: directive.demoRimBeacon.bodyName || "",
          };
          engine.setHorizonPull?.(rimSpec);
          guidedState.activeRimBeacon = {
            active: true,
            bodyName: rimSpec.label,
            tone: rimSpec.tone,
            altDeg: liveAltDeg,
            azimuthDeg: liveAzDeg,
            j2000Vec: vec3,
          };
        } else {
          engine.setHorizonPull?.(null);
          guidedState.activeRimBeacon = null;
        }
      } else {
        engine.setHorizonPull?.(null);
        guidedState.activeRimBeacon = null;
      }

      // 2. Observation ISO / Real-Date Star Map Jump
      let rdRes = null;
      if (beat?.realDate?.iso) {
        rdRes = applyGuidedRealDate(beat.realDate, { preserveHorizonForRimBeacon: hasRimBeacon });
      } else if (directive.observationIso) {
        rdRes = applyGuidedRealDate(
          {
            iso: directive.observationIso,
            liveBody: directive.spotlight?.focusedTransitName || directive.aspectBeam?.fromBody || null,
            natalLon: directive.aspectBeam?.toLonDeg ?? null,
            dateLabel: beat?.clockSpec?.dateLabel || beat?.collar?.liveLabel || null,
          },
          { preserveHorizonForRimBeacon: hasRimBeacon }
        );
      } else if (guidedState.realDateActive) {
        restoreGuidedRealDateIfActive();
      }

      const freshPlanets = currentSkyState?.planets || allPlanets;
      const tropicalWedges = validateTropicalWedgesForDemo(directive.tropicalWedges);
      const spotlight = directive.spotlight || {};
      const clutterDim = directive.clutterDim || {};
      const starDimFactor = toFiniteNumberOrNull(clutterDim.starDimFactor);
      const dimBackground = Boolean(clutterDim.dimBackgroundStars !== false) && !guidedState.detailedSkyView;

      // 3. Clutter Veil & Background Star Dimming
      if (!guidedState.detailedSkyView) {
        engine.setGuidedConstellationVeil?.(clutterDim.veilMode || "spotlight");
      }
      engine.setSkyDemoDim?.(dimBackground);

      // 4. Declarative In-Circle Mechanical Portal (aspect_hinge / retrograde / planetary_pace)
      let beatPortalKind = beat?.portal?.kind || (step?.useOrreryPortal ? "retrograde" : "off");
      if (guidedState.manualPortalOverride === "off") beatPortalKind = "off";
      else if (guidedState.manualPortalOverride === "planetary_pace") beatPortalKind = "planetary_pace";
      if (beatPortalKind === "off") {
        setGuidedPortalState("off");
      } else if (beatPortalKind === "planetary_pace") {
        setGuidedPortalState("planetary_pace", { phaseFrac: curFrac, activeFocus: beat?.portal?.focus || "both" });
      } else if (beatPortalKind === "aspect_hinge") {
        const nextAng = beat?.portal?.angleDeg ?? beat?.aspectAngle ?? step?.aspectAngle ?? 0;
        const smoothFrom = beat?.portal?.fromAngleDeg != null
          ? beat.portal.fromAngleDeg
          : (guidedState.lastAspectAngleDeg != null ? guidedState.lastAspectAngleDeg : 0);
        guidedState.lastAspectAngleDeg = nextAng;
        setGuidedPortalState("aspect_hinge", {
          angleDeg: nextAng,
          fromAngleDeg: smoothFrom,
          storyStage: beat?.portal?.storyStage || null,
          goldLabel: beat?.portal?.goldLabel,
          blueLabel: beat?.portal?.blueLabel,
          footTitle: beat?.portal?.footTitle,
          footSub: beat?.portal?.footSub,
          aspectName: beat?.aspectName ?? step?.aspectName ?? "Conjunction",
          sweepFrac: guidedState.playing ? 0.04 : 1.0,
          startAngleDeg: beat?.portal?.storyStage ? 0 : 315,
        });
      } else if (beatPortalKind === "retrograde") {
        const bStart = toFiniteNumberOrNull(beat?.atFrac) ?? 0;
        const nextB = step?.beats?.[beatIdx + 1];
        const bEnd = toFiniteNumberOrNull(nextB?.atFrac) ?? 0.92;
        const localOrrFrac = Math.max(0, Math.min(1, (curFrac - bStart) / Math.max(0.12, bEnd - bStart)));
        setGuidedPortalState("retrograde", {
          u: 0.20 + localOrrFrac * 0.58,
          stepMode: beat?.portal?.stepMode || "overtake",
          planetName: beat?.portal?.planetName || beat?.stage?.planetName || spotlight.focusedTransitName || "Jupiter",
          signName: beat?.portal?.signName || beat?.stage?.signName || beat?.collar?.signName || "Leo",
          isInferiorPlanet: Boolean(beat?.portal?.isInferiorPlanet),
        });
      }

      // 5. Visibility Slew (ONLY when demoRimBeacon is NOT active!)
      let dirLst = null;
      if (!hasRimBeacon && !beat?.realDate?.iso && !directive.observationIso) {
        let rotLons = Array.isArray(directive.rotateToLons)
          ? directive.rotateToLons.map(toFiniteNumberOrNull).filter((v) => v !== null)
          : [];
        if (!rotLons.length) {
          const fTok = String(directive.camera?.focus || beat?.camera?.focus || "");
          if (spotlight.focusedTransitName) {
            const pObj = freshPlanets.find((b) => b.name === spotlight.focusedTransitName && Number.isFinite(b.eclLonDeg));
            if (pObj && !pObj.visible) rotLons.push(pObj.eclLonDeg);
          } else if (fTok.startsWith("planet:")) {
            const pObj = freshPlanets.find((b) => b.name === fTok.slice(7) && Number.isFinite(b.eclLonDeg));
            if (pObj && !pObj.visible) rotLons.push(pObj.eclLonDeg);
          } else if (fTok.startsWith("sign_slice:") || fTok.startsWith("sign:")) {
            const sName = fTok.includes(":") ? fTok.slice(fTok.indexOf(":") + 1).toLowerCase() : "";
            const sIdx = ZODIAC_SIGNS.findIndex((s) => s.name.toLowerCase() === sName);
            if (sIdx >= 0) {
              const midLon = sIdx * 30 + 15;
              if (!evalEclipticDiscUv(midLon).visible) rotLons.push(midLon);
            }
          }
        }
        if (rotLons.length) {
          const rotOpts = {
            immediate: !guidedState.playing && !manualRetrigger,
            durationSec: 1.2,
            manual: manualRetrigger,
            risingOnEast: Boolean(beat?.stage?.risingOnEast || directive.camera?.focus === "horizon:east"),
          };
          if (rotLons.length === 2 && !rotOpts.risingOnEast) {
            let d = Math.abs(mod360(rotLons[0]) - mod360(rotLons[1]));
            if (d > 180) d = 360 - d;
            if (d > 145) rotOpts.isOpposition = true;
          }
          dirLst = setGuidedSkyTargetLons(rotLons, rotOpts);
        }
      }

      // 6. Truthful Atlas Isolation (Law 3: planet + true IAU host constellation OR verified iauConstellations)
      const focusedPlanetObj = spotlight.focusedTransitName
        ? (rdRes?.liveObj?.name === spotlight.focusedTransitName
            ? rdRes.liveObj
            : freshPlanets.find((b) => b.name === spotlight.focusedTransitName && Number.isFinite(b.eclLonDeg)))
        : null;

      if (!guidedState.detailedSkyView) {
        const atlasIds = [];
        if (focusedPlanetObj) {
          if (focusedPlanetObj.entityIndex != null) atlasIds.push(focusedPlanetObj.entityIndex);
          const hostIau = resolveTruthfulIauHostEntity(focusedPlanetObj.j2000Vec);
          if (hostIau != null && !atlasIds.includes(hostIau)) atlasIds.push(hostIau);
        }
        if (Array.isArray(directive.iauConstellations)) {
          for (const cTok of directive.iauConstellations) {
            const cid = resolveIauConstellationEntity(cTok);
            if (cid != null && !atlasIds.includes(cid)) atlasIds.push(cid);
          }
        }
        if (atlasIds.length) {
          replaceAtlasStack(atlasIds, atlasIds[0], { preserveReadingContext: true });
        } else {
          clearAllIsolation();
        }
      }

      // 7. Layer Mode Rendering (`houses`, `elements`, `precession`, `rim_beacon`, or `natal_transits` / `aspect`)
      const layerMode = String(directive.layerMode || "dual_transit").toLowerCase();
      const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);

      if (layerMode === "houses" && !isNoon && natalChart?.risingSign) {
        const ascLon = toFiniteNumberOrNull(natalChart.risingSign.eclLonDeg);
        if (ascLon !== null) {
          const activeHouseVal = toFiniteNumberOrNull(spotlight.activeHouse);
          const resolvedHouse = activeHouseVal !== null ? Math.round(activeHouseVal) : 1;
          guidedState.activeHouseHighlight = resolvedHouse;
          const houseBodies = Array.isArray(spotlight.houseHighlightBodies) ? spotlight.houseHighlightBodies : [];
          const houseNatalAnchors = [];
          if (houseBodies.includes("Sun") && natalChart.sunSign && Number.isFinite(natalChart.sunSign.eclLonDeg)) {
            houseNatalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
          }
          if (houseBodies.includes("Moon") && natalChart.moonSign && Number.isFinite(natalChart.moonSign.eclLonDeg)) {
            houseNatalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
          }
          const houseSpec = {
            mode: "houses",
            ascLonDeg: ascLon,
            mcLonDeg: toFiniteNumberOrNull(natalChart.mcSign?.eclLonDeg) ?? mod360(ascLon + 270),
            activeHouse: resolvedHouse,
            houseHighlightBodies: houseBodies,
            natalAnchors: houseNatalAnchors,
            tropicalWedges,
            dimBackground,
            starDimFactor,
            paused: shouldPauseDemo,
          };
          if (activeDemo) activeDemo.lastSpec = houseSpec;
          engine.setSkyDemo?.(houseSpec);
          guidedState.autoOffHorizonBeacons = collectAutoOffHorizonBeacons(beat, directive, freshPlanets, rdRes);
          applyGuidedCameraForBeat(
            { ...beat, sceneDirective: { ...directive, camera: { ...(directive.camera || {}), zoom: 1.0, focus: "center" } } },
            { lstOverride: dirLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger }
          );
          syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
          syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });
          return;
        }
      }

      if (layerMode === "retrograde") {
        const rxPlanet = beat?.stage?.planetName || spotlight.focusedTransitName || beat?.realDate?.liveBody || "Jupiter";
        const rxClamp = beat?.stage?.clampPhase || (step?.rxPhase === "station_dir" ? "station_dir" : "retrograde");
        const loopData = resolveRetrogradeLoopData(rxPlanet);
        const rxSpec = {
          mode: "retrograde",
          planetName: rxPlanet,
          pathJ2000: loopData.pathJ2000,
          stationRxIdx: loopData.stationRxIdx,
          stationDirIdx: loopData.stationDirIdx,
          clampPhase: rxClamp === "station_dir" ? "station_dir" : undefined,
          phaseId: rxClamp,
          jumpToPhase: true,
          animated: true,
          tropicalWedges,
          dimBackground: !guidedState.detailedSkyView,
          starDimFactor,
          paused: shouldPauseDemo,
        };
        if (activeDemo) {
          activeDemo.kind = "retrograde";
          activeDemo.lastSpec = rxSpec;
        }
        engine.setSkyDemo?.(rxSpec);
        guidedState.autoOffHorizonBeacons = collectAutoOffHorizonBeacons(beat, directive, freshPlanets, rdRes);
        applyGuidedCameraForBeat(beat, { lstOverride: dirLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });
        return;
      }

      if (layerMode === "elements") {
        const elPlacements = Array.isArray(beat?.stage?.elementPlacements) ? beat.stage.elementPlacements : [];
        if (!guidedState.detailedSkyView && elPlacements.length) {
          // Law 3 compliance (FLAG-B04): isolate TRUE astronomical J2000 host constellations of each
          // real element placement instead of tropical sign namesakes!
          const jdRef = toFiniteNumberOrNull(currentSkyState?.timeState?.jdUtc ?? currentSkyState?.jdUtc) ?? 2461392.5;
          const hostIds = [];
          for (const ep of elPlacements) {
            const lon = toFiniteNumberOrNull(ep?.lonDeg);
            if (lon === null) continue;
            const vec = eclipticLonLatToJ2000Vec(lon, 0.0, jdRef);
            const hEnt = resolveTruthfulIauHostEntity(vec);
            if (hEnt != null && !hostIds.includes(hEnt)) hostIds.push(hEnt);
          }
          if (hostIds.length) replaceAtlasStack(hostIds, hostIds[0], { preserveReadingContext: true });
        }
        const elSpec = {
          mode: "elements",
          element: beat?.collar?.element || beat?.stage?.element || step?.element || "Fire",
          signIndices: beat?.collar?.signIndices || beat?.stage?.signIndices || step?.signIndices || [0, 4, 8],
          activeSignIndex: 0,
          elementPlacements: elPlacements,
          activeBodies: elPlacements.map((p) => p.name),
          tropicalWedges,
          dimBackground: !guidedState.detailedSkyView,
          starDimFactor,
          paused: shouldPauseDemo,
        };
        if (activeDemo) {
          activeDemo.kind = "elements";
          activeDemo.lastSpec = elSpec;
        }
        engine.setSkyDemo?.(elSpec);
        guidedState.autoOffHorizonBeacons = collectAutoOffHorizonBeacons(beat, directive, freshPlanets, rdRes);
        applyGuidedCameraForBeat(beat, { lstOverride: dirLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });
        return;
      }

      if (layerMode === "precession") {
        const sIdx = Number.isInteger(beat?.stage?.signIndex) ? beat.stage.signIndex : 0;
        const sName = beat?.stage?.signName || ZODIAC_SIGNS[sIdx]?.name || "Aries";
        const precSigns = Array.isArray(beat?.stage?.highlightConstellations) && beat.stage.highlightConstellations.length
          ? beat.stage.highlightConstellations
          : ["Aries", "Pisces"];
        if (!guidedState.detailedSkyView) {
          const pIds = precSigns.map((sn) => findZodiacConstellationEntity(sn)).filter((x) => x != null);
          if (pIds.length) replaceAtlasStack(pIds, pIds[0], { preserveReadingContext: true });
        }
        const precSpec = {
          mode: "precession",
          signIndex: sIdx,
          signName: sName,
          tropicalStartDeg: sIdx * 30,
          tropicalEndDeg: sIdx * 30 + 30,
          showDriftArc: Boolean(beat?.stage?.timeTravel),
          showVernalEquinoxAnchor: beat?.stage?.showVernalEquinoxAnchor !== false,
          showPoleCaliper: false,
          driftSpanDeg: 30.4,
          driftFrac: beat?.stage?.timeTravel ? curFrac : 0.0,
          animateSweep: beat?.stage?.animateSweep !== false,
          showRimHighlight: beat?.stage?.showRimHighlight !== false,
          tropicalWedges,
          dimBackground: !guidedState.detailedSkyView,
          starDimFactor,
          paused: shouldPauseDemo,
        };
        if (activeDemo) {
          activeDemo.kind = "precession";
          activeDemo.lastSpec = precSpec;
        }
        engine.setSkyDemo?.(precSpec);
        if (beat?.stage?.timeTravel) applyPrecessionEpochAtFrac(curFrac, { force: true });
        else restorePrecessionIfActive();
        guidedState.autoOffHorizonBeacons = [];
        applyGuidedCameraForBeat(beat, { lstOverride: dirLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });
        return;
      }

      // Build verified Natal Anchors, Single-Planet or Multi-Planet Spotlight & Aspect Beams
      const dirBeam = directive.aspectBeam || null;
      const beamFromLon = toFiniteNumberOrNull(dirBeam?.fromLonDeg);
      const beamToLon = toFiniteNumberOrNull(dirBeam?.toLonDeg);
      if (dirBeam && beamFromLon !== null && beamToLon !== null) {
        guidedState.activeTransitHit = {
          transitBodyName: dirBeam.fromBody,
          transitPlanet: dirBeam.fromBody,
          transitLonDeg: beamFromLon,
          natalBodyName: dirBeam.toNatalBody,
          natalLabel: `Natal ${dirBeam.toNatalBody}`,
          natalLonDeg: beamToLon,
          aspectName: dirBeam.aspectName,
          angleDeg: toFiniteNumberOrNull(dirBeam.angleDeg),
          orbDeg: toFiniteNumberOrNull(dirBeam.orbDeg),
          directionality: dirBeam.directionality || null,
          tone: (dirBeam.angleDeg === 90 || dirBeam.angleDeg === 180) ? "tension" : "harmony",
        };
      }

      const dirNatalAnchors = [];
      const wantedNatal = Array.isArray(spotlight.focusedNatalBodies) ? spotlight.focusedNatalBodies : [];
      if (dirBeam && beamToLon !== null) {
        dirNatalAnchors.push({ label: `Natal ${dirBeam.toNatalBody}`, lonDeg: beamToLon });
      } else if (beat?.realDate && toFiniteNumberOrNull(beat.realDate.natalLon) !== null) {
        dirNatalAnchors.push({ label: beat.realDate.natalLabel || "Natal Point", lonDeg: toFiniteNumberOrNull(beat.realDate.natalLon) });
      } else if (wantedNatal.length > 0) {
        for (const nb of wantedNatal) {
          if (nb === "Sun" && natalChart?.sunSign && Number.isFinite(natalChart.sunSign.eclLonDeg)) {
            dirNatalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
          } else if (nb === "Moon" && natalChart?.moonSign && Number.isFinite(natalChart.moonSign.eclLonDeg)) {
            dirNatalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
          } else if (nb === "Rising" && !isNoon && natalChart?.risingSign && Number.isFinite(natalChart.risingSign.eclLonDeg)) {
            dirNatalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
          } else if ((nb === "MC" || nb === "Midheaven") && !isNoon && natalChart?.mcSign && Number.isFinite(natalChart.mcSign.eclLonDeg)) {
            dirNatalAnchors.push({ label: "Natal MC", lonDeg: natalChart.mcSign.eclLonDeg });
          } else {
            const pList = Array.isArray(natalChart?.placements) ? natalChart.placements : (natalChart?.planets || []);
            const pMatch = pList.find((p) => p.name === nb && toFiniteNumberOrNull(p.eclLonDeg) !== null);
            if (pMatch) dirNatalAnchors.push({ label: `Natal ${pMatch.name}`, lonDeg: pMatch.eclLonDeg });
          }
        }
      } else if (layerMode === "birth" || layerMode === "dual_transit") {
        if (natalChart?.sunSign && Number.isFinite(natalChart.sunSign.eclLonDeg)) dirNatalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
        if (natalChart?.moonSign && Number.isFinite(natalChart.moonSign.eclLonDeg)) dirNatalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
        if (!isNoon && natalChart?.risingSign && Number.isFinite(natalChart.risingSign.eclLonDeg)) dirNatalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
      }

      // Single-Planet Spotlight guarantee: when focusedTransitName is set, emit ONLY that 1 live body!
      let dirTransitPoints = [];
      if (spotlight.focusedTransitName && focusedPlanetObj) {
        dirTransitPoints = [{ label: focusedPlanetObj.name, lonDeg: focusedPlanetObj.eclLonDeg, spotlight: true, scale: 1.0 }];
      } else if (Array.isArray(spotlight.focusedTransitNames) && spotlight.focusedTransitNames.length > 0) {
        for (const tName of spotlight.focusedTransitNames) {
          const pObj = freshPlanets.find((b) => b.name === tName && Number.isFinite(b.eclLonDeg));
          if (pObj) dirTransitPoints.push({ label: pObj.name, lonDeg: pObj.eclLonDeg, spotlight: true, scale: 1.0 });
        }
      } else if (dirBeam && beamFromLon !== null) {
        dirTransitPoints = [{ label: dirBeam.fromBody, lonDeg: beamFromLon, spotlight: true, scale: 1.0 }];
      } else if (beat?.realDate && rdRes?.liveObj && Number.isFinite(rdRes.liveObj.eclLonDeg)) {
        dirTransitPoints = [{ label: rdRes.liveObj.name, lonDeg: rdRes.liveObj.eclLonDeg, spotlight: true, scale: 1.0 }];
      } else if (layerMode === "live" || layerMode === "dual_transit") {
        dirTransitPoints = freshPlanets
          .filter((b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg) && evalEclipticDiscUv(b.eclLonDeg, dirLst).visible)
          .map((b) => ({ label: b.name, lonDeg: b.eclLonDeg, spotlight: true, scale: 1.0 }));
      }

      const dirBeams = [];
      if (dirBeam && beamFromLon !== null && beamToLon !== null) {
        dirBeams.push({
          fromLonDeg: beamFromLon,
          toLonDeg: beamToLon,
          aspectName: dirBeam.aspectName || "Aspect",
          angleDeg: toFiniteNumberOrNull(dirBeam.angleDeg) ?? undefined,
          tone: (dirBeam.angleDeg === 90 || dirBeam.angleDeg === 180) ? "tension" : "harmony",
        });
      } else if (beat?.realDate && rdRes?.liveObj && toFiniteNumberOrNull(beat.realDate.natalLon) !== null && Number.isFinite(rdRes.liveObj.eclLonDeg)) {
        dirBeams.push({
          fromLonDeg: rdRes.liveObj.eclLonDeg,
          toLonDeg: toFiniteNumberOrNull(beat.realDate.natalLon),
          aspectName: beat.realDate.aspectName || "Aspect",
          angleDeg: toFiniteNumberOrNull(beat.realDate.aspectAngle) ?? undefined,
          tone: (beat.realDate.aspectAngle === 90 || beat.realDate.aspectAngle === 180) ? "tension" : "harmony",
        });
      }

      const revealStage = dirBeams.length > 0
        ? 3
        : (dirTransitPoints.length > 0 ? 2 : (dirNatalAnchors.length > 0 ? 1 : 0));

      const dirSpec = {
        mode: "natal_transits",
        natalAnchors: dirNatalAnchors,
        transitPoints: dirTransitPoints,
        beams: dirBeams,
        focusedTransitName: spotlight.focusedTransitName || null,
        focusedNatalLabel: spotlight.focusedNatalLabel || null,
        lonADeg: beamToLon ?? toFiniteNumberOrNull(beat?.realDate?.natalLon) ?? undefined,
        lonBDeg: beamFromLon ?? toFiniteNumberOrNull(rdRes?.liveObj?.eclLonDeg) ?? undefined,
        angleDeg: toFiniteNumberOrNull(dirBeam?.angleDeg ?? beat?.realDate?.aspectAngle) ?? undefined,
        aspectName: dirBeam?.aspectName || beat?.realDate?.aspectName || undefined,
        revealStage,
        natalIgnitePulse: layerMode === "birth",
        natalAlpha: layerMode === "live" ? 0.35 : 1.0,
        spotlight: Boolean(spotlight.focusedTransitName || dirTransitPoints.length > 0 || dirBeams.length > 0),
        forceCyanRings: dirTransitPoints.length > 0,
        animateBeams: dirBeams.length > 0,
        drawLiveCompass: Boolean(beat?.stage?.drawLiveCompass || (dirBeams.length > 0 && toFiniteNumberOrNull(dirBeam?.angleDeg ?? beat?.realDate?.aspectAngle) !== null)),
        suppressAnchorLabels: Boolean(beat?.realDate && (beat.realDate.natalLabel || beat.realDate.liveLabel)),
        cuspGate: beat?.stage?.mode === "cusp_gate" ? (beat?.stage?.cusp || null) : null,
        showEclipticClock: Boolean(spotlight.showEclipticTrack || layerMode === "ecliptic" || beat?.stage?.showEclipticClock),
        tropicalWedges,
        dimBackground,
        starDimFactor,
        paused: shouldPauseDemo,
      };
      if (activeDemo) activeDemo.lastSpec = dirSpec;
      engine.setSkyDemo?.(dirSpec);
      guidedState.autoOffHorizonBeacons = collectAutoOffHorizonBeacons(beat, directive, freshPlanets, rdRes);
      if (!hasRimBeacon && guidedState.autoOffHorizonBeacons.length > 0) {
        const primaryOff = guidedState.autoOffHorizonBeacons[0];
        const offVec = primaryOff?.lonDeg != null
          ? eclipticLonLatToJ2000Vec(
              primaryOff.lonDeg,
              0,
              currentSkyState?.timeState?.jdUtc,
              currentSkyState?.timeState?.obliquityDeg
            )
          : null;
        if (offVec) {
          engine.setHorizonPull?.({ vec: offVec, tone: "cyan", label: primaryOff.bodyName });
        }
      }
      applyGuidedCameraForBeat(beat, { lstOverride: dirLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      syncGuidedInstrumentWings(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // Non-directive beat: ALWAYS clear any lingering below-horizon rim beacon
    engine.setHorizonPull?.(null);
    guidedState.activeRimBeacon = null;

    // Real-Date Star Map Jump: if beat specifies `beat.realDate`, switch the 3D sky to that exact verified date!
    if (beat?.realDate) {
      restoreMoonTimelapseIfActive();
      const rdRes = applyGuidedRealDate(beat.realDate);
      const rd = beat.realDate;
      const liveObj = rdRes?.liveObj || null;
      const natalLon = toFiniteNumberOrNull(rd.natalLon);
      const liveLon = toFiniteNumberOrNull(liveObj?.eclLonDeg);
      if (!guidedState.detailedSkyView) {
        const ids = [];
        if (liveObj?.entityIndex != null) ids.push(liveObj.entityIndex);
        const liveHostIau = Array.isArray(liveObj?.j2000Vec) ? resolveTruthfulIauHostEntity(liveObj.j2000Vec) : null;
        if (liveHostIau != null && !ids.includes(liveHostIau)) ids.push(liveHostIau);
        if (ids.length) replaceAtlasStack(ids, ids[0], { preserveReadingContext: true });
        else clearAllIsolation();
      }
      const natalAnchors = natalLon !== null
        ? [{ label: rd.natalLabel || "Natal Point", lonDeg: natalLon }]
        : [];
      const transitPoints = liveLon !== null
        ? [{ label: rd.liveBody, lonDeg: liveLon, spotlight: true, scale: 1.0 }]
        : [];
      const beams = natalLon !== null && liveLon !== null
        ? [{
            fromLonDeg: liveLon,
            toLonDeg: natalLon,
            aspectName: rd.aspectName || "Trine",
            angleDeg: rd.aspectAngle ?? 120,
            tone: (rd.aspectAngle === 90 || rd.aspectAngle === 180) ? "tension" : "harmony",
          }]
        : [];
      const spec = {
        mode: "natal_transits",
        natalAnchors,
        transitPoints,
        beams,
        lonADeg: natalLon,
        lonBDeg: liveLon,
        angleDeg: rd.aspectAngle ?? 120,
        aspectName: rd.aspectName || "Trine",
        revealStage: 3,
        natalAlpha: 1.0,
        animateBeams: true,
        spotlight: true,
        forceCyanRings: true,
        tropicalWedges: validateTropicalWedgesForDemo(beat?.stage?.tropicalWedges),
        dimBackground: !guidedState.detailedSkyView,
        paused: shouldPauseDemo,
      };
      if (activeDemo) activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);
      setGuidedPortalState("off");
      applyGuidedCameraForBeat(beat, { immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    } else if (guidedState.realDateActive) {
      restoreGuidedRealDateIfActive();
    }

    // Apply declarative in-circle mechanical portal if specified on beat (unless user manually overrode it)
    let beatPortalKind = beat?.portal?.kind || (step?.useOrreryPortal ? "retrograde" : "off");
    if (guidedState.manualPortalOverride === "off") beatPortalKind = "off";
    else if (guidedState.manualPortalOverride === "planetary_pace") beatPortalKind = "planetary_pace";
    if (beatPortalKind === "off") {
      setGuidedPortalState("off");
    } else if (beatPortalKind === "planetary_pace") {
      setGuidedPortalState("planetary_pace", { phaseFrac: curFrac, activeFocus: beat?.portal?.focus || "both" });
    } else if (beatPortalKind === "aspect_hinge") {
      setGuidedPortalState("aspect_hinge", {
        angleDeg: beat?.portal?.angleDeg ?? beat?.aspectAngle ?? step?.aspectAngle ?? 0,
        fromAngleDeg: beat?.portal?.fromAngleDeg,
        storyStage: beat?.portal?.storyStage || null,
        goldLabel: beat?.portal?.goldLabel,
        blueLabel: beat?.portal?.blueLabel,
        footTitle: beat?.portal?.footTitle,
        footSub: beat?.portal?.footSub,
        aspectName: beat?.aspectName ?? step?.aspectName ?? "Conjunction",
        sweepFrac: beat?.portal?.storyStage ? 0.02 : 0.12,
        startAngleDeg: beat?.portal?.storyStage ? 0 : 315,
      });
    } else if (beatPortalKind === "retrograde") {
      setGuidedPortalState("retrograde", {
        u: beat?.portal?.u ?? 0.36,
        stepMode: beat?.portal?.stepMode || "overtake",
        planetName: beat?.portal?.planetName || beat?.stage?.planetName || "Jupiter",
        signName: beat?.portal?.signName || beat?.stage?.signName || beat?.collar?.signName || "Leo",
        isInferiorPlanet: Boolean(beat?.portal?.isInferiorPlanet),
      });
    }

    let targetLstOverride = null;
    const isNoon = Boolean(birthProfile?.timeUnknown || !natalChart?.risingSign);

    // LESSON I · STEP 0 (Welcome to Pathfindr): Beat 0 serene unobstructed sky -> Beat 1 Gold Birth Diamonds ONLY -> Beat 2 Glowing Cyan Live Planets!
    if (lesson.kind === "formula" && stepIdx === 0) {
      const natalAnchors = [];
      if (natalChart?.sunSign) natalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
      if (natalChart?.moonSign) natalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
      if (!isNoon && natalChart?.risingSign) natalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
      const transitPoints = allPlanets
        .filter((b) => Number.isFinite(b.eclLonDeg) && b.name !== "Sun")
        .map((b) => ({ label: b.name, lonDeg: b.eclLonDeg, spotlight: beatIdx >= 2, scale: 1.24 }));
      if (!guidedState.detailedSkyView) clearAllIsolation();
      if (beatIdx === 0) {
        engine.setSkyDemo?.({
          mode: "natal_transits",
          natalAnchors: [],
          transitPoints: [],
          beams: [],
          revealStage: 0,
          dimBackground: false,
          paused: shouldPauseDemo,
        });
      } else {
        engine.setSkyDemo?.({
          mode: "natal_transits",
          natalAnchors,
          transitPoints: beatIdx >= 2 ? transitPoints : [],
          beams: [],
          revealStage: beatIdx >= 2 ? 2 : 1,
          natalIgnitePulse: beatIdx === 1,
          natalAlpha: beatIdx >= 2 ? 0.35 : 1.0,
          spotlight: beatIdx >= 2,
          dimBackground: false,
          paused: shouldPauseDemo,
        });
      }
      applyGuidedCameraForBeat(beat, { immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON I · STEP 1 (The Planets): ONE SINGLE FIXED STARFIELD across ALL 5 beats (Sun, Mercury, Venus & Jupiter ALL above horizon!)
    // Beat 0: Clean fixed stars + golden track -> Beat 1: Sun & Moon -> Beat 2: Mercury -> Beat 3: Venus -> Beat 4: Live Jupiter Blue Ring!
    if (lesson.kind === "formula" && stepIdx === 1) {
      const findP = (name) => allPlanets.find((b) => b.name === name && Number.isFinite(b.eclLonDeg)) || null;
      const fallbackP = allPlanets.find((b) => b.visible && b.name !== "Sun" && Number.isFinite(b.eclLonDeg)) || allPlanets[0];
      const triadLons = ["Sun", "Mercury", "Venus", "Jupiter"]
        .map((n) => findP(n)?.eclLonDeg)
        .filter((v) => Number.isFinite(v));
      if (activeDemo && activeDemo.meta && activeDemo.meta.lockedStepLst == null && triadLons.length) {
        activeDemo.meta.lockedStepLst = setGuidedSkyTargetLons(triadLons, {
          immediate: true,
          durationSec: 0,
        });
      }
      targetLstOverride = activeDemo?.meta?.lockedStepLst ?? null;

      if (beatIdx === 0) {
        if (!guidedState.detailedSkyView) clearAllIsolation();
        engine.setSkyDemo?.({
          mode: "natal_transits",
          showEclipticClock: true,
          natalAnchors: [],
          transitPoints: [],
          beams: [],
          revealStage: 0,
          dimBackground: false,
          paused: shouldPauseDemo,
        });
      } else if (beatIdx === 1) {
        const sunP = findP("Sun") || fallbackP;
        const moonP = findP("Moon");
        if (sunP) focusWithHostConstellation(sunP);
        const pts = [];
        if (sunP) pts.push({ label: "Sun", lonDeg: sunP.eclLonDeg, spotlight: true, scale: 1.28 });
        if (moonP && moonP.visible) pts.push({ label: "Moon", lonDeg: moonP.eclLonDeg, spotlight: true, scale: 1.22 });
        engine.setSkyDemo?.({
          mode: "natal_transits",
          natalAnchors: [],
          transitPoints: pts,
          beams: [],
          revealStage: 2,
          spotlight: true,
          dimBackground: !guidedState.detailedSkyView,
          paused: shouldPauseDemo,
        });
      } else {
        const targetName = beatIdx === 2 ? "Mercury" : beatIdx === 3 ? "Venus" : "Jupiter";
        const pObj = findP(targetName) || fallbackP;
        if (pObj) {
          focusWithHostConstellation(pObj);
          engine.setSkyDemo?.({
            mode: "natal_transits",
            natalAnchors: [],
            transitPoints: [{ label: pObj.name, lonDeg: pObj.eclLonDeg, spotlight: true, scale: beatIdx >= 4 ? 1.52 : 1.30 }],
            beams: [],
            revealStage: 2,
            spotlight: true,
            dimBackground: !guidedState.detailedSkyView,
            paused: shouldPauseDemo,
          });
        }
      }
      applyGuidedCameraForBeat(beat, { lstOverride: targetLstOverride, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON I · STEP 2 (The 30° Sign): ONE SINGLE LOCKED SKY centering 60° (Gemini/Taurus border) so BOTH 30° slices stay high & centered!
    // Beat 0: Wide 1.0x view showing ALL 12 equal 30° divisions -> Beat 1: Zoomed Gemini (lit!) -> Beat 2: Smooth fixed-sky camera glide onto Taurus (lit!)
    if (lesson.kind === "formula" && stepIdx === 2) {
      if (activeDemo && activeDemo.meta && activeDemo.meta.lockedStepLst == null) {
        activeDemo.meta.lockedStepLst = setGuidedSkyTargetLons([60.0], {
          immediate: true,
          durationSec: 0,
        });
      }
      targetLstOverride = activeDemo?.meta?.lockedStepLst ?? null;
      const signIdx = beatIdx === 2 ? 1 : 2;
      const signName = signIdx === 2 ? "Gemini" : "Taurus";
      const startDeg = signIdx * 30;
      if (!guidedState.detailedSkyView) {
        const conEnt = findZodiacConstellationEntity(signName);
        if (conEnt != null) {
          replaceAtlasStack([conEnt], conEnt, { preserveReadingContext: true });
        } else {
          clearAllIsolation();
        }
      }
      engine.setSkyDemo?.({
        mode: "precession",
        signIndex: signIdx,
        signName,
        tropicalStartDeg: startDeg,
        tropicalEndDeg: startDeg + 30,
        showDriftArc: false,
        showPoleCaliper: false,
        showAllTwelveDivisions: beatIdx === 0,
        showRimHighlight: beatIdx === 0,
        highlightLonDeg: beatIdx === 1 ? 88.7 : (startDeg + 15),
        dimBackground: beatIdx >= 1 && !guidedState.detailedSkyView,
        paused: shouldPauseDemo,
      });
      applyGuidedCameraForBeat(beat, { lstOverride: targetLstOverride, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON I · STEP 3 (Collective Sky vs. Your 12 Houses): Beat 0 collective sky -> Beat 1 zooms East Horizon + lights Rising constellation -> Beats 2-3 ease out to full 12-House wheel!
    if (lesson.kind === "formula" && stepIdx === 3) {
      const ascLon = !isNoon ? toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg) : null;
      if (!isNoon && beatIdx >= 1 && ascLon !== null) {
        targetLstOverride = setGuidedSkyTargetLons([ascLon], {
          risingOnEast: true,
          immediate: !guidedState.playing && !manualRetrigger,
          durationSec: 1.45,
          manual: manualRetrigger,
        });
        if (!guidedState.detailedSkyView) {
          const ascVec = resolveNatalJ2000Vec("Ascendant", ascLon)
            || eclipticLonLatToJ2000Vec(ascLon, 0, currentSkyState?.timeState?.jdUtc, currentSkyState?.timeState?.obliquityDeg);
          const risingEnt = ascVec ? resolveTruthfulIauHostEntity(ascVec) : null;
          if (risingEnt != null && beatIdx === 1) {
            replaceAtlasStack([risingEnt], risingEnt, { preserveReadingContext: true });
          } else {
            clearAllIsolation();
          }
        }
      } else if (!guidedState.detailedSkyView) {
        clearAllIsolation();
      }
      guidedState.activeHouseHighlight = isNoon ? null : (beat?.collar?.activeHouse ?? (beatIdx === 2 ? 1 : null));
      applyGuidedCameraForBeat(beat, { lstOverride: targetLstOverride, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON I · STEPS 4 & 5 (Aspects 101 — Progressive Zero-Inversion 2D Sky Compass -> Living Dual-Layer Synthesis!)
    if (lesson.kind === "formula" && (stepIdx === 4 || stepIdx === 5)) {
      if (!guidedState.detailedSkyView) clearAllIsolation();
      if (stepIdx === 5 && beatIdx >= 3) {
        // Finale Synthesis Beat: dissolve back onto full living dual-layer Pathfindr sky (Gold Birth + Glowing Blue Tonight)!
        const natalAnchors = [];
        if (natalChart?.sunSign) natalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
        if (natalChart?.moonSign) natalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
        if (!isNoon && natalChart?.risingSign) natalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
        const transitPoints = allPlanets
          .filter((b) => Number.isFinite(b.eclLonDeg) && b.name !== "Sun")
          .map((b) => ({ label: b.name, lonDeg: b.eclLonDeg, spotlight: true, scale: 1.18 }));
        engine.setSkyDemo?.({
          mode: "natal_transits",
          natalAnchors,
          transitPoints,
          beams: [],
          revealStage: 2,
          natalAlpha: 0.9,
          spotlight: true,
          dimBackground: false,
          paused: shouldPauseDemo,
        });
      } else {
        engine.clearSkyDemo?.();
      }
      applyGuidedCameraForBeat(beat, { immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // DECLARATIVE PERSONALIZED STAGE CHOREOGRAPHY (1:1 Script-to-Visual Lock across ALL Personalized Steps!)
    if (
      beat?.stage &&
      (!beat?.portal?.kind || beat.portal.kind === "off")
    ) {
      const st = beat.stage;
      let stageLst = null;
      const freshPlanets = currentSkyState?.planets || allPlanets;

      // Apply per-beat Sky Veil override (e.g., "zodiac_belt" for Elements / Veil Tour, else "spotlight")
      if (!guidedState.detailedSkyView) {
        engine.setGuidedConstellationVeil?.(st.veilMode || "spotlight");
      }

      // Resolve real daily transit beam if requested (Beat 3 of m1s1, m1s4 Beat 0, m4s1 Beat 1)
      let dailyBeamHit = null;
      if (st.useDailyTransitBeam) {
        const aspectHits = (currentDailyBrief?.highlights || []).filter(
          (h) => h.kind === "aspect" && Number.isFinite(h.transitLonDeg) && Number.isFinite(h.natalLonDeg)
        );
        if (aspectHits.length) {
          dailyBeamHit = aspectHits[0];
        } else if (natalChart?.sunSign && Number.isFinite(natalChart.sunSign.eclLonDeg)) {
          const sunLon = natalChart.sunSign.eclLonDeg;
          const liveNonSun = freshPlanets.filter((b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg));
          if (liveNonSun.length) {
            let bestP = liveNonSun[0];
            let bestArc = 999;
            for (const p of liveNonSun) {
              let d = Math.abs(mod360(p.eclLonDeg) - mod360(sunLon));
              if (d > 180) d = 360 - d;
              if (d < bestArc) { bestArc = d; bestP = p; }
            }
            dailyBeamHit = {
              transitPlanet: bestP.name,
              transitBodyName: bestP.name,
              transitLonDeg: bestP.eclLonDeg,
              natalBodyName: "Sun",
              natalLabel: `${natalChart.sunSign.name} Sun`,
              natalLonDeg: sunLon,
              aspectName: bestArc <= 10 ? "Conjunction" : "Live Sky Angle",
              angleDeg: Math.round(bestArc),
              tone: "harmony",
            };
          }
        }
        guidedState.activeTransitHit = dailyBeamHit;
      }

      // Compute optimal sky rotation longitudes
      let rotLons = Array.isArray(st.rotateToLons)
        ? st.rotateToLons.map(toFiniteNumberOrNull).filter((v) => v !== null)
        : [];
      let rotOpts = {
        immediate: !guidedState.playing && !manualRetrigger,
        durationSec: 1.2,
        manual: manualRetrigger,
      };
      if (st.risingOnEast) rotOpts.risingOnEast = true;

      const focusPlanetObj = st.focusPlanet
        ? freshPlanets.find((b) => b.name === st.focusPlanet && Number.isFinite(b.eclLonDeg))
        : null;

      if (dailyBeamHit && !rotLons.length) {
        rotLons = [dailyBeamHit.transitLonDeg, dailyBeamHit.natalLonDeg];
        let d = Math.abs(mod360(dailyBeamHit.transitLonDeg) - mod360(dailyBeamHit.natalLonDeg));
        if (d > 180) d = 360 - d;
        if (d > 145) rotOpts.isOpposition = true;
      } else if (st.rotateToLivePlanets && !rotLons.length) {
        const livePool = freshPlanets.filter((b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg));
        if (livePool.length) {
          // Pick tightest cluster of live planets within a 110° window so 3-6 glowing blue rings sit high above horizon!
          let bestCluster = [livePool[0].eclLonDeg];
          for (const anchor of livePool) {
            const group = livePool
              .filter((p) => {
                let d = Math.abs(mod360(p.eclLonDeg) - mod360(anchor.eclLonDeg));
                if (d > 180) d = 360 - d;
                return d <= 60;
              })
              .map((p) => p.eclLonDeg);
            if (group.length > bestCluster.length) bestCluster = group;
          }
          rotLons = bestCluster.slice(0, 4);
        }
      } else if (focusPlanetObj && !rotLons.length) {
        rotLons = [focusPlanetObj.eclLonDeg];
      }

      if (rotLons.length === 1 && !rotOpts.risingOnEast && Array.isArray(st.highlightConstellations) && st.highlightConstellations.length === 1) {
        const cLon = getConstellationCentroidEclLon(st.highlightConstellations[0]);
        if (Number.isFinite(cLon)) rotLons.push(cLon);
      }

      if (rotLons.length === 2 && !rotOpts.risingOnEast) {
        let d = Math.abs(mod360(rotLons[0]) - mod360(rotLons[1]));
        if (d > 180) d = 360 - d;
        if (d > 145) rotOpts.isOpposition = true;
      }

      if (rotLons.length) {
        stageLst = setGuidedSkyTargetLons(rotLons, rotOpts);
      }

      // Highlight spoken constellations & live planets (never dim the active live planet!)
      if (!guidedState.detailedSkyView) {
        if (st.clearConstellations) {
          clearAllIsolation();
        } else {
          const atlasIds = [];
          if (Array.isArray(st.highlightConstellations)) {
            for (const sName of st.highlightConstellations) {
              const cid = findZodiacConstellationEntity(sName);
              if (cid != null && !atlasIds.includes(cid)) atlasIds.push(cid);
            }
          }
          if (dailyBeamHit) {
            const tpObj = freshPlanets.find((b) => b.name === (dailyBeamHit.transitPlanet || dailyBeamHit.transitBodyName));
            if (tpObj?.entityIndex != null && !atlasIds.includes(tpObj.entityIndex)) atlasIds.push(tpObj.entityIndex);
            const tSign = ZODIAC_SIGNS[Math.floor(mod360(dailyBeamHit.transitLonDeg) / 30) % 12]?.name;
            const nSign = ZODIAC_SIGNS[Math.floor(mod360(dailyBeamHit.natalLonDeg) / 30) % 12]?.name;
            for (const sN of [tSign, nSign]) {
              const cid = sN ? findZodiacConstellationEntity(sN) : null;
              if (cid != null && !atlasIds.includes(cid)) atlasIds.push(cid);
            }
          }
          if (focusPlanetObj) {
            if (focusPlanetObj.entityIndex != null && !atlasIds.includes(focusPlanetObj.entityIndex)) {
              atlasIds.push(focusPlanetObj.entityIndex);
            }
            const hostCid = resolveTruthfulIauHostEntity(focusPlanetObj.j2000Vec);
            if (hostCid != null && !atlasIds.includes(hostCid)) atlasIds.push(hostCid);
          }
          if (atlasIds.length) {
            replaceAtlasStack(atlasIds, atlasIds[0], { preserveReadingContext: true });
          } else {
            clearAllIsolation();
          }
        }
      }

      // Specialized 3D Sky Modes ("houses", "elements", "aspect") OR dual-layer "natal_transits"
      if (st.mode === "houses" && !birthProfile?.timeUnknown && natalChart?.risingSign) {
        const ascLon = toFiniteNumberOrNull(natalChart.risingSign.eclLonDeg);
        if (ascLon !== null) {
        const houseSpec = {
          mode: "houses",
          ascLonDeg: ascLon,
          mcLonDeg: toFiniteNumberOrNull(natalChart.mcSign?.eclLonDeg) ?? mod360(ascLon + 270),
          activeHouse: st.activeHouse ?? 1,
          dimBackground: st.dimBackground !== false && !guidedState.detailedSkyView,
          paused: shouldPauseDemo,
        };
        if (activeDemo) activeDemo.lastSpec = houseSpec;
        engine.setSkyDemo?.(houseSpec);
        setGuidedPortalState("off");
        applyGuidedCameraForBeat(beat, { lstOverride: stageLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        return;
        }
      }

      if (st.mode === "elements") {
        const elSpec = {
          mode: "elements",
          element: st.element || "Fire",
          signIndices: st.signIndices || [0, 4, 8],
          activeSignIndex: -1,
          dimBackground: st.dimBackground !== false && !guidedState.detailedSkyView,
          paused: shouldPauseDemo,
        };
        if (activeDemo) activeDemo.lastSpec = elSpec;
        engine.setSkyDemo?.(elSpec);
        setGuidedPortalState("off");
        applyGuidedCameraForBeat(beat, { lstOverride: stageLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        return;
      }

      if (st.mode === "precession") {
        const sIdx = Number.isInteger(st.signIndex) ? st.signIndex : 0;
        const sName = st.signName || ZODIAC_SIGNS[sIdx]?.name || "Aries";
        const precSpec = {
          mode: "precession",
          signIndex: sIdx,
          signName: sName,
          tropicalStartDeg: sIdx * 30,
          tropicalEndDeg: sIdx * 30 + 30,
          showDriftArc: Boolean(st.timeTravel),
          driftSpanDeg: 30.4,
          driftFrac: st.timeTravel ? curFrac : 0.0,
          animateSweep: false,
          showRimHighlight: false,
          dimBackground: st.dimBackground !== false && !guidedState.detailedSkyView,
          paused: shouldPauseDemo,
        };
        if (activeDemo) {
          activeDemo.kind = "precession";
          activeDemo.lastSpec = precSpec;
        }
        engine.setSkyDemo?.(precSpec);
        if (st.timeTravel) {
          applyPrecessionEpochAtFrac(curFrac, { force: true });
        } else {
          restorePrecessionIfActive();
        }
        setGuidedPortalState("off");
        applyGuidedCameraForBeat(beat, { lstOverride: stageLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        return;
      }

      if (st.mode === "aspect") {
        const lonA = Number.isFinite(natalChart?.sunSign?.eclLonDeg) ? natalChart.sunSign.eclLonDeg : getVisibleEclipticAnchorDeg();
        const ang = toFiniteNumberOrNull(st.angleDeg) ?? 60;
        const lonB = mod360(lonA + ang);
        const aspLst = setGuidedSkyTargetLons([lonA, lonB], { immediate: !guidedState.playing && !manualRetrigger, durationSec: 1.2, manual: manualRetrigger });
        const aspSpec = {
          mode: "aspect",
          lonADeg: lonA,
          lonBDeg: lonB,
          angleDeg: ang,
          aspectName: st.aspectName || "Sextile",
          dimBackground: st.dimBackground !== false && !guidedState.detailedSkyView,
          paused: shouldPauseDemo,
        };
        if (activeDemo) activeDemo.lastSpec = aspSpec;
        engine.setSkyDemo?.(aspSpec);
        setGuidedPortalState("off");
        applyGuidedCameraForBeat(beat, { lstOverride: aspLst, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
        syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
        return;
      }

      // Standard dual-layer natal_transits choreography
      let stageNatalAnchors = [];
      const focusContrastLon = toFiniteNumberOrNull(st.focusContrastLon);
      const focusNatalLon = toFiniteNumberOrNull(st.focusNatalLon);
      if (focusContrastLon !== null) {
        // Hypothetical comparison sign: NO fake gold birth diamond!
        stageNatalAnchors = [];
      } else if (focusNatalLon !== null) {
        stageNatalAnchors = [{ label: st.focusNatalLabel || "Natal Point", lonDeg: focusNatalLon }];
      } else if (dailyBeamHit) {
        stageNatalAnchors = [{ label: dailyBeamHit.natalLabel || dailyBeamHit.natalBodyName || "Natal Point", lonDeg: dailyBeamHit.natalLonDeg }];
      } else {
        const allowBodies = Array.isArray(st.natalBodies) ? new Set(st.natalBodies) : null;
        if ((!allowBodies || allowBodies.has("Sun")) && natalChart?.sunSign && Number.isFinite(natalChart.sunSign.eclLonDeg)) {
          stageNatalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
        }
        if ((!allowBodies || allowBodies.has("Moon")) && natalChart?.moonSign && Number.isFinite(natalChart.moonSign.eclLonDeg)) {
          stageNatalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
        }
        if ((!allowBodies || allowBodies.has("Rising")) && !birthProfile?.timeUnknown && natalChart?.risingSign && Number.isFinite(natalChart.risingSign.eclLonDeg)) {
          stageNatalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
        }
      }

      const rStage = toFiniteNumberOrNull(st.revealStage) ?? 1;
      let stageTransitPoints = [];
      if (focusContrastLon !== null) {
        stageTransitPoints = [{ label: st.focusContrastLabel || "Compare", lonDeg: focusContrastLon, spotlight: true, scale: 1.44 }];
      } else if (rStage >= 2) {
        if (dailyBeamHit) {
          stageTransitPoints = [{ label: dailyBeamHit.transitBodyName || dailyBeamHit.transitPlanet || "Planet", lonDeg: dailyBeamHit.transitLonDeg, spotlight: true, scale: 1.44 }];
        } else if (focusPlanetObj) {
          stageTransitPoints = [{ label: focusPlanetObj.name, lonDeg: focusPlanetObj.eclLonDeg, spotlight: true, scale: 1.48 }];
        } else {
          const targetVis = freshPlanets.filter(
            (b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg) && evalEclipticDiscUv(b.eclLonDeg, stageLst).visible
          );
          const pool = targetVis.length ? targetVis : freshPlanets.filter((b) => b.name !== "Sun" && Number.isFinite(b.eclLonDeg));
          stageTransitPoints = pool.map((b) => ({
            label: b.name,
            lonDeg: b.eclLonDeg,
            spotlight: true,
            scale: 1.32,
          }));
        }
      }

      let stageBeams = [];
      if (rStage >= 3 && dailyBeamHit) {
        const beamAngleDeg = toFiniteNumberOrNull(dailyBeamHit.angleDeg);
        stageBeams = [{
          fromLonDeg: dailyBeamHit.transitLonDeg,
          toLonDeg: dailyBeamHit.natalLonDeg,
          aspectName: dailyBeamHit.aspectName || "Aspect",
          ...(beamAngleDeg !== null ? { angleDeg: beamAngleDeg } : {}),
          tone: dailyBeamHit.tone || "harmony",
        }];
      }

      const stageSpec = {
        mode: "natal_transits",
        natalAnchors: rStage >= 1 ? stageNatalAnchors : [],
        transitPoints: stageTransitPoints,
        beams: stageBeams,
        lonADeg: dailyBeamHit?.natalLonDeg,
        lonBDeg: dailyBeamHit?.transitLonDeg,
        revealStage: rStage,
        natalIgnitePulse: Boolean(st.natalIgnitePulse),
        natalAlpha: toFiniteNumberOrNull(st.natalAlpha) ?? 1.0,
        spotlight: Boolean(st.spotlight || st.forceCyanRings || rStage >= 2),
        forceCyanRings: Boolean(st.forceCyanRings || rStage >= 2),
        animateBeams: Boolean(st.animateBeams),
        showEclipticClock: Boolean(st.showEclipticClock),
        tropicalWedges: validateTropicalWedgesForDemo(st.tropicalWedges),
        dimBackground: st.dimBackground !== false && !guidedState.detailedSkyView,
        paused: shouldPauseDemo,
      };
      if (activeDemo) activeDemo.lastSpec = stageSpec;
      engine.setSkyDemo?.(stageSpec);
      setGuidedPortalState("off");
      applyGuidedCameraForBeat(beat, {
        lstOverride: stageLst,
        immediate: !guidedState.playing && !manualRetrigger,
        manual: manualRetrigger,
      });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // Staged reveal fallback ONLY for bare natal_transits beats with zero sceneDirective/stage/portal/realDate
    if (
      lesson.kind === "natal_transits" &&
      stepIdx === 0 &&
      activeDemo?.lastSpec &&
      guidedState.lessonIdx === 0 &&
      !beat?.sceneDirective &&
      !beat?.stage &&
      !beat?.realDate &&
      (!beat?.portal?.kind || beat.portal.kind === "off")
    ) {
      const stage = beatIdx === 0 ? 1 : Math.min(3, beatIdx);
      engine.setSkyDemo?.({
        ...activeDemo.lastSpec,
        revealStage: stage,
        natalIgnitePulse: beatIdx === 1,
        natalAlpha: beatIdx === 2 ? 0.55 : 1.0,
        animateBeams: beatIdx >= 3,
        dimBackground: !guidedState.detailedSkyView,
        paused: shouldPauseDemo,
      });
      applyGuidedCameraForBeat(beat, { immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON VI (Elements): Declaratively spotlight the exact active sign named on the beat!
    if (lesson.kind === "elements") {
      const elStep = ELEMENT_TOUR_STEPS[stepIdx % ELEMENT_TOUR_STEPS.length];
      const signIds = elStep?.signIndices || [];
      const activeSignName = beat?.collar?.activeSign || null;
      const activePos = activeSignName
        ? signIds.findIndex((si) => ZODIAC_SIGNS[si]?.name?.toLowerCase() === activeSignName.toLowerCase())
        : -1;
      if (!guidedState.detailedSkyView) {
        if (activePos >= 0 && activePos < signIds.length) {
          const conEnt = findZodiacConstellationEntity(ZODIAC_SIGNS[signIds[activePos]]?.name);
          if (conEnt != null) replaceAtlasStack([conEnt], conEnt, { preserveReadingContext: true });
        } else {
          clearAllIsolation();
        }
      }
      if (activeDemo?.lastSpec) {
        const nextSpec = {
          ...activeDemo.lastSpec,
          activeSignIndex: activePos >= 0 && activePos < signIds.length ? activePos : -1,
          keepElapsed: true,
        };
        activeDemo.lastSpec = nextSpec;
        engine.setSkyDemo?.(nextSpec);
      }
      applyGuidedCameraForBeat(beat, { immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
      syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
      return;
    }

    // LESSON IV (Retrograde): Constrain L4S1 to eastward prograde glide & L4S4 to station-direct exit!
    if (lesson.kind === "retrograde" && (stepIdx === 0 || stepIdx === 3) && activeDemo?.lastSpec) {
      const nextSpec = {
        ...activeDemo.lastSpec,
        clampPhase: stepIdx === 0 ? "forward_in" : "station_dir",
        paused: shouldPauseDemo,
        keepElapsed: true,
      };
      activeDemo.lastSpec = nextSpec;
      engine.setSkyDemo?.(nextSpec);
    }

    // LESSON V · STEP 0 (Signs vs Stars — Equinox Anchor): Light up Aries stars & keep full pole-to-bracket wedge visible inside viewport!
    if (lesson.kind === "precession" && stepIdx === 0) {
      if (!guidedState.detailedSkyView) {
        const ariesEnt = findZodiacConstellationEntity("Aries");
        if (ariesEnt != null) replaceAtlasStack([ariesEnt], ariesEnt, { preserveReadingContext: true });
      }
    }

    // Personalized Tour visibility guard: rotate sky above horizon whenever a non-realDate beat focuses a planet or zodiac slice!
    if (!beat?.realDate && targetLstOverride == null) {
      const fTok = String(beat?.camera?.focus || "");
      let focusLon = null;
      if (fTok.startsWith("planet:")) {
        const pName = fTok.slice(7);
        const pObj = allPlanets.find((b) => b.name === pName && Number.isFinite(b.eclLonDeg));
        if (pObj && !pObj.visible) focusLon = pObj.eclLonDeg;
      } else if (fTok.startsWith("sign_slice:")) {
        const sName = fTok.slice(11).toLowerCase();
        const sIdx = ZODIAC_SIGNS.findIndex((s) => s.name.toLowerCase() === sName);
        if (sIdx >= 0) {
          const midLon = sIdx * 30 + 15;
          if (!evalEclipticDiscUv(midLon).visible) focusLon = midLon;
        }
      }
      if (Number.isFinite(focusLon)) {
        targetLstOverride = setGuidedSkyTargetLons([focusLon], {
          immediate: !guidedState.playing && !manualRetrigger,
          durationSec: 1.25,
          manual: manualRetrigger,
        });
      }
    }

    // Default declarative camera + collar sync for Lesson II S2, Lesson III (Aspects), Lesson IV (Retrograde), Lesson V (Precession)
    applyGuidedCameraForBeat(beat, { lstOverride: targetLstOverride, immediate: !guidedState.playing && !manualRetrigger, manual: manualRetrigger });
    syncGuidedCollar(lesson, step, beat, curFrac, { force: true });
  }

  function resolveBeatIndexForStep(step, curSec, durSec) {
    const beats = Array.isArray(step?.beats) ? step.beats : [];
    if (!beats.length) return 0;
    const frac = durSec > 0 ? Math.max(0, Math.min(1, curSec / durSec)) : 0;
    let idx = 0;
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const hit = b.atFrac != null ? frac >= b.atFrac : curSec >= (b.estSec ?? b.atSec ?? 0);
      if (hit) idx = i;
    }
    return idx;
  }

  function stepGuidedChoreography(dtSec) {
    if (!isGuidedTourOpen) return;
    // Always keep music ducking & fade live (including during Outro Finale!)
    updateGuidedMusicGain(dtSec);
    if (guidedState.completed) return;

    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    const step = lesson?.steps?.[guidedState.stepIdx];
    if (!lesson || !step) return;

    const pace = guidedState.paceRate || 1.0;
    const dur = getCurrentStepDuration();
    guidedState.stepDurationSec = dur;

    if (guidedState.playing && !guidedState.isScrubbing && !guidedState.loadingAudio) {
      const expectedUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
      if (
        guidedPendingSeekSec == null &&
        guidedAudio &&
        expectedUrl &&
        guidedLoadedClipUrl === expectedUrl &&
        !guidedAudio.paused &&
        guidedAudio.readyState >= 2 &&
        Number.isFinite(guidedAudio.currentTime)
      ) {
        const aTime = guidedAudio.currentTime;
        const nowMs = performance.now();
        if (guidedState._lastAudioTime === aTime) {
          if (guidedState._audioStallStartMs == null) guidedState._audioStallStartMs = nowMs;
        } else {
          guidedState._lastAudioTime = aTime;
          guidedState._audioStallStartMs = null;
        }
        const stalled = guidedState._audioStallStartMs != null && (nowMs - guidedState._audioStallStartMs) > 420;
        guidedState.stepElapsedSec = stalled
          ? Math.min(dur, guidedState.stepElapsedSec + dtSec * pace)
          : aTime;
      } else {
        guidedState._audioStallStartMs = null;
        guidedState.stepElapsedSec = Math.min(dur, guidedState.stepElapsedSec + dtSec * pace);
      }
    }

    const cur = guidedState.stepElapsedSec;
    const frac = Math.max(0, Math.min(1, dur > 0 ? cur / dur : 0));
    syncGuidedScrubberUi(cur, dur);

    // Resolve beat index FIRST so portals, collar & clock NEVER flash/reset/loop-back across beat transitions!
    const targetBeat = resolveBeatIndexForStep(step, cur, dur);
    if (targetBeat !== guidedState.beatIdx) {
      guidedState.beatIdx = targetBeat;
      guidedState.manualPortalOverride = null;
      const beat = step.beats?.[targetBeat] || null;
      updateGuidedBoardForBeat(step, beat, frac, { animateChalk: !guidedState.isScrubbing });
      applyGuidedBeat(lesson, guidedState.stepIdx, targetBeat, { frac });
    }

    // Live 2,200-year precession epoch animation during Lesson V Step 2 OR personalized Precession timeTravel beat!
    const curBeat = step.beats?.[Math.max(0, guidedState.beatIdx)] || step.beats?.[0] || null;
    if ((lesson.kind === "precession" && guidedState.stepIdx === 1) || Boolean(curBeat?.stage?.mode === "precession" && curBeat?.stage?.timeTravel)) {
      applyPrecessionEpochAtFrac(frac);
    }

    // Live Full-Size In-Circle Mechanical Portals (Retrograde Orrery, Planetary Pace, Aspect Hinge)!
    if (!guidedState.detailedSkyView) {
      if (guidedState.manualPortalOverride === "off") {
        setGuidedPortalState("off");
      } else if (guidedState.manualPortalOverride && typeof guidedState.manualPortalOverride === "object" && guidedState.manualPortalOverride.kind === "aspect_hinge") {
        const elap = (performance.now() - guidedState.manualPortalOverride.startMs) / 1000.0;
        const pFrac = Math.min(1, elap / (guidedState.manualPortalOverride.glideSec || 1.8));
        setGuidedPortalState("aspect_hinge", {
          angleDeg: guidedState.manualPortalOverride.angleDeg,
          fromAngleDeg: guidedState.manualPortalOverride.fromAngleDeg,
          storyStage: guidedState.manualPortalOverride.storyStage || null,
          goldLabel: guidedState.manualPortalOverride.goldLabel,
          blueLabel: guidedState.manualPortalOverride.blueLabel,
          footTitle: guidedState.manualPortalOverride.footTitle,
          footSub: guidedState.manualPortalOverride.footSub,
          aspectName: guidedState.manualPortalOverride.aspectName,
          sweepFrac: pFrac,
          startAngleDeg: guidedState.manualPortalOverride.storyStage ? 0 : 315,
        });
        if (pFrac >= 1) guidedState.manualPortalOverride = null;
      } else if (guidedState.manualPortalOverride && typeof guidedState.manualPortalOverride === "object" && guidedState.manualPortalOverride.kind === "retrograde") {
        const elap = (performance.now() - guidedState.manualPortalOverride.startMs) / 1000.0;
        const pFrac = Math.min(1, elap / 2.2);
        const sIdx = guidedState.manualPortalOverride.stepIdx;
        const uOrr = sIdx === 1 ? (0.08 + pFrac * (0.357 - 0.08)) : (0.357 + pFrac * (0.72 - 0.357));
        setGuidedPortalState("retrograde", {
          u: uOrr,
          stepMode: sIdx === 1 ? "station_rx" : "overtake",
          planetName: guidedState.manualPortalOverride.planetName || "Jupiter",
          signName: guidedState.manualPortalOverride.signName || "Cancer",
          isInferiorPlanet: Boolean(guidedState.manualPortalOverride.isInferiorPlanet),
        });
        if (pFrac >= 1) guidedState.manualPortalOverride = null;
      } else if (step.useOrreryPortal || curBeat?.portal?.kind === "retrograde") {
        let localOrrFrac = Math.min(1, frac / 0.72);
        if (curBeat?.portal?.kind === "retrograde") {
          const bIdx = Math.max(0, guidedState.beatIdx);
          const bStart = curBeat.atFrac != null ? curBeat.atFrac : 0;
          const nextBeat = step.beats?.[bIdx + 1];
          const bEnd = nextBeat?.atFrac != null ? nextBeat.atFrac : 0.92;
          localOrrFrac = Math.max(0, Math.min(1, (frac - bStart) / Math.max(0.12, bEnd - bStart)));
        }
        const uOrr = 0.20 + localOrrFrac * (0.78 - 0.20);
        setGuidedPortalState("retrograde", {
          u: uOrr,
          stepMode: curBeat?.portal?.stepMode || (guidedState.stepIdx === 1 ? "station_rx" : "overtake"),
          planetName: curBeat?.portal?.planetName || "Jupiter",
          signName: curBeat?.portal?.signName || "Cancer",
          isInferiorPlanet: Boolean(curBeat?.portal?.isInferiorPlanet),
        });
      } else if (guidedState.manualPortalOverride === "planetary_pace" || curBeat?.portal?.kind === "planetary_pace") {
        const pFrac = (guidedState.playing || guidedState.manualPortalOverride === "planetary_pace")
          ? ((performance.now() * 0.00018 * pace) % 1)
          : frac;
        setGuidedPortalState("planetary_pace", { phaseFrac: pFrac, activeFocus: curBeat?.portal?.focus || "both" });
      } else if (curBeat?.portal?.kind === "aspect_hinge") {
        const beatStart = curBeat.atFrac != null ? curBeat.atFrac * dur : (curBeat.estSec || 0);
        const glideSec = curBeat.portal.glideSec || (curBeat.portal.storyStage ? 2.2 : 2.2);
        const localFrac = guidedState.playing
          ? Math.min(1, Math.max(0.02, (cur - beatStart) / glideSec))
          : 1.0;
        setGuidedPortalState("aspect_hinge", {
          angleDeg: curBeat.portal.angleDeg ?? curBeat.aspectAngle ?? 0,
          fromAngleDeg: curBeat.portal.fromAngleDeg,
          storyStage: curBeat.portal.storyStage || null,
          goldLabel: curBeat.portal.goldLabel,
          blueLabel: curBeat.portal.blueLabel,
          footTitle: curBeat.portal.footTitle,
          footSub: curBeat.portal.footSub,
          aspectName: curBeat.aspectName ?? step.aspectName ?? "Conjunction",
          sweepFrac: localFrac,
          startAngleDeg: curBeat.portal.storyStage ? 0 : 315,
        });
      }
    }

    // Dynamic 12-House cardinal cycling on Lesson I Step 4 Beat 3 ("self, home, partnership, or career")!
    if (lesson.kind === "formula" && guidedState.stepIdx === 3 && curBeat?.collar?.cycleHouses) {
      const houses = curBeat.collar.cycleHouses;
      const beatStart = curBeat.atFrac != null ? curBeat.atFrac * dur : (curBeat.estSec || 20.4);
      const span = Math.max(1.5, dur - beatStart);
      const localT = Math.max(0, Math.min(0.999, (cur - beatStart) / span));
      const hVal = houses[Math.min(houses.length - 1, Math.floor(localT * houses.length))];
      if (hVal !== guidedState.activeHouseHighlight) {
        guidedState.activeHouseHighlight = hVal;
        const houseLegendKey = { 1: "asc", 4: "ic", 7: "dsc", 10: "mc" }[hVal] || null;
        if (guidedLegendStripEl && houseLegendKey) {
          guidedLegendStripEl.querySelectorAll(".guided-legend-item").forEach((el) => {
            el.classList.toggle("is-beat-active", el.dataset.legendKey === houseLegendKey);
          });
          scrollActiveGuidedLegendIntoView();
        }
        updateGuidedDiagramOnly(step, curBeat, frac);
        syncGuidedCollar(lesson, step, curBeat, frac, { force: true });
      }
    }

    // Continuous live wings & Tarot sync during retrograde, precession, or aspect_hinge playback (ZERO freeze!)
    if ((lesson.kind === "retrograde" || curBeat?.stage?.mode === "retrograde" || curBeat?.portal?.kind === "aspect_hinge") && guidedState.playing && !guidedState.isScrubbing) {
      if (lesson.kind === "retrograde" || curBeat?.stage?.mode === "retrograde") {
        updateGuidedDiagramOnly(step, curBeat, frac);
      }
      syncGuidedInstrumentWings(lesson, step, curBeat, frac);
    }

    // Smooth Ease-In / Ease-Out Internal Aperture Lens Camera & Sky Slew!
    const camRes = guidedCamera.step(dtSec, {
      playing: guidedState.playing && !guidedState.isScrubbing,
      paceRate: pace,
    });
    if (!guidedState.detailedSkyView && camRes.zoomChanged) {
      engine.setZoom?.(camRes.zoom);
      engine.setPan?.(camRes.panX, camRes.panY);
      syncGuidedOrreryBounds();
    }

    // Continuous Variable-Speed Celestial Motion Engine (S-curve ease-in/out slews; freezes instantaneously on Pause!)
    if (
      (guidedState.playing || camRes.manualAnimActive) &&
      !guidedState.isScrubbing &&
      !guidedState.precessionActive &&
      !guidedState.moonTimelapseActive &&
      !guidedState.realDateActive &&
      activeMode === "local" &&
      !isMultiDayMode()
    ) {
      if ((lesson.kind === "elements" || curBeat?.stage?.mode === "elements") && guidedState.playing) {
        if (lesson.kind === "elements") applyElementSweepAtFrac(guidedState.stepIdx, frac);
        syncGuidedInstrumentWings(lesson, step, curBeat, frac);
      } else if (lesson.kind === "formula" && guidedState.stepIdx === 3 && guidedState.beatIdx === 0 && guidedState.playing) {
        let next = (renderedOffset + 10.5 * dtSec * pace) % 1440;
        if (next < 0) next += 1440;
        guidedCamera.setSkyOffset(next);
        targetOffset = next;
        applySkyAtContinuousOffset(next, true, false);
      } else if (camRes.skyChanged && Number.isFinite(camRes.skyOffset)) {
        targetOffset = camRes.skyOffset;
        applySkyAtContinuousOffset(camRes.skyOffset, true, false);
      } else if (guidedState.playing) {
        const driftRate = (lesson.kind === "formula" && guidedState.stepIdx === 3) ? 1.4 : 2.2;
        let next = (renderedOffset + driftRate * dtSec * pace) % 1440;
        if (next < 0) next += 1440;
        guidedCamera.setSkyOffset(next);
        targetOffset = next;
        applySkyAtContinuousOffset(next, true, false);
      }
    }

    // Keep Exterior Instrument Collar smoothly synced at throttled cadence (or live during manual click-to-retrigger sweep!)
    if (!guidedState.detailedSkyView) {
      syncGuidedCollar(lesson, step, step.beats?.[Math.max(0, guidedState.beatIdx)] || curBeat, frac, {
        force: guidedState.manualCollarSweepStartMs > 0,
      });
    }
  }

  function seekGuidedStep(u, { manualRetrigger = false } = {}) {
    if (!isGuidedTourOpen || guidedState.completed) return;
    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    const step = lesson?.steps?.[guidedState.stepIdx];
    if (!lesson || !step) return;
    const frac = Math.max(0, Math.min(1, Number(u) || 0));
    const dur = getCurrentStepDuration();
    const tSec = frac * dur;

    guidedState.stepElapsedSec = tSec;
    const expectedUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
    if (guidedAudio && expectedUrl && guidedLoadedClipUrl === expectedUrl && guidedAudio.readyState >= 1) {
      guidedPendingSeekSec = null;
      try { guidedAudio.currentTime = Math.min(Math.max(0, tSec), Math.max(0, (guidedAudio.duration || dur) - 0.05)); } catch {}
    } else if (expectedUrl) {
      // Audio clip is still buffering — queue exact seek so metadata arrival NEVER snaps back to 0:00!
      guidedPendingSeekSec = tSec;
    }
    engine.setSkyDemoElapsed?.(tSec);
    syncGuidedScrubberUi(tSec, dur);

    const previewBeat = step.beats?.[resolveBeatIndexForStep(step, tSec, dur)] || null;
    if ((lesson.kind === "precession" && guidedState.stepIdx === 1) || Boolean(previewBeat?.stage?.mode === "precession" && previewBeat?.stage?.timeTravel)) {
      applyPrecessionEpochAtFrac(frac);
    }
    syncGuidedInstrumentWings(lesson, step, previewBeat, frac, { force: true });
    if ((step.useOrreryPortal || previewBeat?.portal?.kind === "retrograde") && !guidedState.detailedSkyView) {
      const bIdxPreview = resolveBeatIndexForStep(step, tSec, dur);
      const bStart = toFiniteNumberOrNull(previewBeat?.atFrac) ?? 0;
      const bEnd = toFiniteNumberOrNull(step.beats?.[bIdxPreview + 1]?.atFrac) ?? 0.92;
      const localOrrFrac = Math.max(0, Math.min(1, (frac - bStart) / Math.max(0.12, bEnd - bStart)));
      const uOrr = 0.20 + localOrrFrac * 0.58;
      setGuidedOrreryState(true, uOrr, previewBeat?.portal?.stepMode || (guidedState.stepIdx === 1 ? "station_rx" : "overtake"), {
        planetName: previewBeat?.portal?.planetName || "Jupiter",
        signName: previewBeat?.portal?.signName || "Leo",
        isInferiorPlanet: Boolean(previewBeat?.portal?.isInferiorPlanet),
      });
    }
    if (lesson.kind === "elements") {
      applyElementSweepAtFrac(guidedState.stepIdx, frac);
    }

    const nextBeat = resolveBeatIndexForStep(step, tSec, dur);
    guidedState.beatIdx = nextBeat;
    const beat = step.beats?.[nextBeat] || null;
    updateGuidedBoardForBeat(step, beat, frac, { animateChalk: manualRetrigger });
    applyGuidedBeat(lesson, guidedState.stepIdx, nextBeat, { frac, manualRetrigger });
    // Only reset to beat-relative elapsed on multi-aspect sampler step (L1 S5); single-aspect steps (L3) keep full step tSec!
    const isMultiAspectSampler = lesson.kind === "formula" && guidedState.stepIdx === 4;
    const beatStartSec = beat?.atFrac != null ? beat.atFrac * dur : (beat?.estSec ?? 0);
    const demoElapsed = manualRetrigger ? 0.0 : (isMultiAspectSampler ? Math.max(1.8, tSec - beatStartSec) : tSec);
    engine.setSkyDemoElapsed?.(demoElapsed);
    syncGuidedCollar(lesson, step, beat, frac, { force: true });
  }

  function scheduleGuidedAdvance(delayMs, token) {
    clearGuidedTimers();
    if (!guidedState.playing || !isGuidedTourOpen) return;
    guidedState.timerId = setTimeout(() => {
      if (guidedState.speechToken !== token || !guidedState.playing || !isGuidedTourOpen) return;
      advanceGuidedStep(1);
    }, delayMs);
  }

  function startOrResumeGuidedAudio({ isResume = false } = {}) {
    if (!isGuidedTourOpen || guidedState.completed || !guidedState.playing) return;
    const lesson = activeGuidedLessons[guidedState.lessonIdx];
    const step = lesson?.steps?.[guidedState.stepIdx];
    if (!lesson || !step) return;

    clearGuidedTimers();
    guidedState.speechToken++;
    const token = guidedState.speechToken;
    const dur = getCurrentStepDuration();

    if (!guidedState.voiceEnabled) {
      const pace = guidedState.paceRate || 1.0;
      const remMs = Math.max(2200, ((dur - guidedState.stepElapsedSec) / pace) * 1000 + 900);
      scheduleGuidedAdvance(remMs, token);
      return;
    }

    const clipUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
    const audioEl = ensureGuidedAudio();
    if (step.audioSource?.kind === "on_demand_tts" && !clipUrl) {
      guidedState.loadingAudio = true;
      const curBeatObj = step.beats?.[Math.max(0, guidedState.beatIdx)] || step.beats?.[0] || null;
      if (guidedChalkLineEl) {
        guidedChalkLineEl.textContent = "Leda is preparing your personal narration…";
      }
      if (guidedPersonalizeStatusEl) {
        guidedPersonalizeStatusEl.textContent = "Synthesizing Leda voice & syncing celestial beats…";
      }
      personalGuideClient
        .requestStepNarration(step, {
          alignBeats: true,
          chartFacts: guidedState.activePersonalTour?.chartFacts || null,
        })
        .then((res) => {
          if (guidedState.speechToken !== token || !isGuidedTourOpen || !guidedState.playing) return;
          guidedState.loadingAudio = false;
          if (guidedChalkLineEl && curBeatObj?.chalk) {
            guidedChalkLineEl.textContent = curBeatObj.chalk;
          }
          if (res?.ok && typeof res.finalScript === "string" && res.finalScript.trim()) {
            const syncedScript = res.finalScript.trim();
            step.narrationScript = syncedScript;
            step.caption = syncedScript;
            const activeStepNow = activeGuidedLessons[guidedState.lessonIdx]?.steps?.[guidedState.stepIdx];
            if (activeStepNow === step && guidedCaptionTextEl) {
              guidedCaptionTextEl.textContent = syncedScript;
            }
          }
          if (res?.ok && res.audioUrl) {
            const key = getStepAudioMemoryKey(step);
            if (key) {
              guidedResolvedAudioUrls.set(key, {
                audioUrl: res.audioUrl,
                expiresAt: res.expiresAt || null,
              });
            }
            if (Number.isFinite(res.durationSec) && res.durationSec > 1.0) {
              guidedState.stepDurationSec = res.durationSec;
            }
            if (Array.isArray(res.alignedBeats) && res.alignedBeats.length) {
              applyAlignedBeatsToStep(step, res.alignedBeats, res.durationSec);
            }
            renderScrubberBeatTicks(step);
            if (guidedPersonalizeStatusEl) {
              guidedPersonalizeStatusEl.textContent = res.cacheHit
                ? "Leda voice active"
                : "Leda voice synced to your chart";
            }
            if (guidedWhisperCueEl && !guidedState.detailedSkyView) {
              guidedWhisperCueEl.textContent = "Tap outside the circle for full starfield";
            }
            if (btnGuidedSignInVoice) btnGuidedSignInVoice.hidden = true;
            personalGuideClient.prefetchNextStep(activeGuidedLessons, guidedState.lessonIdx, guidedState.stepIdx, {
              alignBeats: true,
              chartFacts: guidedState.activePersonalTour?.chartFacts || null,
            });
            startOrResumeGuidedAudio({ isResume: false });
          } else {
            const needsAuth = res?.code === "UNAUTHORIZED";
            const needsUpgrade = res?.code === "ENTITLEMENT_REQUIRED";
            const statusMsg = needsAuth
              ? "Sign in to hear Leda\u2019s live voice \u2014 playing captioned mode"
              : (needsUpgrade
                  ? "Live Leda voice requires Full Folio / Daily Oracle \u2014 playing captioned mode"
                  : "Playing in captioned instrument mode");
            if (guidedPersonalizeStatusEl) {
              guidedPersonalizeStatusEl.textContent = statusMsg;
            }
            if (guidedWhisperCueEl && !guidedState.detailedSkyView) {
              guidedWhisperCueEl.textContent = statusMsg;
            }
            if (btnGuidedSignInVoice) {
              if (needsAuth) {
                btnGuidedSignInVoice.textContent = "Sign in for Leda Voice";
                btnGuidedSignInVoice.dataset.action = "signin";
                btnGuidedSignInVoice.hidden = false;
              } else if (needsUpgrade) {
                btnGuidedSignInVoice.textContent = "Unlock Leda Voice";
                btnGuidedSignInVoice.dataset.action = "tiers";
                btnGuidedSignInVoice.hidden = false;
              } else {
                btnGuidedSignInVoice.hidden = true;
              }
            }
            const pace = guidedState.paceRate || 1.0;
            const remMs = Math.max(2200, ((getCurrentStepDuration() - guidedState.stepElapsedSec) / pace) * 1000 + 800);
            scheduleGuidedAdvance(remMs, token);
          }
        })
        .catch(() => {
          if (guidedState.speechToken !== token || !isGuidedTourOpen || !guidedState.playing) return;
          guidedState.loadingAudio = false;
          if (guidedChalkLineEl && curBeatObj?.chalk) {
            guidedChalkLineEl.textContent = curBeatObj.chalk;
          }
          const pace = guidedState.paceRate || 1.0;
          const remMs = Math.max(2200, ((getCurrentStepDuration() - guidedState.stepElapsedSec) / pace) * 1000 + 800);
          scheduleGuidedAdvance(remMs, token);
        });
      return;
    }

    if (step.audioSource?.kind === "on_demand_tts" && clipUrl) {
      personalGuideClient.prefetchNextStep(activeGuidedLessons, guidedState.lessonIdx, guidedState.stepIdx, {
        alignBeats: true,
        chartFacts: guidedState.activePersonalTour?.chartFacts || null,
      });
    }

    if (!audioEl || !clipUrl) {
      const pace = guidedState.paceRate || 1.0;
      const remMs = Math.max(1500, ((dur - guidedState.stepElapsedSec) / pace) * 1000 + 600);
      scheduleGuidedAdvance(remMs, token);
      return;
    }

    // If resuming right at the tail end of a clip (e.g. paused near finish), cleanly replay from 0!
    if (isResume && guidedState.stepElapsedSec >= Math.max(0.5, dur - 0.28)) {
      guidedState.stepElapsedSec = 0;
      guidedState.beatIdx = -1;
    }
    try {
      audioEl.playbackRate = guidedState.paceRate || 1.0;
      if ("preservesPitch" in audioEl) audioEl.preservesPitch = true;
    } catch {}

    let settled = false;
    const onDone = (delayMs) => {
      if (settled || guidedState.speechToken !== token) return;
      settled = true;
      clearGuidedTimers();
      scheduleGuidedAdvance(delayMs, token);
    };

    const applyPendingSeek = () => {
      if (guidedState.speechToken !== token) return;
      if (Number.isFinite(audioEl.duration) && audioEl.duration > 1.0) {
        guidedState.stepDurationSec = audioEl.duration;
      }
      try { audioEl.playbackRate = guidedState.paceRate || 1.0; } catch {}
      if (guidedPendingSeekSec != null && audioEl.readyState >= 1) {
        const targetS = Math.min(guidedPendingSeekSec, Math.max(0, (audioEl.duration || dur) - 0.1));
        const seekableEnd = audioEl.seekable && audioEl.seekable.length > 0 ? audioEl.seekable.end(audioEl.seekable.length - 1) : 0;
        if (seekableEnd >= targetS - 0.25 || audioEl.readyState >= 4) {
          try { audioEl.currentTime = targetS; } catch {}
          if (Math.abs(audioEl.currentTime - targetS) < 1.0 || audioEl.readyState >= 4) {
            guidedPendingSeekSec = null;
          }
          guidedState.stepElapsedSec = targetS;
        }
      }
      syncGuidedScrubberUi(guidedState.stepElapsedSec, audioEl.duration || dur);
    };
    audioEl.onloadedmetadata = applyPendingSeek;
    audioEl.oncanplay = applyPendingSeek;
    audioEl.oncanplaythrough = applyPendingSeek;
    audioEl.onended = () => {
      // Gentle calm exhale before next step so zoomed shots smoothly ease back to full instrument (never jarring!)
      if (isGuidedTourOpen && guidedState.playing && !guidedState.detailedSkyView) {
        guidedCamera.setApertureTarget({ zoom: 1.0, u: 0, v: 0, durationSec: 0.95, easing: "quint" });
      }
      onDone(1250);
    };
    // NEVER fall back to robotic window.speechSynthesis! If an MP3 fails transiently, hold calm reading timer.
    audioEl.onerror = () => {
      if (settled || guidedState.speechToken !== token) return;
      guidedPendingSeekSec = null;
      const pace = guidedState.paceRate || 1.0;
      onDone(Math.max(5000, ((dur - guidedState.stepElapsedSec) / pace) * 1000));
    };

    // Bulletproof long-pause recovery: reload cleanly if audio was evicted, errored, ended, or never buffered!
    const needsReload = !isResume || guidedLoadedClipUrl !== clipUrl || audioEl.readyState === 0 || Boolean(audioEl.error);
    if (needsReload) {
      guidedPendingSeekSec = guidedState.stepElapsedSec > 0.20 ? guidedState.stepElapsedSec : null;
      guidedLoadedClipUrl = clipUrl;
      audioEl.src = clipUrl;
    } else if (audioEl.ended || (audioEl.readyState >= 1 && Math.abs(audioEl.currentTime - guidedState.stepElapsedSec) > 0.25)) {
      guidedPendingSeekSec = null;
      try {
        audioEl.currentTime = Math.min(guidedState.stepElapsedSec, Math.max(0, (audioEl.duration || dur) - 0.1));
      } catch {}
    }

    // Preload next step's MP3 silently for instant gap-free transitions (compare relative key string!)
    if (guidedPreloadAudio) {
      let nextUrl = null;
      if (guidedState.stepIdx + 1 < lesson.steps.length) {
        nextUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx + 1);
      } else if (guidedState.lessonIdx + 1 < activeGuidedLessons.length) {
        nextUrl = getGuidedClipUrl(guidedState.lessonIdx + 1, 0);
      }
      if (nextUrl && guidedPreloadUrl !== nextUrl) {
        guidedPreloadUrl = nextUrl;
        guidedPreloadAudio.src = nextUrl;
      }
    }

    const pace = guidedState.paceRate || 1.0;
    const remMs = Math.max(4500, ((dur - guidedState.stepElapsedSec) / pace) * 1000 + 6500);
    guidedState.safetyTimerId = setTimeout(() => onDone(600), remMs);

    if (guidedAudioCleanup) {
      try { guidedAudioCleanup(); } catch {}
      guidedAudioCleanup = null;
    }

    let playRetries = 0;
    let bufferWaits = 0;
    let retryTimer = null;
    let bufferListener = null;

    const cleanupRetry = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (bufferListener) {
        audioEl.removeEventListener("canplay", bufferListener);
        audioEl.removeEventListener("loadeddata", bufferListener);
        bufferListener = null;
      }
    };
    guidedAudioCleanup = cleanupRetry;

    const attemptPlay = () => {
      if (settled || guidedState.speechToken !== token || !guidedState.playing || isBrowserAudioInactive()) {
        cleanupRetry();
        return;
      }
      cleanupRetry();
      const p = audioEl.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (settled || guidedState.speechToken !== token || !guidedState.playing || isBrowserAudioInactive()) {
            try { audioEl.pause(); } catch {}
          }
        }).catch(() => {
          if (settled || guidedState.speechToken !== token || !guidedState.playing) {
            cleanupRetry();
            return;
          }
          // If still buffering on mobile 4G (readyState < 2), wait for canplay/loadeddata with a 4.5s stall guard
          // instead of burning retries in 520ms!
          if (audioEl.readyState < 2 && bufferWaits < 1) {
            bufferWaits += 1;
            bufferListener = () => {
              cleanupRetry();
              attemptPlay();
            };
            audioEl.addEventListener("canplay", bufferListener, { once: true });
            audioEl.addEventListener("loadeddata", bufferListener, { once: true });
            retryTimer = setTimeout(() => {
              cleanupRetry();
              if (!settled && guidedState.speechToken === token && guidedState.playing) {
                attemptPlay();
              }
            }, 4500);
          } else if (playRetries < 2) {
            playRetries += 1;
            retryTimer = setTimeout(() => {
              cleanupRetry();
              attemptPlay();
            }, 340);
          } else {
            cleanupRetry();
            onDone(Math.max(5500, (dur - guidedState.stepElapsedSec) * 1000));
          }
        });
      }
    };
    attemptPlay();
  }

  function pauseGuidedTour() {
    if (!isGuidedTourOpen || !guidedState.playing) return;
    // Snapshot exact audio playback timestamp before pausing so long pauses resume at the exact fraction!
    const expectedUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
    if (
      guidedAudio &&
      expectedUrl &&
      guidedLoadedClipUrl === expectedUrl &&
      guidedAudio.readyState >= 1 &&
      Number.isFinite(guidedAudio.currentTime)
    ) {
      guidedState.stepElapsedSec = guidedAudio.currentTime;
    }
    guidedState.playing = false;
    guidedCamera.setPaused(true);
    stopGuidedSpeech({ resetTime: false });
    engine.setSkyDemoPaused?.(true);
    syncGuidedVoiceUi();
  }

  function resumeGuidedTour() {
    if (!isGuidedTourOpen || guidedState.playing) return;
    if (guidedState.completed) {
      guidedState.completed = false;
      guidedState.lessonIdx = 0;
      guidedState.stepIdx = 0;
      guidedState.playing = true;
      renderGuidedStep();
      return;
    }
    guidedState.playing = true;
    guidedCamera.setPaused(false);
    engine.setSkyDemoPaused?.(false);
    startGuidedMusicIfEnabled();
    syncGuidedVoiceUi();
    startOrResumeGuidedAudio({ isResume: true });
  }

  function renderGuidedStep({ immediateSky = false, checkpointReason = "step" } = {}) {
    if (!isGuidedTourOpen) return;
    ensureZodiacIdsRegistered();
    restorePrecessionIfActive();
    restoreMoonTimelapseIfActive();
    restoreGuidedRealDateIfActive();
    guidedState.activeTransitHit = null;
    stopGuidedSpeech({ resetTime: true });
    guidedState.completed = false;
    guidedState.beatIdx = -1;
    guidedState.lastAspectAngleDeg = null;
    guidedState.stepElapsedSec = 0;
    guidedState.detailedSkyView = false;
    guidedState.manualPortalOverride = null;
    guidedState.manualCollarSweepStartMs = 0;
    guidedState.activeHouseHighlight = null;
    guidedState.lastDiagramKey = "";
    guidedState.lastCollarKey = "";
    guidedState.lastPrecessionFrac = null;
    guidedState.elementSweepOffsets = null;
    guidedCamera.setSkyOffset(renderedOffset);
    guidedCamera.setPaused(!guidedState.playing);
    if (guidedScrubberRowEl) guidedScrubberRowEl.hidden = false;
    if (guidedCaptionControlsEl) guidedCaptionControlsEl.hidden = false;
    if (guidedOutroActionsEl) guidedOutroActionsEl.hidden = true;

    const lesson = activeGuidedLessons[guidedState.lessonIdx] || activeGuidedLessons[0];
    if (!lesson || !Array.isArray(lesson.steps) || !lesson.steps.length) return;
    const step = lesson.steps[guidedState.stepIdx] || lesson.steps[0];
    guidedState.stepDurationSec = step.estSec || 15.0;

    // Enforce Hard Viewport Reset Checkpoint on every chapter & step transition!
    const normCpReason = checkpointReason === "chapter" ? "chapter" : "step";
    const firstBeat = step.beats?.[0] || null;
    const firstBeatCp = firstBeat?.sceneDirective?.checkpoint || normCpReason;
    guidedState.lastCheckpointKey = `${guidedState.lessonIdx}:${guidedState.stepIdx}:0:${firstBeatCp}`;
    enforceGuidedViewportCheckpoint(normCpReason, {
      lesson,
      step,
      beat: firstBeat,
      immediate: true,
    });

    // Set Guided Minimal Spotlight Veil ("zodiac_belt" for Lesson VI, pure-stars "spotlight" for Lessons I-V)
    engine.setGuidedConstellationVeil?.(firstBeat?.sceneDirective?.clutterDim?.veilMode || getGuidedDesiredVeilMode(lesson));
    if (!step.useOrreryPortal && !firstBeat?.portal?.kind) {
      setGuidedPortalState("off");
    }
    syncGuidedOrreryBounds();

    // Render top lesson pills & auto-scroll active lesson into view on mobile!
    if (guidedTourLessonsEl) {
      guidedTourLessonsEl.textContent = "";
      let activeTabBtn = null;
      activeGuidedLessons.forEach((l, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.role = "tab";
        const isAct = idx === guidedState.lessonIdx;
        const isLockedLesson = idx > 0 && !heavensEntitlements.hasFeature("all_guide_lessons");
        b.className = `guided-lesson-tab${isAct ? " is-active" : ""}${isLockedLesson ? " is-feature-locked" : ""}`;
        b.setAttribute("aria-selected", String(isAct));
        if (isLockedLesson) {
          b.dataset.lockedFeature = "all_guide_lessons";
          b.title = `${l.shortTitle} — Full Folio`;
        }
        b.textContent = l.shortTitle;
        b.addEventListener("click", () => {
          if (idx > 0 && !requirePaidFeature("all_guide_lessons")) {
            pauseGuidedTour();
            return;
          }
          guidedState.lessonIdx = idx;
          guidedState.stepIdx = 0;
          guidedState.playing = true;
          renderGuidedStep({ immediateSky: true, checkpointReason: "chapter" });
        });
        guidedTourLessonsEl.appendChild(b);
        if (isAct) activeTabBtn = b;
      });
      if (activeTabBtn && typeof activeTabBtn.scrollIntoView === "function") {
        try { activeTabBtn.scrollIntoView({ behavior: "instant", inline: "center", block: "nearest" }); } catch {}
      }
    }

    // Update Field Notebook header, subtitle, legend icons & beat ticks
    if (guidedCaptionKickerEl) {
      guidedCaptionKickerEl.textContent = `${lesson.label} \u00b7 STEP ${guidedState.stepIdx + 1} OF ${lesson.steps.length}`;
    }
    if (guidedCaptionTitleEl) guidedCaptionTitleEl.textContent = step.title;
    if (guidedCaptionTextEl) guidedCaptionTextEl.textContent = step.caption;
    renderGuidedLegend(step, step.beats?.[0]?.legendKey || null);
    renderScrubberBeatTicks(step);
    syncGuidedScrubberUi(0, guidedState.stepDurationSec);

    // Render step dots
    if (guidedStepDotsEl) {
      guidedStepDotsEl.textContent = "";
      lesson.steps.forEach((s, idx) => {
        const d = document.createElement("button");
        d.type = "button";
        d.className = `guided-step-dot${idx === guidedState.stepIdx ? " is-active" : ""}`;
        d.setAttribute("aria-label", `Step ${idx + 1}: ${s.title}`);
        d.addEventListener("click", () => {
          guidedState.stepIdx = idx;
          guidedState.playing = true;
          renderGuidedStep();
        });
        guidedStepDotsEl.appendChild(d);
      });
    }

    // Drive the live 3D WebGL sky demonstration & optimal sky orientation!
    const anchorDeg = getVisibleEclipticAnchorDeg();
    if (lesson.kind === "formula") {
      activeDemo = { kind: "formula", stepIdx: guidedState.stepIdx, tourPlaying: guidedState.playing, intervalMs: 999999, timerId: null, meta: {}, lastSpec: null };
      applyCurrentDemoStep({ isInitialOpen: false });
    } else if (lesson.kind === "natal_transits") {
      activeDemo = { kind: "natal_transits", stepIdx: guidedState.stepIdx, tourPlaying: guidedState.playing, intervalMs: 999999, timerId: null, meta: {}, lastSpec: null };
      applyCurrentDemoStep({ isInitialOpen: false });
    } else if (lesson.kind === "aspect_tour") {
      const aspStep = ASPECT_TOUR_STEPS[guidedState.stepIdx % ASPECT_TOUR_STEPS.length];
      const ang = aspStep?.angleDeg ?? 60;
      // Pick symmetric ecliptic pair centered high on the live sky!
      const centerLon = mod360(anchorDeg);
      const lonA = mod360(centerLon - ang * 0.5);
      const lonB = mod360(lonA + ang);
      setGuidedSkyTargetLons([lonA, lonB], { isOpposition: ang === 180, requirePoleVisible: ang !== 180, immediate: immediateSky });
      activeDemo = { kind: "aspect_tour", stepIdx: guidedState.stepIdx, tourPlaying: guidedState.playing, intervalMs: 999999, timerId: null, meta: { anchorDeg: lonA }, lastSpec: null };
      applyCurrentDemoStep({ isInitialOpen: false });
    } else if (lesson.kind === "retrograde") {
      const pName = pickBestDemoRetrogradePlanet();
      const rxBody = (currentSkyState?.planets || []).find((b) => b.name === pName && Number.isFinite(b.eclLonDeg));
      // Always rotate sky BEFORE resolving retrograde loop so real planetary loop sits high & attached to the planet!
      if (rxBody) setGuidedSkyTargetLons([rxBody.eclLonDeg], { immediate: true });
      activeDemo = {
        kind: "retrograde",
        stepIdx: guidedState.stepIdx,
        tourPlaying: guidedState.playing,
        intervalMs: 999999,
        timerId: null,
        meta: { planetName: pName, justClickedChip: true },
        lastSpec: null,
      };
      applyCurrentDemoStep({ isInitialOpen: false });
    } else if (lesson.kind === "precession") {
      // Pin March Equinox 0°–30° Aries (midpoint 15°) with visible Ecliptic Pole so compass apex NEVER clips behind the rim!
      setGuidedSkyTargetLons([15.0], { requirePoleVisible: true, immediate: true });
      activeDemo = {
        kind: "precession",
        stepIdx: guidedState.stepIdx,
        tourPlaying: guidedState.playing,
        intervalMs: 999999,
        timerId: null,
        meta: { signs: [0, 1, 2] },
        lastSpec: null,
      };
      applyCurrentDemoStep({ isInitialOpen: false });
    } else if (lesson.kind === "elements") {
      const elStep = ELEMENT_TOUR_STEPS[guidedState.stepIdx % ELEMENT_TOUR_STEPS.length];
      guidedState.elementSweepOffsets = buildElementSweepOffsets(elStep?.signIndices || [0, 4, 8]);
      applyElementSweepAtFrac(guidedState.stepIdx, 0);
      activeDemo = { kind: "elements", stepIdx: guidedState.stepIdx, tourPlaying: guidedState.playing, intervalMs: 999999, timerId: null, meta: {}, lastSpec: null };
      applyCurrentDemoStep({ isInitialOpen: false });
    }

    if (skyDemoStageEl) skyDemoStageEl.hidden = true;
    stepGuidedChoreography(0);
    syncGuidedVoiceUi();
    startGuidedMusicIfEnabled();

    if (guidedState.playing) {
      startOrResumeGuidedAudio({ isResume: false });
    } else {
      // Clear stale clip URL when jumping steps while paused so telemetry & next Resume reload the new step cleanly!
      const nextUrl = getGuidedClipUrl(guidedState.lessonIdx, guidedState.stepIdx);
      if (nextUrl && guidedLoadedClipUrl !== nextUrl) {
        guidedLoadedClipUrl = "";
      }
    }
  }

  function openGuidedTour(lessonIdx = 0, { lessonsOverride = null, bypassGate = false } = {}) {
    if (!guidedTourOverlay) return;
    primeGuidedAudioForIOS();
    if (!bypassGate && Number(lessonIdx) > 0 && !requirePaidFeature("all_guide_lessons")) {
      return;
    }
    if (!Array.isArray(lessonsOverride) || lessonsOverride.length === 0) {
      const hasActiveProfile = Boolean(birthProfile?.dateStr);
      const showcase = SHOWCASE_PERSONAS.rowan;
      const useFallbackShowcase = !hasActiveProfile;
      openPersonalizedTour({
        displayName: useFallbackShowcase ? showcase.firstName : (birthProfile?.firstName || ""),
        birthProfileOverride: useFallbackShowcase ? { ...showcase } : null,
        lessonIdx,
        syncAccount: !useFallbackShowcase && !isSampleBirthProfile,
      });
      return;
    }
    exitSkySightIfActive({ restore: false });
    skySpinAnim = null;
    if (compassState.active) setCompassMeasureActive(false, { silent: true });
    if (activeFsPanel) closeFsFloatingPanel({ silent: true });
    calendarJournalController?.closeDesktop?.({ silent: true });
    if (isFsPureSky) setFsPureSky(false);
    onboardingController?.close?.();
    stearnsMargins.clearReadingContext?.();
    activeGuidedLessons = lessonsOverride;
    if (!isGuidedTourOpen) {
      guidedState.prevFullScreen = isFullScreenMode;
      guidedState.prevLayoutMode = engine.getLayoutMode?.() === "stage" ? "plate" : (engine.getLayoutMode?.() || "plate");
      guidedState.prevAtlasStack = [...atlasStack];
      guidedState.prevSelectedSkyKeyEntities = Array.from(selectedSkyKeyEntities);
      guidedState.prevPlaying = isPlaying;
      guidedState.prevOffset = renderedOffset;
      guidedState.prevMode = activeMode;
      guidedState.prevTimelineSpan = timelineSpan;
      guidedState.prevPresetId = activePresetId;
      guidedState.prevSkyVeilMode = skyVeilMode;
      if (!guidedState.prevBirthProfile && birthProfile?.dateStr) {
        guidedState.prevBirthProfile = { ...birthProfile };
        guidedState.prevIsSampleBirthProfile = Boolean(isSampleBirthProfile);
      }
    }
    // Pause main chronometer and normalize to local 24h mode so smart sky rotations always work!
    if (isPlaying) setPlaying(false);
    if (activeMode !== "local") setMode("local");
    if (isMultiDayMode()) setTimelineSpan("24h");

    // ALWAYS lock Guided Tour to Archival Black & White (`ASA_SMITH_1850`) for crisp educational contrast;
    // user's previous theme is cleanly restored on exit via `guidedState.prevPresetId`!
    if (activePresetId !== "ASA_SMITH_1850") {
      engine.setPreset("ASA_SMITH_1850", { immediate: true });
      syncPresetButtons("ASA_SMITH_1850");
    }
    if (IS_FIRST_SKY_ENTRY) {
      document.body.dataset.plateLight = activePresetId === "ARCHIVAL_SUN" ? "true" : "false";
      syncGuidedDateInput();
    }
    ensureZodiacIdsRegistered();
    engine.setGuidedConstellationVeil?.("spotlight");

    guidedState.completed = false;
    guidedState.beatIdx = -1;
    guidedState.lastAspectAngleDeg = null;
    guidedState.stepElapsedSec = 0;
    guidedState.detailedSkyView = false;
    guidedState.skyTargetOffset = null;
    guidedState.lessonIdx = Math.max(0, Math.min(activeGuidedLessons.length - 1, Number(lessonIdx) || 0));
    guidedState.stepIdx = 0;
    guidedState.playing = !(IS_FIRST_SKY_ENTRY && params.get("play") === "0");
    isGuidedTourOpen = true;
    document.body.classList.add("is-guided-tour");
    guidedTourOverlay.hidden = false;
    setPlacePopoverOpen(false);
    closeMobileSheet({ silent: true });
    closeZoomPlate();
    if (menuOpen) setMenuOpen(false);
    if (mobileIndexOpen) openMobileIndex(false);

    engine.setLayoutMode("stage");
    engine.setFullScreenFraming(true);
    engine.setGuidedTourFraming?.(true);
    engine.setMobileBroadsheet?.(false);
    engine.setStageShiftY(0, { immediate: true });
    guidedCamera.reset({ immediate: true });
    guidedCamera.setSkyOffset(renderedOffset);
    engine.setZoom?.(1.0);
    engine.setPan?.(0, 0);
    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
    renderGuidedStep({ checkpointReason: "chapter" });
  }

  function closeGuidedTour() {
    if (!isGuidedTourOpen) return;
    restorePrecessionIfActive();
    restoreMoonTimelapseIfActive();
    restoreGuidedRealDateIfActive();
    engine.setHorizonPull?.(null);
    guidedState.activeRimBeacon = null;
    guidedState.userManualTapOverride = false;
    guidedState.lastCheckpointKey = "";
    guidedState.lastAspectAngleDeg = null;
    setGuidedPortalState("off");
    setGuidedCollarVisible(false);
    guidedCamera.reset({ immediate: true });
    engine.setZoom?.(zenithZoom || 1.0);
    engine.setPan?.(zenithPanX || 0, zenithPanY || 0);
    if (posterSlotEl) applyApertureClip(posterSlotEl, null, { enabled: false });
    stopGuidedSpeech({ resetTime: true });
    guidedMusicInterruptedByBackground = false;
    guidedTourInterruptedByBackground = false;
    stopGuidedMusic();
    guidedLoadedClipUrl = "";
    guidedState.skyTargetOffset = null;
    guidedState.detailedSkyView = false;
    guidedState.manualPortalOverride = null;
    activeGuidedLessons = [];
    guidedState.activePersonalTour = null;
    guidedState.activeTransitHit = null;
    if (guidedPersonalizeBarEl) guidedPersonalizeBarEl.hidden = true;
    btnGuidedPersonalize?.setAttribute("aria-expanded", "false");
    btnGuidedPersonalize?.classList.remove("is-active");
    isGuidedTourOpen = false;
    guidedState.isGuidedFullscreen = false;
    setGuidedReadingExpanded(false);
    document.body.classList.remove("is-guided-tour", "is-guided-fullscreen", "is-guided-reading-expanded");
    if (guidedTourOverlay) guidedTourOverlay.hidden = true;
    clearGuidedInteractiveUi();
    clearSkyDemo({ preservePersonalOverlay: false });
    stearnsMargins.clearReadingContext?.();
    engine.setGuidedConstellationVeil?.("off");

    // Restore pre-tour birth profile if an automatic tour override mutated it
    const prevTourProfile = guidedState.prevBirthProfile;
    const prevTourWasSample = Boolean(guidedState.prevIsSampleBirthProfile);
    const shouldRestoreTourProfile = Boolean(
      prevTourProfile?.dateStr &&
      (
        prevTourProfile.id !== birthProfile?.id ||
        prevTourProfile.dateStr !== birthProfile?.dateStr ||
        prevTourProfile.timeStr !== birthProfile?.timeStr ||
        prevTourProfile.label !== birthProfile?.label ||
        Boolean(prevTourProfile.timeUnknown) !== Boolean(birthProfile?.timeUnknown)
      ) &&
      (guidedState.profileMutatedByTour || isSampleBirthProfile)
    );
    guidedState.prevBirthProfile = null;
    guidedState.prevIsSampleBirthProfile = null;
    guidedState.profileMutatedByTour = false;
    if (shouldRestoreTourProfile) {
      applyBirthProfileUpdate(prevTourProfile, {
        isSample: prevTourWasSample,
        persistLocal: false,
        skipServerSync: true,
      });
    }

    // Restore user's pre-tour preset, veil, mode, timeline span, clock offset, focus stack, and layout cleanly
    if (guidedState.prevPresetId && guidedState.prevPresetId !== activePresetId) {
      engine.setPreset(guidedState.prevPresetId, { immediate: true });
      syncPresetButtons(guidedState.prevPresetId);
    }
    if (IS_FIRST_SKY_ENTRY) {
      document.body.dataset.plateLight = activePresetId === "ARCHIVAL_SUN" ? "true" : "false";
    }
    if (guidedState.prevSkyVeilMode) {
      setSkyVeilMode(guidedState.prevSkyVeilMode, { bypassGate: true });
      engine.setSkyVeilMode?.(guidedState.prevSkyVeilMode, { immediate: true });
    }
    if (guidedState.prevMode && guidedState.prevMode !== activeMode) {
      setMode(guidedState.prevMode, { bypassGate: true });
    }
    if (guidedState.prevTimelineSpan && guidedState.prevTimelineSpan !== timelineSpan) {
      setTimelineSpan(guidedState.prevTimelineSpan, { bypassGate: true });
    }
    if (Number.isFinite(guidedState.prevOffset)) {
      targetOffset = guidedState.prevOffset;
      applySkyAtContinuousOffset(guidedState.prevOffset, false, false);
    }
    if (guidedState.prevAtlasStack.length > 0) {
      selectedSkyKeyEntities.clear();
      const restoredKeyIds = (guidedState.prevSelectedSkyKeyEntities || []).length > 0
        ? guidedState.prevSelectedSkyKeyEntities
        : guidedState.prevAtlasStack.filter((id) => Number.isInteger(id) && id >= 100 && id <= 111);
      for (const id of restoredKeyIds) {
        if (guidedState.prevAtlasStack.includes(id)) {
          selectedSkyKeyEntities.add(id);
        }
      }
      stearnsMargins.setSelectedSymbols?.(Array.from(selectedSkyKeyEntities));
      replaceAtlasStack(guidedState.prevAtlasStack, guidedState.prevAtlasStack[0]);
    } else {
      clearAllIsolation();
    }
    guidedState.prevSelectedSkyKeyEntities = [];
    if (guidedState.prevPlaying && !isPlaying) {
      setPlaying(true);
    }
    engine.setGuidedTourFraming?.(false);
    engine.setLayoutMode(isTarotIntro || appView === "tarot" ? "plate" : "stage");
    engine.layoutRenderer?.flushDynamicLabels?.();
    engine.setStageShiftY(activeMode === "birth" && !isMobileViewport() && !isTarotIntro ? 0.010 : 0, { immediate: true });
    engine.setFullScreenFraming(guidedState.prevFullScreen);
    engine.setMobileBroadsheet?.(false);
    isFsPureSky = false;
    syncFullScreenHud();
    if (showMyAspectsOnSky && activeMode !== "birth") {
      applyAmbientPersonalAspects();
    }
    syncMarginBounds();
    syncMobileStageShift();
    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
  }

  function syncGuidedPersonalizeUi() {
    const isPersonal = Boolean(guidedState.activePersonalTour);
    if (guidedPersonalizeBtnLabel) {
      guidedPersonalizeBtnLabel.textContent = isPersonal
        ? (guidedState.activePersonalTour.displayName ? `\u2726 ${guidedState.activePersonalTour.displayName}` : "\u2726 My Chart")
        : "\u2726 Personalize";
    }
    if (guidedPersonalizeSummaryEl) {
      const sunDegVal = toFiniteNumberOrNull(natalChart?.sunSign?.degInSign);
      const sunTxt = natalChart?.sunSign?.name
        ? `${sunDegVal !== null ? `${Math.floor(sunDegVal)}\u00b0 ` : ""}${natalChart.sunSign.name} Sun`
        : "Birth Chart";
      const moonTxt = natalChart?.moonSign?.name ? `${natalChart.moonSign.name} Moon` : "";
      const ascTxt = birthProfile?.timeUnknown || !natalChart?.risingSign?.name
        ? "Noon Chart"
        : `${natalChart.risingSign.name} Rising`;
      guidedPersonalizeSummaryEl.textContent = [sunTxt, moonTxt, ascTxt].filter(Boolean).join(" \u00b7 ");
    }
  }

  function openPersonalizedTour({ displayName = "", birthProfileOverride = null, lessonIdx = 0, syncAccount = true, templateOverride = null } = {}) {
    let overrideIsShowcase = false;
    if (birthProfileOverride && typeof birthProfileOverride === "object") {
      if (!isGuidedTourOpen && !guidedState.prevBirthProfile && birthProfile?.dateStr) {
        guidedState.prevBirthProfile = { ...birthProfile };
        guidedState.prevIsSampleBirthProfile = Boolean(isSampleBirthProfile);
        guidedState.profileMutatedByTour = true;
      }
      overrideIsShowcase = Boolean(
        (birthProfileOverride.id && SHOWCASE_PERSONAS[birthProfileOverride.id]) ||
        birthProfileOverride.isSample
      );
      applyBirthProfileUpdate(birthProfileOverride, {
        isSample: overrideIsShowcase,
        persistLocal: false,
        skipServerSync: true,
      });
    }
    if (IS_FIRST_SKY_ENTRY && !guidedState.readingForUserTouched) {
      const nextRf = (overrideIsShowcase || isSampleBirthProfile) ? "other" : "self";
      guidedState.readingFor = nextRf;
      document.querySelectorAll("[data-reading-for]").forEach((btn) => {
        const act = btn.dataset.readingFor === nextRf;
        btn.classList.toggle("is-active", act);
        btn.setAttribute("aria-pressed", String(act));
      });
    }
    if (isTarotIntro) {
      enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
    }
    const cleanName = String(
      displayName ||
      birthProfile?.firstName ||
      ""
    ).trim();
    if (guidedPersonalizeNameEl) {
      guidedPersonalizeNameEl.value = cleanName;
    }
    const defaultTemplate = (IS_FIRST_SKY_ENTRY && listEpisodeTemplates().includes("first_sky_interactive"))
      ? "first_sky_interactive"
      : "intro_astrology_course";
    const targetTemplate = (templateOverride && listEpisodeTemplates().includes(templateOverride))
      ? templateOverride
      : defaultTemplate;
    const pickedDate = IS_FIRST_SKY_ENTRY ? syncGuidedDateInput() : null;
    const liveNowDateStr = pickedDate || currentSkyState?.dateStr || resolveGuidedPickedDateStr();
    const liveNowTimeStr = currentSkyState?.timeStr || localProfile?.timeStr || null;
    const compiledTour = targetTemplate === "intro_astrology_course"
      ? compileGuidedCourse({
          displayName: cleanName,
          readingFor: guidedState.readingFor || "other",
          birthProfile: cleanName ? { ...birthProfile, firstName: cleanName } : birthProfile,
          observerLocation: localProfile,
          natalChart,
          dailyBrief: currentDailyBrief,
          skyState: currentSkyState,
          nowDateStr: liveNowDateStr,
          ...(liveNowTimeStr ? { nowTimeStr: liveNowTimeStr } : {}),
          catalogs,
        })
      : compileEpisode(targetTemplate, {
          displayName: cleanName,
          readingFor: guidedState.readingFor || "other",
          birthProfile: cleanName ? { ...birthProfile, firstName: cleanName } : birthProfile,
          observerLocation: localProfile,
          natalChart,
          dailyBrief: currentDailyBrief,
          skyState: currentSkyState,
          nowDateStr: liveNowDateStr,
          ...(liveNowTimeStr ? { nowTimeStr: liveNowTimeStr } : {}),
          catalogs,
        });
    guidedState.activePersonalTour = compiledTour;
    guidedState.lastAspectAngleDeg = null;
    guidedState.lastInteractiveBeatKey = "";
    if (guidedPersonalizeBarEl) guidedPersonalizeBarEl.hidden = true;
    btnGuidedPersonalize?.setAttribute("aria-expanded", "false");
    btnGuidedPersonalize?.classList.remove("is-active");
    if (guidedPersonalizeStatusEl) guidedPersonalizeStatusEl.textContent = "";
    openGuidedTour(lessonIdx, { lessonsOverride: compiledTour.lessons });
    syncGuidedPersonalizeUi();
    const activePersonaNow = resolveActivePersonaId();
    syncShowcaseAndClientPills(activePersonaNow === "custom" ? "" : activePersonaNow);
    stateBus.dispatch(ACTION_TYPES.SET_LEDA_STATE, {
      mode: "personal_tour",
      beatId: guidedState.activeBeatId,
      caption: guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : "",
      vetoVerdict: compiledTour?.truthAudit?.verdict || "pass",
      activePersonaId: activePersonaNow,
      activeMode: "guided",
      truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    });

    if (syncAccount && window.PathfindrAuth?.client?.auth?.getSession) {
      window.PathfindrAuth.client.auth.getSession().then(({ data }) => {
        if (!data?.session?.access_token) return;
        personalGuideClient.deliverTourToAccount(compiledTour, { synthesizeSteps: [] }).then((res) => {
          if (res?.ok && guidedPersonalizeStatusEl && guidedState.activePersonalTour === compiledTour) {
            guidedPersonalizeStatusEl.textContent = compiledTour.displayName
              ? `Saved ${compiledTour.displayName}\u2019s personal guide to your account`
              : "Saved your personal guide to your account";
          }
        }).catch(() => {});
      }).catch(() => {});
    }
    return compiledTour;
  }

  btnGuidedPersonalize?.addEventListener("click", () => {
    if (!guidedPersonalizeBarEl) return;
    const willOpen = guidedPersonalizeBarEl.hidden;
    guidedPersonalizeBarEl.hidden = !willOpen;
    btnGuidedPersonalize.setAttribute("aria-expanded", String(willOpen));
    btnGuidedPersonalize.classList.toggle("is-active", willOpen);
    if (!willOpen) guidedState.datePickerRecompileOnChange = false;
    syncGuidedPersonalizeUi();
    if (guidedPersonalizeDateEl) syncGuidedDateInput();
    if (willOpen) {
      if (guidedPersonalizeNameEl && !guidedPersonalizeNameEl.value.trim()) {
        const defaultLabel = guidedState.activePersonalTour?.displayName
          || birthProfile?.firstName
          || "";
        if (defaultLabel) guidedPersonalizeNameEl.value = defaultLabel;
      }
      setTimeout(() => guidedPersonalizeNameEl?.focus(), 40);
    }
  });

  guidedPersonalizeDateEl?.addEventListener("change", () => {
    const val = String(guidedPersonalizeDateEl.value || "").trim();
    if (!isValidGuidedIsoDate(val)) return;
    guidedState.pickedDateStr = val;
    if (isGuidedTourOpen && (IS_FIRST_SKY_ENTRY || guidedState.datePickerRecompileOnChange)) {
      guidedState.datePickerRecompileOnChange = false;
      const activeModeId = guidedState.activePersonalTour?.mode;
      const targetTemplate = (activeModeId && listEpisodeTemplates().includes(activeModeId))
        ? activeModeId
        : (IS_FIRST_SKY_ENTRY && listEpisodeTemplates().includes("first_sky_interactive")
            ? "first_sky_interactive"
            : "intro_astrology_course");
      launchGuidedMicroEpisode(targetTemplate);
      setGuidedInteractiveFeedback({
        headline: `Sky Date Updated \u00b7 ${val}`,
        body: "Live ephemeris transits, horizons, and lunations recompiled for the selected date.",
      });
    } else if (guidedPersonalizeStatusEl) {
      guidedPersonalizeStatusEl.textContent = `Sky date ready: ${val} \u2014 press Enter or choose a guide to apply`;
    }
  });

  guidedPersonalizeFormEl?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const rawName = String(guidedPersonalizeNameEl?.value || "").trim();
    if (guidedPersonalizeDateEl && isValidGuidedIsoDate(guidedPersonalizeDateEl.value)) {
      guidedState.pickedDateStr = guidedPersonalizeDateEl.value;
    }
    guidedState.datePickerRecompileOnChange = false;
    if (!rawName) {
      if (guidedPersonalizeStatusEl) guidedPersonalizeStatusEl.textContent = "Enter a name to personalize your tour";
      guidedPersonalizeNameEl?.focus();
      return;
    }
    if (birthProfile && !isSampleBirthProfile) {
      birthProfile.firstName = rawName;
      saveLocalBirthProfile(birthProfile);
    }
    openPersonalizedTour({ displayName: rawName });
  });

  btnGuidedEditBirth?.addEventListener("click", () => {
    pauseGuidedTour();
    onboardingController?.openBirthSetup({ replayTour: false, prefillSaved: true, launchPersonalGuide: true });
  });

  // Showcase & Decoupled Client Profile Switcher (All 5 Personas: Rowan · Elena · Soren · Maren · Kenji + Up to 10 On-Device Birth Charts)
  const birthFirstNameInput = document.getElementById("birth-first-name");
  const natalShowcaseStripEl = document.getElementById("natal-showcase-strip");
  const guidedShowcaseSwitcherEl = document.querySelector(".guided-showcase-switcher");
  const btnSaveClientChart = document.getElementById("btn-save-client-chart");
  const savedClientChartsStripEl = document.getElementById("saved-client-charts-strip");
  let heavensAccountRef = null;

  function formatShowcaseButtonTitle(persona, isGuided = false) {
    if (isGuided) {
      return `Load ${persona.firstName}'s ${persona.titleLocation || persona.label} showcase tour`;
    }
    const detail = persona.timeUnknown
      ? "Noon Chart Example"
      : (toFiniteNumberOrNull(persona.latDeg) !== null && persona.latDeg < 0
          ? "Southern Sky Example"
          : (persona.id === "rowan" ? "Default Example" : "Example"));
    return `${persona.firstName} \u00b7 ${persona.label} (${detail})`;
  }

  // Showcase stranger personas (Rowan/Elena/Soren/Maren/Kenji) are NOT injected into
  // either the Chart tab or the Guided Tour switcher (owner requirement: clean personal charts only).
  if (natalShowcaseStripEl) {
    natalShowcaseStripEl.hidden = true;
  }
  if (guidedShowcaseSwitcherEl) {
    guidedShowcaseSwitcherEl.hidden = true;
  }

  const natalShowcaseBtns = Array.from(document.querySelectorAll("[data-showcase-persona]"));
  const guidedShowcaseBtns = Array.from(document.querySelectorAll("[data-guided-showcase]"));

  function loadSavedClientCharts() {
    return loadSavedBirthCharts();
  }

  function ensureSavedClientStripStyles() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("saved-client-charts-styles")) return;
    const style = document.createElement("style");
    style.id = "saved-client-charts-styles";
    style.textContent = `
      .saved-client-charts-count {
        font-family: "EB Garamond", Georgia, serif;
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-muted, rgba(226, 212, 180, 0.72));
        padding-right: 7px;
        margin-right: 2px;
        border-right: 1px solid var(--line-hair, rgba(232, 196, 104, 0.22));
        white-space: nowrap;
        align-self: center;
      }
      .saved-client-chip {
        display: inline-flex;
        align-items: center;
        gap: 1px;
      }
      .saved-client-chip-del {
        appearance: none;
        border: none;
        background: transparent;
        color: var(--ink-muted, rgba(226, 212, 180, 0.64));
        font-family: "EB Garamond", Georgia, serif;
        font-size: 13px;
        line-height: 1;
        padding: 2px 4px;
        cursor: pointer;
        opacity: 0.65;
        transition: opacity 140ms ease, color 140ms ease;
      }
      .saved-client-chip-del:hover,
      .saved-client-chip-del:focus-visible {
        opacity: 1;
        color: var(--ink-cream, #f4ead2);
        outline: none;
      }
    `;
    document.head.appendChild(style);
  }

  function canAddAnotherBirthChart({ showUi = true, closeBirthModalOnUpgrade = false } = {}) {
    const maxCharts = getMaxSavedBirthCharts(heavensEntitlements);
    const existing = loadSavedBirthCharts();
    if (!heavensEntitlements.hasFeature("unlimited_profiles") && existing.length >= maxCharts) {
      if (showUi) {
        if (closeBirthModalOnUpgrade) onboardingController?.close?.();
        requirePaidFeature("unlimited_profiles", {
          reason: "saved_charts_limit",
          savedCount: existing.length,
          maxCharts,
        });
      }
      return { ok: false, reason: "upgrade_required", count: existing.length, maxCharts };
    }
    if (existing.length >= maxCharts) {
      const msg = `${existing.length} / ${maxCharts} saved \u2014 remove a chart to add another`;
      if (showUi) {
        showShareToast(msg);
      }
      return { ok: false, reason: "limit_reached", message: msg, count: existing.length, maxCharts };
    }
    return { ok: true, count: existing.length, maxCharts };
  }

  function handleDeleteSavedBirthChart(chartObj) {
    if (!chartObj) return { removed: false, charts: loadSavedBirthCharts(), nextActive: null };
    const wasActive = !isSampleBirthProfile && (
      (chartObj.chartId && birthProfile?.chartId && chartObj.chartId === birthProfile.chartId) ||
      (String(birthProfile?.firstName || "").trim().toLowerCase() === String(chartObj.firstName || "").trim().toLowerCase()
        && birthProfile?.dateStr === chartObj.dateStr
        && String(birthProfile?.timeStr || "").slice(0, 5) === String(chartObj.timeStr || "").slice(0, 5))
    );
    const res = deleteSavedBirthChart(chartObj.chartId || chartObj);
    if (wasActive) {
      if (res.nextActive) {
        if (birthFirstNameInput) birthFirstNameInput.value = res.nextActive.firstName || "";
        applyBirthProfileUpdate(
          { ...res.nextActive, isSample: false },
          { isSample: false, persistLocal: true, skipServerSync: true }
        );
      } else {
        if (birthFirstNameInput) birthFirstNameInput.value = "";
        applyBirthProfileUpdate(
          {
            ...DEFAULT_BIRTH_PROFILE,
            firstName: "",
            ianaTz: DEFAULT_BIRTH_PROFILE.ianaTz,
            isSample: true,
            timeUnknown: Boolean(DEFAULT_BIRTH_PROFILE.timeUnknown),
          },
          { isSample: true, persistLocal: false, skipServerSync: true }
        );
      }
    } else {
      syncShowcaseAndClientPills(isSampleBirthProfile ? resolveActivePersonaId(birthProfile) : "");
      heavensAccountRef?.sync?.();
    }
    soundEngine.play("tapSoft");
    return res;
  }

  function syncShowcaseAndClientPills(activeId = "") {
    const liveNatalBtns = document.querySelectorAll("[data-showcase-persona]");
    const liveGuidedBtns = document.querySelectorAll("[data-guided-showcase]");
    for (const btn of liveNatalBtns) {
      const on = btn.dataset.showcasePersona === activeId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    for (const btn of liveGuidedBtns) {
      const on = btn.dataset.guidedShowcase === activeId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    if (!savedClientChartsStripEl) return;
    ensureSavedClientStripStyles();
    const clients = loadSavedClientCharts();
    const maxCharts = getMaxSavedBirthCharts(heavensEntitlements);
    savedClientChartsStripEl.hidden = false;
    savedClientChartsStripEl.innerHTML = "";

    if (clients.length === 0) {
      if (hasUnsavedGuestBirth && !isSampleBirthProfile && !isAuthSignedInNow()) {
        const displayLabel = String(birthProfile?.firstName || birthProfile?.titleLocation || birthProfile?.dateStr || "Birth Sky").trim();
        const activeChip = document.createElement("button");
        activeChip.type = "button";
        activeChip.className = "natal-showcase-pill is-active";
        activeChip.textContent = displayLabel;
        activeChip.title = `${displayLabel} \u00b7 ${birthProfile?.dateStr || ""} (unsaved preview — click Edit to adjust)`;
        activeChip.setAttribute("aria-pressed", "true");
        activeChip.addEventListener("click", () => {
          soundEngine.play("tapSoft");
          if (isMobileViewport() && activeMobileSheet) {
            closeMobileSheet({ silent: true });
          }
          onboardingController?.openBirthSetup?.({
            replayTour: false,
            prefillSaved: true,
            mode: "edit",
          });
        });
        savedClientChartsStripEl.appendChild(activeChip);

        const saveBtn = document.createElement("button");
        saveBtn.id = "btn-save-guest-birth-chart";
        saveBtn.type = "button";
        saveBtn.className = "natal-showcase-pill natal-showcase-pill--save";
        saveBtn.textContent = "Save Birth Sky";
        saveBtn.title = "Sign in free to save your Birth Sky";
        saveBtn.addEventListener("click", () => {
          promptSignInToSaveGuestBirth();
        });
        savedClientChartsStripEl.appendChild(saveBtn);
        heavensAccountRef?.sync?.();
        return;
      }

      const castBtn = document.createElement("button");
      castBtn.type = "button";
      castBtn.className = "natal-showcase-pill natal-showcase-pill--add";
      castBtn.textContent = "+ Cast Your Birth Chart";
      castBtn.title = "Enter your birth date, time, and place — calculated privately on this device";
      castBtn.addEventListener("click", () => {
        soundEngine.play("tapSoft");
        if (isMobileViewport() && activeMobileSheet) {
          closeMobileSheet({ silent: true });
        }
        onboardingController?.openBirthSetup?.({
          replayTour: false,
          prefillSaved: false,
          mode: "first",
        });
      });
      savedClientChartsStripEl.appendChild(castBtn);
      heavensAccountRef?.sync?.();
      return;
    }

    for (const c of clients) {
      const isCur = !isSampleBirthProfile && Boolean(
        (c.chartId && birthProfile?.chartId && c.chartId === birthProfile.chartId) ||
        (String(birthProfile?.firstName || "").trim().toLowerCase() === String(c.firstName || "").trim().toLowerCase()
          && birthProfile?.dateStr === c.dateStr
          && String(birthProfile?.timeStr || "").slice(0, 5) === String(c.timeStr || "").slice(0, 5))
      );
      const displayLabel = String(c.firstName || c.titleLocation || c.dateStr).trim();
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `natal-showcase-pill${isCur ? " is-active" : ""}`;
      pill.textContent = displayLabel;
      pill.title = `${displayLabel} \u00b7 ${c.dateStr} \u00b7 ${c.label || ""}`;
      pill.setAttribute("aria-pressed", String(isCur));
      pill.addEventListener("click", () => {
        applyBirthProfileUpdate({ ...c, isSample: false }, { isSample: false, persistLocal: true, skipServerSync: true });
        if (birthFirstNameInput) birthFirstNameInput.value = c.firstName || "";
        syncShowcaseAndClientPills("");
        dispatchTarotSurfaceSync();
        soundEngine.play("tapSoft");
      });
      savedClientChartsStripEl.appendChild(pill);
    }

    // Plus button right next to user's saved chart(s) — triggers Early Access paywall when adding beyond 1 chart!
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "natal-showcase-pill natal-showcase-pill--add";
    addBtn.dataset.chartAddBtn = "true";
    addBtn.textContent = "+";
    addBtn.setAttribute("aria-label", "Add another birth chart");
    addBtn.title = maxCharts > 1
      ? `Add another birth chart (${clients.length} / ${maxCharts} saved)`
      : "Add another birth chart (Early Access)";
    addBtn.addEventListener("click", () => {
      btnSaveClientChart?.click?.();
    });
    savedClientChartsStripEl.appendChild(addBtn);

    heavensAccountRef?.sync?.();
  }

  function selectShowcasePersona(personaId, { launchGuide = false } = {}) {
    const p = SHOWCASE_PERSONAS[personaId] || SHOWCASE_PERSONAS.rowan;
    applyBirthProfileUpdate(
      { ...p, isSample: true },
      { isSample: true, persistLocal: false, skipServerSync: true, skipBusDispatch: true }
    );
    if (birthFirstNameInput) birthFirstNameInput.value = p.firstName || "";
    syncShowcaseAndClientPills(p.id);
    const truthSnap = getOrComputeVerifiedTruthSnapshot({ force: true });
    stateBus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
      personaId: p.id,
      profile: birthProfile,
      natalChart,
      skyState: currentSkyState,
      atlasStack: [...atlasStack],
      observationDate: getCurrentObservationIso(),
      truthSnapshot: truthSnap,
    });
    syncCompassBearingMirrors();
    natalWheelController?.clearSelection?.();
    syncNatalWheel?.({ force: true });
    dispatchTarotSurfaceSync();
    soundEngine.play("tapSoft");
    if (launchGuide) {
      openPersonalizedTour({ displayName: p.firstName, birthProfileOverride: { ...p }, syncAccount: false });
    }
  }

  for (const btn of natalShowcaseBtns) {
    if (btn.dataset.showcaseBound === "1") continue;
    btn.dataset.showcaseBound = "1";
    btn.addEventListener("click", () => selectShowcasePersona(btn.dataset.showcasePersona));
  }
  for (const btn of guidedShowcaseBtns) {
    if (btn.dataset.showcaseBound === "1") continue;
    btn.dataset.showcaseBound = "1";
    btn.addEventListener("click", () => selectShowcasePersona(btn.dataset.guidedShowcase, { launchGuide: true }));
  }
  birthFirstNameInput?.addEventListener("change", () => {
    const clean = String(birthFirstNameInput.value || "").trim();
    if (birthProfile) {
      applyBirthProfileUpdate(
        { firstName: clean },
        { isSample: isSampleBirthProfile, persistLocal: !isSampleBirthProfile, skipServerSync: true }
      );
      dispatchTarotSurfaceSync();
    }
  });
  btnSaveClientChart?.addEventListener("click", () => {
    soundEngine.play("tapSoft");
    if (!isAuthSignedInNow() && hasUnsavedGuestBirth && !isSampleBirthProfile) {
      promptSignInToSaveGuestBirth();
      return;
    }
    if (requiresBirthAccountGate({ intent: "edit_birth" })) {
      heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
      return;
    }
    const gate = canAddAnotherBirthChart({ showUi: true });
    if (!gate.ok) return;
    if (isMobileViewport() && activeMobileSheet) {
      closeMobileSheet({ silent: true });
    }
    if (onboardingController?.openBirthSetup) {
      onboardingController.openBirthSetup({
        replayTour: false,
        prefillSaved: false,
        mode: "add",
      });
      return;
    }
    const nameRaw = String(birthFirstNameInput?.value || birthProfile?.firstName || "").trim();
    const label = nameRaw || `Chart (${birthProfile?.dateStr || "Birth"})`;
    const upRes = upsertSavedBirthChart(
      {
        ...birthProfile,
        chartId: undefined,
        firstName: label,
        isSample: false,
      },
      { maxCharts: gate.maxCharts }
    );
    if (!upRes.ok && upRes.reason === "limit_reached") {
      showShareToast(`${upRes.charts.length} / ${gate.maxCharts} saved \u2014 remove a chart to add another`);
      return;
    }
    if (upRes.ok && upRes.chart) {
      applyBirthProfileUpdate(upRes.chart, { isSample: false, persistLocal: true, skipServerSync: true });
    }
    syncShowcaseAndClientPills("");
  });
  syncShowcaseAndClientPills(isSampleBirthProfile ? resolveActivePersonaId(birthProfile) : "");

  function isSignedInForLiveLeda() {
    try {
      if (window.PathfindrAuth?.currentUser || window.PathfindrAuth?.user) return true;
      const preview = new URLSearchParams(window.location.search).get("ledaPreview");
      if (preview && preview.trim()) return true;
    } catch {
      // Ignore
    }
    return false;
  }

  function openDefaultGuidedExperience(profileOverride = null, { preferVoicedWhenSignedOut = false } = {}) {
    const activeProf = profileOverride && typeof profileOverride === "object" ? profileOverride : birthProfile;
    const savedFirstName = String(activeProf?.firstName || "").trim();
    const hasPersonalChart = Boolean(activeProf && !activeProf.isSample && (profileOverride ? true : !isSampleBirthProfile));

    // ALWAYS prioritize the user's own saved personal/client birth chart!
    if (hasPersonalChart) {
      openPersonalizedTour({
        displayName: savedFirstName,
        birthProfileOverride: profileOverride || null,
      });
      return;
    }

    // Default showcase experience: launch Rowan's verified 7-chapter modular tour (zero legacy PII)
    if (preferVoicedWhenSignedOut) {
      const showcase = SHOWCASE_PERSONAS.rowan;
      openPersonalizedTour({
        displayName: showcase.firstName,
        birthProfileOverride: { ...showcase },
        syncAccount: false,
      });
      return;
    }
    if (onboardingController?.openBirthSetup) {
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
      }
      onboardingController.openBirthSetup({
        replayTour: false,
        prefillSaved: hasPersonalChart,
        launchPersonalGuide: true,
      });
      return;
    }
    const showcase = SHOWCASE_PERSONAS.rowan;
    openPersonalizedTour({
      displayName: showcase.firstName,
      birthProfileOverride: { ...showcase },
      syncAccount: false,
    });
  }

  btnTopGuide?.addEventListener("click", () => {
    openDefaultGuidedExperience();
  });
  btnMobileGuide?.addEventListener("click", () => {
    openDefaultGuidedExperience();
  });
  btnLaunchGuidedTour?.addEventListener("click", () => {
    openDefaultGuidedExperience();
  });
  btnGuidedSignInVoice?.addEventListener("click", (e) => {
    e.stopPropagation();
    const action = btnGuidedSignInVoice.dataset.action || "signin";
    if (action === "tiers") {
      openUpgradeDrawer({ featureKey: "all_guide_lessons" });
    } else {
      heavensAccount.open();
    }
  });

  btnGuidedPace?.addEventListener("click", () => {
    const curIdx = GUIDED_PACE_STEPS.indexOf(guidedState.paceRate || 1.0);
    const nextRate = GUIDED_PACE_STEPS[(curIdx + 1) % GUIDED_PACE_STEPS.length];
    guidedState.paceRate = nextRate;
    if (guidedAudio) {
      try { guidedAudio.playbackRate = nextRate; } catch {}
    }
    if (guidedState.playing && !guidedState.voiceEnabled && !guidedState.completed) {
      const dur = getCurrentStepDuration();
      scheduleGuidedAdvance(Math.max(2200, ((dur - guidedState.stepElapsedSec) / nextRate) * 1000 + 900), guidedState.speechToken);
    }
    syncGuidedVoiceUi();
  });
  if (guidedMiniDiagramEl) {
    const triggerDiag = () => retriggerCurrentGuidedInstrument({ toggleOrbital: true, sourceEl: guidedMiniDiagramEl });
    guidedMiniDiagramEl.addEventListener("click", triggerDiag);
    guidedMiniDiagramEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        triggerDiag();
      }
    });
  }
  guidedFormulaLineEl?.addEventListener("click", () => {
    retriggerCurrentGuidedInstrument({ toggleOrbital: false, sourceEl: guidedFormulaLineEl });
  });
  function toggleGuidedFullscreen(forceNext = null) {
    if (!isGuidedTourOpen) return;
    const next = forceNext != null ? Boolean(forceNext) : !guidedState.isGuidedFullscreen;
    guidedState.isGuidedFullscreen = next;
    document.body.classList.toggle("is-guided-fullscreen", next);
    btnGuidedFullscreen?.classList.toggle("is-active", next);
    btnGuidedFullscreen?.setAttribute("aria-pressed", String(next));
    if (guidedFullscreenLabel) {
      guidedFullscreenLabel.textContent = next ? "\u2715 Exit Full" : "\u26F6 Full Screen";
    }
    requestAnimationFrame(() => syncGuidedOrreryBounds());
  }
  btnGuidedFullscreen?.addEventListener("click", () => toggleGuidedFullscreen());

  function setGuidedReadingFor(nextMode) {
    const mode = String(nextMode || "other").toLowerCase() === "self" ? "self" : "other";
    guidedState.readingFor = mode;
    guidedState.readingForUserTouched = true;
    document.querySelectorAll("[data-reading-for]").forEach((btn) => {
      const act = btn.dataset.readingFor === mode;
      btn.classList.toggle("is-active", act);
      btn.setAttribute("aria-pressed", String(act));
    });
    if (isGuidedTourOpen) {
      const keepLesson = guidedState.lessonIdx;
      const keepStep = guidedState.stepIdx;
      const cleanName = String(guidedPersonalizeNameEl?.value || birthProfile?.firstName || "").trim();
      const activeModeId = guidedState.activePersonalTour?.mode;
      const activeTemplate = activeModeId && listEpisodeTemplates().includes(activeModeId)
        ? activeModeId
        : (IS_FIRST_SKY_ENTRY && listEpisodeTemplates().includes("first_sky_interactive")
            ? "first_sky_interactive"
            : "intro_astrology_course");
      const recompiled = compileEpisode(activeTemplate, {
        displayName: cleanName,
        readingFor: mode,
        birthProfile: cleanName ? { ...birthProfile, firstName: cleanName } : birthProfile,
        observerLocation: localProfile,
        natalChart,
        dailyBrief: currentDailyBrief,
        skyState: currentSkyState,
        nowDateStr: IS_FIRST_SKY_ENTRY ? resolveGuidedPickedDateStr() : (currentSkyState?.dateStr || resolveGuidedPickedDateStr()),
        ...(currentSkyState?.timeStr ? { nowTimeStr: currentSkyState.timeStr } : {}),
        catalogs,
      });
      guidedState.activePersonalTour = recompiled;
      activeGuidedLessons = recompiled.lessons;
      guidedState.lessonIdx = Math.min(keepLesson, Math.max(0, activeGuidedLessons.length - 1));
      guidedState.stepIdx = Math.min(keepStep, Math.max(0, (activeGuidedLessons[guidedState.lessonIdx]?.steps?.length || 1) - 1));
      guidedState.lastAspectAngleDeg = null;
      guidedState.lastInteractiveBeatKey = "";
      guidedState.lastClockKey = "";
      guidedState.lastGeomKey = "";
      guidedState.lastMagicSquareKey = "";
      guidedState.lastTarotPlateKey = "";
      renderGuidedStep({ immediateSky: true });
    }
  }
  document.querySelectorAll("[data-reading-for]").forEach((btn) => {
    btn.addEventListener("click", () => setGuidedReadingFor(btn.dataset.readingFor));
  });

  // Tap-to-Pause & Expand Focused Reading Viewer on the Guided Caption
  function setGuidedReadingExpanded(expand) {
    const next = Boolean(expand);
    document.body.classList.toggle("is-guided-reading-expanded", next);
    guidedCaptionTextEl?.setAttribute("aria-expanded", String(next));
  }
  if (guidedCaptionTextEl) {
    const toggleReadingFolio = () => {
      if (!isGuidedTourOpen) return;
      const currentlyExpanded = document.body.classList.contains("is-guided-reading-expanded");
      if (!currentlyExpanded) {
        if (guidedState.playing) pauseGuidedTour();
        setGuidedReadingExpanded(true);
      } else {
        setGuidedReadingExpanded(false);
        if (!guidedState.playing && !guidedState.completed) resumeGuidedTour();
      }
    };
    guidedCaptionTextEl.addEventListener("click", toggleReadingFolio);
    guidedCaptionTextEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        toggleReadingFolio();
      }
    });
  }

  function launchGuidedMicroEpisode(templateId) {
    if (guidedPersonalizeDateEl && isValidGuidedIsoDate(guidedPersonalizeDateEl.value)) {
      guidedState.pickedDateStr = guidedPersonalizeDateEl.value;
    }
    const cleanName = String(guidedPersonalizeNameEl?.value || birthProfile?.firstName || "").trim();
    const ep = compileEpisode(templateId, {
      displayName: cleanName,
      readingFor: guidedState.readingFor || "other",
      birthProfile: cleanName ? { ...birthProfile, firstName: cleanName } : birthProfile,
      observerLocation: localProfile,
      natalChart,
      dailyBrief: currentDailyBrief,
      skyState: currentSkyState,
      nowDateStr: (IS_FIRST_SKY_ENTRY || guidedState.pickedDateStr)
        ? resolveGuidedPickedDateStr()
        : (currentSkyState?.dateStr || resolveGuidedPickedDateStr()),
      ...(currentSkyState?.timeStr ? { nowTimeStr: currentSkyState.timeStr } : {}),
      catalogs,
    });
    guidedState.activePersonalTour = ep;
    guidedState.lastAspectAngleDeg = null;
    guidedState.lastInteractiveBeatKey = "";
    guidedState.lastClockKey = "";
    guidedState.lastGeomKey = "";
    setGuidedReadingExpanded(false);
    if (guidedPersonalizeBarEl) guidedPersonalizeBarEl.hidden = true;
    btnGuidedPersonalize?.setAttribute("aria-expanded", "false");
    btnGuidedPersonalize?.classList.remove("is-active");
    guidedState.lastMagicSquareKey = "";
    guidedState.lastTarotPlateKey = "";
    openGuidedTour(0, { lessonsOverride: ep.lessons });
    syncGuidedPersonalizeUi();
  }

  // Launch modular bite-size "Cusps Decoded", "Houses vs. Constellations", & /heavens1/ "First Sky" episodes via StoryEngine
  btnGuidedCuspEpisode?.addEventListener("click", () => launchGuidedMicroEpisode("cusp_explainer"));
  btnGuidedHvcEpisode?.addEventListener("click", () => launchGuidedMicroEpisode("houses_vs_constellations"));
  btnGuidedFirstSky?.addEventListener("click", () => {
    if (listEpisodeTemplates().includes("first_sky_interactive")) {
      launchGuidedMicroEpisode("first_sky_interactive");
    }
  });
  btnGuidedOriginalCourse?.addEventListener("click", () => launchGuidedMicroEpisode("intro_astrology_course"));

  // Expose canonical StoryEngine verification & inspection API for Chrome QA Agents
  window.__heavensStoryEngine = {
    listEpisodeTemplates,
    getPickedDateStr: () => resolveGuidedPickedDateStr(),
    setPickedDateStr: (dateStr) => syncGuidedDateInput(dateStr),
    compileEpisode: (templateId, overrides = {}) => compileEpisode(templateId, {
      displayName: String(birthProfile?.firstName || ""),
      readingFor: guidedState.readingFor || "other",
      birthProfile,
      observerLocation: localProfile,
      natalChart,
      dailyBrief: currentDailyBrief,
      skyState: currentSkyState,
      nowDateStr: currentSkyState?.dateStr || resolveGuidedPickedDateStr(),
      ...(currentSkyState?.timeStr ? { nowTimeStr: currentSkyState.timeStr } : {}),
      catalogs,
      ...overrides,
    }),
    launchEpisode: (templateId, overrides = {}) => {
      if (overrides?.nowDateStr && isValidGuidedIsoDate(overrides.nowDateStr)) {
        syncGuidedDateInput(overrides.nowDateStr);
      }
      const ep = compileEpisode(templateId, {
        displayName: String(birthProfile?.firstName || ""),
        readingFor: guidedState.readingFor || "other",
        birthProfile,
        observerLocation: localProfile,
        natalChart,
        dailyBrief: currentDailyBrief,
        skyState: currentSkyState,
        nowDateStr: currentSkyState?.dateStr || resolveGuidedPickedDateStr(),
        ...(currentSkyState?.timeStr ? { nowTimeStr: currentSkyState.timeStr } : {}),
        catalogs,
        ...overrides,
      });
      guidedState.activePersonalTour = ep;
      guidedState.lastAspectAngleDeg = null;
      guidedState.lastInteractiveBeatKey = "";
      guidedState.lastMagicSquareKey = "";
      guidedState.lastTarotPlateKey = "";
      openGuidedTour(0, { lessonsOverride: ep.lessons });
      syncGuidedPersonalizeUi();
      return ep;
    },
    getCurrentEngineFrame: () => guidedState.lastEngineFrame || null,
    getActiveTour: () => guidedState.activePersonalTour || null,
    verifyCurrentChart: (templateId = "intro_astrology_course") => verifyCompiledStoryEndToEnd({
      templateId,
      displayName: String(birthProfile?.firstName || ""),
      readingFor: guidedState.readingFor || "other",
      birthProfile,
      observerLocation: localProfile,
      natalChart,
      isLightPaper: activePresetId === "ARCHIVAL_SUN",
    }),
  };

  // Dedicated /heavens1/ entry-point URL deep-link bootstrap (?date=YYYY-MM-DD&persona=elena&template=...&autoguide=1)
  if (IS_FIRST_SKY_ENTRY) {
    const urlDateParam = params.get("date");
    if (isValidGuidedIsoDate(urlDateParam)) {
      syncGuidedDateInput(urlDateParam);
    } else {
      syncGuidedDateInput();
    }
    const urlRfParam = String(params.get("readingFor") || "").toLowerCase();
    if (urlRfParam === "self" || urlRfParam === "other") {
      guidedState.readingFor = urlRfParam;
      guidedState.readingForUserTouched = true;
      document.querySelectorAll("[data-reading-for]").forEach((btn) => {
        const act = btn.dataset.readingFor === urlRfParam;
        btn.classList.toggle("is-active", act);
        btn.setAttribute("aria-pressed", String(act));
      });
    }
    const urlPersonaKey = String(params.get("persona") || "").toLowerCase();
    const urlPersona = urlPersonaKey && SHOWCASE_PERSONAS[urlPersonaKey] ? SHOWCASE_PERSONAS[urlPersonaKey] : null;
    const urlNameParam = String(params.get("name") || "").trim().slice(0, 40);
    const autoGuideRequested = params.get("autoguide") === "1";
    if (urlPersona || urlNameParam || autoGuideRequested) {
      setTimeout(() => {
        if (urlPersona) {
          const merged = urlNameParam ? { ...urlPersona, firstName: urlNameParam, isSample: true } : { ...urlPersona, isSample: true };
          applyBirthProfileUpdate(merged, { isSample: true, persistLocal: false, skipServerSync: true });
          if (birthFirstNameInput) birthFirstNameInput.value = merged.firstName || "";
          syncShowcaseAndClientPills(urlPersona.id);
        } else if (urlNameParam && guidedPersonalizeNameEl) {
          guidedPersonalizeNameEl.value = urlNameParam;
        }
        if (!autoGuideRequested || isGuidedTourOpen) return;
        const requestedTpl = String(params.get("template") || "").trim();
        const targetTpl = (requestedTpl && listEpisodeTemplates().includes(requestedTpl))
          ? requestedTpl
          : (listEpisodeTemplates().includes("first_sky_interactive") ? "first_sky_interactive" : "intro_astrology_course");
        const activeProf = urlPersona || (isSampleBirthProfile ? SHOWCASE_PERSONAS.rowan : birthProfile);
        const resolvedName = urlNameParam || String(activeProf?.firstName || "");
        openPersonalizedTour({
          displayName: resolvedName,
          birthProfileOverride: urlPersona
            ? { ...urlPersona, ...(urlNameParam ? { firstName: urlNameParam } : {}) }
            : (isSampleBirthProfile ? { ...SHOWCASE_PERSONAS.rowan, ...(urlNameParam ? { firstName: urlNameParam } : {}) } : null),
          templateOverride: targetTpl,
          syncAccount: false,
        });
      }, 160);
    }
  }

  guidedMagicSquareHostEl?.addEventListener("click", (ev) => {
    const cell = ev.target?.closest?.(".msq-cell[data-msq-body]");
    if (!cell || !natalChart) return;
    const body = cell.dataset.msqBody;
    const sign = cell.dataset.msqSign;
    if (!body || !sign || sign === "Noon") return;
    // Resolve NATAL placement longitude first (FLAG-E02), falling back to live planet only if needed
    let targetLon = null;
    if (body === "Sun") targetLon = toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg);
    else if (body === "Moon") targetLon = toFiniteNumberOrNull(natalChart?.moonSign?.eclLonDeg);
    else if (body === "Rising") targetLon = toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg);
    else if (body === "MC") targetLon = toFiniteNumberOrNull(natalChart?.mcSign?.eclLonDeg);
    else {
      const np = (natalChart?.placements || []).find((p) => p?.name === body);
      targetLon = toFiniteNumberOrNull(np?.eclLonDeg);
    }
    const pObj = (currentSkyState?.planets || []).find((b) => b.name === body && Number.isFinite(b.eclLonDeg));
    const lon = targetLon ?? toFiniteNumberOrNull(pObj?.eclLonDeg);
    if (lon !== null) {
      const ids = [];
      if (pObj?.entityIndex != null) ids.push(pObj.entityIndex);
      const vec = eclipticLonLatToJ2000Vec(lon, 0.0, toFiniteNumberOrNull(currentSkyState?.jdUtc) ?? 2461392.5);
      const hostEnt = resolveTruthfulIauHostEntity(vec);
      if (hostEnt != null && !ids.includes(hostEnt)) ids.push(hostEnt);
      if (ids.length) replaceAtlasStack(ids, ids[0], { preserveReadingContext: true });
      setGuidedSkyTargetLons([lon], { durationSec: 1.0, manual: true });
    }
  });

  btnGuidedExit?.addEventListener("click", closeGuidedTour);
  btnGuidedExploreTonight?.addEventListener("click", () => {
    closeGuidedTour();
    if (activeMode !== "local") setMode("local");
  });
  btnGuidedOpenBirth?.addEventListener("click", () => {
    closeGuidedTour();
    setMode("birth");
  });
  btnGuidedReplay?.addEventListener("click", () => {
    guidedState.completed = false;
    guidedState.lessonIdx = 0;
    guidedState.stepIdx = 0;
    guidedState.playing = true;
    renderGuidedStep();
  });
  btnGuidedPrev?.addEventListener("click", () => advanceGuidedStep(-1));
  btnGuidedNext?.addEventListener("click", () => advanceGuidedStep(1));
  btnGuidedPlay?.addEventListener("click", () => {
    if (guidedState.playing) pauseGuidedTour();
    else resumeGuidedTour();
  });
  btnGuidedVoice?.addEventListener("click", () => {
    guidedState.voiceEnabled = !guidedState.voiceEnabled;
    if (!guidedState.voiceEnabled) {
      stopGuidedSpeech({ resetTime: false });
      syncGuidedVoiceUi();
      if (guidedState.playing) {
        const dur = getCurrentStepDuration();
        const pace = guidedState.paceRate || 1.0;
        scheduleGuidedAdvance(Math.max(2200, ((dur - guidedState.stepElapsedSec) / pace) * 1000 + 800), guidedState.speechToken);
      }
    } else {
      syncGuidedVoiceUi();
      if (guidedState.completed) {
        // Legacy static outro MP3 removed; keep completed state captioned cleanly without fetching deleted audio.
      } else if (guidedState.playing) {
        startOrResumeGuidedAudio({ isResume: true });
      }
    }
  });
  btnGuidedMusic?.addEventListener("click", () => {
    guidedState.musicEnabled = !guidedState.musicEnabled;
    if (guidedState.musicEnabled) {
      startGuidedMusicIfEnabled();
    } else {
      guidedMusicInterruptedByBackground = false;
      stopGuidedMusic();
    }
    syncGuidedVoiceUi();
  });

  function pauseAllHeavensAudioForBackground() {
    if (isGuidedTourOpen && guidedState.musicEnabled) {
      guidedMusicInterruptedByBackground = true;
    }
    if (isGuidedTourOpen && guidedState.playing) {
      guidedTourInterruptedByBackground = true;
      pauseGuidedTour();
    } else if (guidedAudio && !guidedAudio.paused) {
      try { guidedAudio.pause(); } catch {}
    }
    stopGuidedMusic();
    onboardingController?.pauseAudio?.();
    soundEngine.suspend?.();
  }

  function resumeHeavensAudioAfterForeground() {
    if (isBrowserAudioInactive()) return;
    soundEngine.resume?.();
    const shouldResumeTour = guidedTourInterruptedByBackground;
    const shouldResumeMusic = guidedMusicInterruptedByBackground;
    guidedTourInterruptedByBackground = false;
    guidedMusicInterruptedByBackground = false;
    if (shouldResumeTour && isGuidedTourOpen && !guidedState.playing && !guidedState.completed) {
      resumeGuidedTour();
    }
    if (shouldResumeMusic && isGuidedTourOpen && guidedState.musicEnabled) {
      startGuidedMusicIfEnabled();
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden || document.visibilityState === "hidden") {
        pauseAllHeavensAudioForBackground();
      } else {
        isPageHiding = false;
        if (typeof document.hasFocus !== "function" || document.hasFocus()) {
          isWindowBlurred = false;
        }
        resumeHeavensAudioAfterForeground();
      }
    });
    document.addEventListener("freeze", () => {
      isPageHiding = true;
      pauseAllHeavensAudioForBackground();
    });
    document.addEventListener("resume", () => {
      isPageHiding = false;
      if (typeof document.hasFocus !== "function" || document.hasFocus()) {
        isWindowBlurred = false;
      }
      resumeHeavensAudioAfterForeground();
    });
    const clearStaleBlurOnInteraction = () => {
      if (isWindowBlurred && !document.hidden) {
        isWindowBlurred = false;
      }
    };
    document.addEventListener("pointerdown", clearStaleBlurOnInteraction, { capture: true, passive: true });
    document.addEventListener("keydown", clearStaleBlurOnInteraction, { capture: true });
  }

  if (typeof window !== "undefined") {
    window.addEventListener("blur", () => {
      isWindowBlurred = true;
      pauseAllHeavensAudioForBackground();
    });
    window.addEventListener("focus", () => {
      isWindowBlurred = false;
      isPageHiding = false;
      resumeHeavensAudioAfterForeground();
    });
    window.addEventListener("pagehide", () => {
      isPageHiding = true;
      pauseAllHeavensAudioForBackground();
    });
    window.addEventListener("pageshow", () => {
      isPageHiding = false;
      if (typeof document === "undefined" || typeof document.hasFocus !== "function" || document.hasFocus()) {
        isWindowBlurred = false;
      }
      resumeHeavensAudioAfterForeground();
    });
    window.addEventListener("beforeunload", () => {
      isPageHiding = true;
      pauseAllHeavensAudioForBackground();
    });
    if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.App?.addListener) {
      try {
        window.Capacitor.Plugins.App.addListener("appStateChange", ({ isActive }) => {
          isNativeBackgrounded = !isActive;
          if (!isActive) {
            pauseAllHeavensAudioForBackground();
          } else {
            isWindowBlurred = false;
            isPageHiding = false;
            resumeHeavensAudioAfterForeground();
          }
        });
      } catch {
        // Ignore Capacitor listener errors in non-native environments.
      }
    }
  }

  // Interactive Engraved Step Scrubber (scrubs voice + 3D animation + precession + chalkboard live!)
  if (guidedScrubberEl) {
    guidedScrubberEl.addEventListener("pointerdown", () => {
      guidedState.isScrubbing = true;
      guidedState.wasPlayingBeforeScrub = guidedState.playing;
      if (guidedState.playing) pauseGuidedTour();
    });
    guidedScrubberEl.addEventListener("input", () => {
      const u = Number(guidedScrubberEl.value) / 1000.0;
      seekGuidedStep(u);
    });
    const finishScrub = () => {
      if (!guidedState.isScrubbing) return;
      guidedState.isScrubbing = false;
      if (guidedState.wasPlayingBeforeScrub) {
        resumeGuidedTour();
      }
    };
    guidedScrubberEl.addEventListener("pointerup", finishScrub);
    guidedScrubberEl.addEventListener("pointercancel", finishScrub);
    guidedScrubberEl.addEventListener("change", finishScrub);
  }

  function syncDemoPlayBtn() {
    if (!btnSkyDemoPlay || !activeDemo) return;
    const playing = Boolean(activeDemo.tourPlaying);
    btnSkyDemoPlay.setAttribute("aria-pressed", String(playing));
    btnSkyDemoPlay.classList.toggle("is-active", playing);
    btnSkyDemoPlay.textContent = playing ? "Pause Motion" : "Play Motion";
  }

  function renderSkyDemoStage({ kicker, title, narration, chips = [], activeChipIdx = 0, onChipClick = null, showPlayToggle = true, scrollIntoView = false }) {
    if (!skyDemoStageEl) return;
    skyDemoStageEl.hidden = false;
    syncSkyDemoStagePlacement();
    document.body.classList.add("has-sky-demo");
    stearnsMargins.setDemoExpanded?.(true);
    if (skyDemoKickerEl) skyDemoKickerEl.textContent = kicker || "LIVE ON SKY";
    if (skyDemoTitleEl) skyDemoTitleEl.textContent = title || "";
    if (skyDemoNarrationEl) skyDemoNarrationEl.textContent = narration || "";
    if (btnSkyDemoPlay) btnSkyDemoPlay.hidden = !showPlayToggle;
    syncDemoPlayBtn();

    if (skyDemoChipsEl) {
      skyDemoChipsEl.textContent = "";
      skyDemoChipsEl.hidden = chips.length === 0;
      chips.forEach((chipLabel, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `sky-demo-chip${idx === activeChipIdx ? " is-active" : ""}`;
        b.textContent = chipLabel;
        b.addEventListener("click", () => {
          if (typeof onChipClick === "function") onChipClick(idx);
        });
        skyDemoChipsEl.appendChild(b);
      });
    }

    if (scrollIntoView) {
      if (isMobileBroadsheet()) {
        skyDemoStageEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        if (isDrawerMode()) {
          setDrawerPane("survey");
          setMenuOpen(true);
        }
        leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }

  function findZodiacConstellationEntity(signName) {
    if (!signName || !catalogs?.meta?.constellations) return null;
    const raw = String(signName).trim().toLowerCase();
    const alias = raw === "scorpio" ? "scorpius" : (raw === "capricorn" ? "capricornus" : raw);
    const cons = catalogs.meta.constellations;
    const list = Array.isArray(cons) ? cons : Object.values(cons);
    const hit = list.find((c) => String(c?.name || "").toLowerCase() === alias);
    return hit ? (hit.entityIndex ?? hit.entity_index ?? hit.index ?? null) : null;
  }

  function getConstellationCentroidEclLon(signName) {
    const cid = findZodiacConstellationEntity(signName);
    if (cid == null || !catalogs?.meta?.constellations) return null;
    const cons = catalogs.meta.constellations;
    const list = Array.isArray(cons) ? cons : Object.values(cons);
    const cObj = list.find((c) => (c?.entityIndex ?? c?.entity_index ?? c?.index) === cid);
    const vec = cObj?.centroidJ2000;
    if (!Array.isArray(vec) || vec.length < 3) return null;
    const [x, y, z] = vec.map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
    // Rotate J2000 equatorial unit vector into J2000 ecliptic coordinates via exact IAU J2000 obliquity
    const eps = (meanObliquityDeg(2451545.0) * Math.PI) / 180;
    const ye = y * Math.cos(eps) + z * Math.sin(eps);
    return mod360((Math.atan2(ye, x) * 180) / Math.PI);
  }

  function applyCurrentDemoStep({ isInitialOpen = false } = {}) {
    if (!activeDemo) return;
    const { kind, stepIdx, meta } = activeDemo;

    if (kind === "natal_placement") {
      const targetLon = toFiniteNumberOrNull(meta.targetLonDeg);
      if (targetLon === null) return;
      const signIdx = Number.isInteger(meta.signIndex) ? meta.signIndex : (Math.floor(mod360(targetLon) / 30) % 12);
      const degInSign = toFiniteNumberOrNull(meta.degreeInSign) ?? (mod360(targetLon) - signIdx * 30);
      const natalVec = resolveNatalJ2000Vec(meta.bodyName, targetLon);
      const spec = {
        mode: "natal_placement",
        label: meta.label || `${meta.bodyName || "Placement"}`,
        planetName: meta.bodyName || "",
        targetLonDeg: targetLon,
        vec: natalVec,
        signIndex: signIdx,
        signStartLonDeg: signIdx * 30,
        degreeInSign: degInSign,
        sweepDurationSec: 1.55,
        animateSweep: true,
        tone: meta.isRetrograde ? "retrograde" : "gold",
        dimBackground: false,
        paused: false,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);
      // Smoothly ease-in-out spin the sky to reveal below-horizon Natal placements when tapped!
      if (isInitialOpen && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
        spinSkyToRevealTarget({ lonDeg: targetLon, vec: natalVec, label: spec.label });
      }
      // Keep the sky clean — reading plate already displays the natal placement details!
      if (skyDemoStageEl) skyDemoStageEl.hidden = true;
      document.body.classList.remove("has-sky-demo");
      syncTargetStatusBanner();
      return;
    }

    if (kind === "aspect_tour") {
      if (isGuidedTourOpen && !guidedState.detailedSkyView) {
        clearAllIsolation();
      }
      const step = ASPECT_TOUR_STEPS[stepIdx % ASPECT_TOUR_STEPS.length];
      const anchorDeg = meta.anchorDeg ?? getVisibleEclipticAnchorDeg();
      const lonBDeg = mod360(anchorDeg + step.angleDeg);
      const ex = ASPECT_EXPLAINERS[step.name];
      const signA = ZODIAC_SIGNS[Math.floor(anchorDeg / 30) % 12]?.name || "";
      const signB = ZODIAC_SIGNS[Math.floor(lonBDeg / 30) % 12]?.name || "";

      const spec = {
        mode: "aspect",
        aspectName: step.name,
        angleDeg: step.angleDeg,
        lonADeg: anchorDeg,
        lonBDeg,
        labelA: signA,
        labelB: signB,
        tone: step.tone,
        paused: !activeDemo.tourPlaying,
        animated: true,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      renderSkyDemoStage({
        kicker: "LIVE ON SKY \u00b7 ECLIPTIC GEOMETRY",
        title: `${step.angleDeg}\u00b0 ${step.name.toUpperCase()} (${ex?.fractionOfCircle || ""})`,
        narration: ex
          ? `${step.angleDeg}\u00b0 ${step.name}: ${ex.geometryNote} ${ex.howAstrologersReadIt}`
          : `${step.angleDeg}\u00b0 ${step.name} highlighted along the Ecliptic.`,
        chips: ASPECT_TOUR_STEPS.map((s) => s.chip),
        activeChipIdx: stepIdx % ASPECT_TOUR_STEPS.length,
        onChipClick: (idx) => {
          if (!activeDemo) return;
          activeDemo.stepIdx = idx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 4500);
        },
        showPlayToggle: true,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "transit_aspect") {
      const hit = meta.hit;
      const isGlobalHit = hit?.kind === "global_aspect";
      const isNatalHit = !isGlobalHit && (hit?.kind === "natal_aspect" || hit?.isTransit === false);
      const livePlanets = getAllLivePlanets(currentSkyState);
      const findLiveBody = (name) => {
        if (!name) return null;
        const lower = String(name).trim().toLowerCase();
        return livePlanets.find((p) => String(p?.name || "").trim().toLowerCase() === lower) || null;
      };

      const aspName = hit?.aspectName || "Trine";
      const angleDeg = toFiniteNumberOrNull(hit?.angleDeg) ?? 120;
      const ex = ASPECT_EXPLAINERS[aspName];

      let lonADeg = null;
      let lonBDeg = null;
      let labelA = "Anchor";
      let labelB = "Planet";
      let vecAJ2000 = null;
      let vecBJ2000 = null;
      let peakLonDeg = null;
      let kicker = "LIVE TRANSIT BEAM ON SKY";
      let title = "";
      let narration = "";

      if (isGlobalHit) {
        const bodyAName = hit.bodyA || hit.transitBodyName || hit.transitPlanet || "Planet A";
        const bodyBName = hit.bodyB || hit.natalBodyName || hit.natalLabel || "Planet B";
        const liveA = findLiveBody(bodyAName);
        const liveB = findLiveBody(bodyBName);
        // Universal Legend parity with aspect-geometry-inset.js:
        // Gold Anchor (lonADeg) = Body B (natalLonDeg slot), Cyan Sweeping Leg (lonBDeg) = Body A (transitLonDeg slot)
        lonADeg = toFiniteNumberOrNull(hit.natalLonDeg ?? hit.lonBDeg ?? liveB?.eclLonDeg);
        lonBDeg = toFiniteNumberOrNull(hit.transitLonDeg ?? hit.lonADeg ?? liveA?.eclLonDeg);
        labelA = `Live ${bodyBName}`;
        labelB = bodyAName;
        vecAJ2000 = liveB?.j2000Vec || null;
        vecBJ2000 = liveA?.j2000Vec || null;
        kicker = "OVERHEAD SKY ALIGNMENT";
        title = `${bodyAName.toUpperCase()} ${angleDeg}\u00b0 ${aspName.toUpperCase()} ${bodyBName.toUpperCase()}`;
        narration = ex
          ? `Connected live on the Ecliptic: ${bodyAName} in ${hit?.transitSign || ""} forms a ${angleDeg}\u00b0 ${aspName} with ${bodyBName} in ${hit?.natalSign || ""} overhead. ${ex.howAstrologersReadIt}`
          : `${bodyAName} forms a ${angleDeg}\u00b0 ${aspName} with ${bodyBName} overhead along the Ecliptic.`;
      } else if (isNatalHit) {
        const bodyAName = hit.transitBodyName || hit.transitPlanet || hit.planetA || hit.bodyA || "Planet A";
        const bodyBName = hit.natalBodyName || hit.natalLabel || hit.planetB || hit.bodyB || "Natal Point";
        const entryA = resolveNatalEntryFromChart(bodyAName);
        const entryB = resolveNatalEntryFromChart(bodyBName);
        const lonBodyA = toFiniteNumberOrNull(hit.transitLonDeg ?? hit.lonADeg ?? entryA?.eclLonDeg);
        const lonBodyB = toFiniteNumberOrNull(hit.natalLonDeg ?? hit.lonBDeg ?? entryB?.eclLonDeg);
        // Universal Legend parity with aspect-geometry-inset.js: Gold Anchor = Body B, Cyan Sweeping Leg = Body A
        lonADeg = lonBodyB;
        lonBDeg = lonBodyA;
        labelA = bodyBName;
        labelB = bodyAName;
        vecAJ2000 = resolveNatalJ2000Vec(bodyBName, lonBodyB);
        vecBJ2000 = resolveNatalJ2000Vec(bodyAName, lonBodyA);
        kicker = "NATAL CHART ASPECT";
        title = `${bodyAName.toUpperCase()} ${angleDeg}\u00b0 ${aspName.toUpperCase()} ${bodyBName.toUpperCase()}`;
        narration = ex
          ? `In your birth chart: natal ${bodyAName} in ${hit?.transitSign || ""} forms a ${angleDeg}\u00b0 ${aspName} to your natal ${bodyBName} in ${hit?.natalSign || ""}. ${ex.howAstrologersReadIt}`
          : `Natal ${bodyAName} forms a ${angleDeg}\u00b0 ${aspName} to your natal ${bodyBName} in your birth chart.`;
      } else {
        const transitName = hit?.transitBodyName || hit?.transitPlanet || "Planet";
        const natalName = hit?.natalLabel || hit?.natalBodyName || "Natal Point";
        const liveTransitBody = findLiveBody(transitName);
        const natalEntry = resolveNatalEntryFromChart(hit?.natalBodyName || natalName);
        const natalLon = toFiniteNumberOrNull(hit?.natalLonDeg ?? hit?.lonBDeg ?? natalEntry?.eclLonDeg);
        const liveTransitLon = toFiniteNumberOrNull(hit?.transitLonDeg ?? hit?.lonADeg ?? liveTransitBody?.eclLonDeg);
        // Universal Legend 1:1 parity with Aspect Wheel & Guided Tour:
        // lonADeg = GOLD Fixed Anchor (Natal body/angle), lonBDeg = CYAN Sweeping Leg (Live Transit body)!
        lonADeg = natalLon;
        lonBDeg = liveTransitLon;
        labelA = natalName;
        labelB = transitName;
        vecAJ2000 = resolveNatalJ2000Vec(hit?.natalBodyName || natalName, natalLon);
        vecBJ2000 = liveTransitBody?.j2000Vec || null;
        peakLonDeg = toFiniteNumberOrNull(hit?.peakTransitLonDeg);
        kicker = "LIVE TRANSIT BEAM ON SKY";
        title = `${transitName.toUpperCase()} ${angleDeg}\u00b0 ${aspName.toUpperCase()} ${natalName.toUpperCase()}`;
        narration = ex
          ? `Connected live on the Ecliptic: ${transitName} in ${hit?.transitSign || ""} forms a ${angleDeg}\u00b0 ${aspName} to your ${natalName} in ${hit?.natalSign || ""}. ${ex.howAstrologersReadIt}`
          : `${transitName} forms a ${angleDeg}\u00b0 ${aspName} to your ${natalName} right across the live Ecliptic.`;
      }

      if (lonADeg === null || lonBDeg === null) {
        // Strict Law 1 fail-closed: never draw a fabricated ecliptic beam from viewport anchor!
        activeDemo = null;
        return;
      }

      const spec = {
        mode: "aspect",
        aspectName: aspName,
        angleDeg,
        orbDeg: toFiniteNumberOrNull(hit?.orbDeg),
        lonADeg,
        lonBDeg,
        vecAJ2000,
        vecBJ2000,
        peakLonDeg,
        labelA,
        labelB,
        isRetrograde: Boolean(hit?.bodyARx ?? hit?.isRetrogradeA ?? hit?.isRetrograde),
        isRetrogradeA: Boolean(hit?.bodyBRx ?? hit?.isRetrogradeB ?? hit?.natalIsRetrograde),
        tone: hit?.tone || "flow",
        paused: false,
        animated: true,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      renderSkyDemoStage({
        kicker,
        title,
        narration,
        chips: [isGlobalHit ? "Sky Alignment" : (isNatalHit ? "Natal Aspect" : "Active Transit"), "Tour All 5 Aspects"],
        activeChipIdx: 0,
        onChipClick: (idx) => {
          if (idx === 1) startSkyDemo({ kind: "aspect", aspectName: aspName });
        },
        showPlayToggle: false,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "retrograde") {
      const pName = meta.planetName || "Jupiter";
      if (!isGuidedTourOpen && atlasStack.length > 0) {
        atlasStack = [];
        inspectedEntityIndex = null;
        engine.focus.clear();
        syncAllStackViews({ preserveReadingContext: true });
      }
      const phase = RETROGRADE_PHASE_STEPS[stepIdx % RETROGRADE_PHASE_STEPS.length];
      if (!meta.loopData) {
        meta.loopData = resolveRetrogradeLoopData(pName);
      }
      const isSchematic = Boolean(meta.loopData.isEclipticSchematic);
      const justClicked = Boolean(meta.justClickedChip);
      meta.justClickedChip = false;

      const spec = {
        mode: "retrograde",
        planetName: pName,
        pathJ2000: meta.loopData.pathJ2000,
        stationRxIdx: meta.loopData.stationRxIdx,
        stationDirIdx: meta.loopData.stationDirIdx,
        phaseId: phase.id,
        keepProgress: !isInitialOpen && !justClicked,
        jumpToPhase: justClicked,
        paused: !activeDemo.tourPlaying,
        animated: true,
      };
      if (isGuidedTourOpen) {
        const rxBody = (currentSkyState?.planets || []).find((b) => b.name === pName);
        if (rxBody) {
          const ids = [];
          if (rxBody.entityIndex != null) ids.push(rxBody.entityIndex);
          if (Number.isFinite(rxBody.eclLonDeg)) {
            const conEnt = findZodiacConstellationEntity(ZODIAC_SIGNS[Math.floor(mod360(rxBody.eclLonDeg) / 30) % 12]?.name);
            if (conEnt != null && !ids.includes(conEnt)) ids.push(conEnt);
          }
          if (ids.length) replaceAtlasStack(ids, ids[0], { preserveReadingContext: true });
        }
      }
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      const baseNarration = phase.narration(pName);
      const skyEraWord = activeMode === "birth" ? "your birth sky\u2019s" : "today\u2019s";
      const horizonReason = meta.loopData?.isBelowHorizon === false
        ? `while ${pName} sits low near your horizon`
        : `while ${pName} is below your horizon`;
      const narration = isSchematic
        ? `${baseNarration} (Schematic along ${skyEraWord} visible Ecliptic ${horizonReason}.)`
        : baseNarration;

      renderSkyDemoStage({
        kicker: isSchematic
          ? "SKY DIAGRAM \u00b7 RETROGRADE MECHANICS"
          : `LIVE ON SKY \u00b7 ${pName.toUpperCase()} RETROGRADE`,
        title: phase.title,
        narration,
        chips: RETROGRADE_PHASE_STEPS.map((s) => s.chip),
        activeChipIdx: stepIdx % RETROGRADE_PHASE_STEPS.length,
        onChipClick: (idx) => {
          if (!activeDemo) return;
          activeDemo.meta.justClickedChip = true;
          activeDemo.stepIdx = idx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 2250);
        },
        showPlayToggle: true,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "precession") {
      const signs = meta.signs || [2, 1, 4, 0];
      // In Full-Screen Guided Tour (Lesson V: 3 steps), hold ONE clear visible zodiac sign steady
      // so Step 1 highlights the 30° Tropical bracket, Step 2 isolates the offset background IAU
      // star constellation (~24° east) with a gold drift bridge, and Step 3 reveals both together!
      const signIdx = isGuidedTourOpen ? (signs[0] ?? 2) : signs[stepIdx % signs.length];
      const sign = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[2];
      const prevSign = ZODIAC_SIGNS[(signIdx + 11) % 12];
      const startDeg = signIdx * 30;
      const endDeg = startDeg + 30;
      const showDriftArc = isGuidedTourOpen && stepIdx >= 1;

      if (isGuidedTourOpen) {
        if (stepIdx === 1) {
          // Focus handled dynamically by applyPrecessionEpochAtFrac (Aries at 150 BCE -> Aries + Pisces at 2026 CE)
          const ariesEnt = findZodiacConstellationEntity("Aries");
          if (ariesEnt != null) {
            guidedState.precessionFocusPhase = "aries_only";
            replaceAtlasStack([ariesEnt], ariesEnt, { preserveReadingContext: true });
          }
        } else if (stepIdx === 2) {
          // Precession Dual-Layer Proof: illuminate real Pisces (~37°) + Aries (~25°) behind uniform 30° cyan boxes!
          const pair = [findZodiacConstellationEntity("Pisces"), findZodiacConstellationEntity("Aries")].filter((x) => x != null);
          if (pair.length) replaceAtlasStack(pair, pair[0], { preserveReadingContext: true });
        } else if (atlasStack.length > 0) {
          atlasStack = [];
          inspectedEntityIndex = null;
          engine.focus.clear();
          syncAllStackViews({ preserveReadingContext: true });
        }
      }

      const spec = {
        mode: "precession",
        signIndex: signIdx,
        signName: sign.name,
        tropicalStartDeg: startDeg,
        tropicalEndDeg: endDeg,
        showDriftArc: isGuidedTourOpen && stepIdx === 1,
        driftSpanDeg: 30.4,
        showRimHighlight: Boolean(isGuidedTourOpen && stepIdx === 0),
        multiBrackets: isGuidedTourOpen && stepIdx === 2
          ? [{ startDeg: 330, spanDeg: 30 }, { startDeg: 0, spanDeg: 30 }, { startDeg: 30, spanDeg: 30 }]
          : null,
        iauSpans: isGuidedTourOpen && stepIdx === 2
          ? [{ startDeg: 352.0, spanDeg: 37.1 }, { startDeg: 29.1, spanDeg: 24.7 }]
          : null,
        dimBackground: !(isGuidedTourOpen && stepIdx === 2),
        paused: !activeDemo.tourPlaying,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      renderSkyDemoStage({
        kicker: "LIVE ON SKY \u00b7 AXIAL PRECESSION (~24\u00b0 SHIFT)",
        title: `TROPICAL ${sign.name.toUpperCase()} (${startDeg}\u00b0\u2013${endDeg}\u00b0) VS. STARS OF ${prevSign.name.toUpperCase()}`,
        narration: `The glowing 30\u00b0 bracket marks seasonal Tropical ${sign.name} along the Ecliptic. Due to Earth\u2019s 26,000-year axial wobble, those degrees now sit largely in front of the actual star pattern of ${prevSign.name}.`,
        chips: signs.map((si) => ZODIAC_SIGNS[si]?.name || ""),
        activeChipIdx: stepIdx % signs.length,
        onChipClick: (idx) => {
          if (!activeDemo) return;
          activeDemo.stepIdx = idx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 5000);
        },
        showPlayToggle: true,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "elements") {
      const step = ELEMENT_TOUR_STEPS[stepIdx % ELEMENT_TOUR_STEPS.length];
      if (isGuidedTourOpen) {
        const elemConIds = (step.signIndices || [])
          .map((si) => findZodiacConstellationEntity(ZODIAC_SIGNS[si]?.name))
          .filter((id) => id != null);
        if (elemConIds.length > 0) {
          replaceAtlasStack(elemConIds, elemConIds[0], { preserveReadingContext: true });
        }
      }
      const spec = {
        mode: "elements",
        element: step.element,
        signIndices: step.signIndices,
        paused: !activeDemo.tourPlaying,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      // Of-date ecliptic -> of-date equatorial vector MUST use eqToEnuMatrix (E only, NOT E*P skyMatrix!)
      const M = currentSkyState?.eqToEnuMatrix || currentSkyState?.skyMatrix;
      const epsRad = (resolveActiveObliquityDeg() * Math.PI) / 180;
      const visSignNames = [];
      const belowSignNames = [];
      if (M) {
        for (const sIdx of step.signIndices) {
          const midLon = ((sIdx * 30 + 15) * Math.PI) / 180;
          const ex = Math.cos(midLon);
          const ey = Math.sin(midLon) * Math.cos(epsRad);
          const ez = Math.sin(midLon) * Math.sin(epsRad);
          const enuZ = M[2] * ex + M[5] * ey + M[8] * ez;
          const sName = ZODIAC_SIGNS[sIdx]?.name || "";
          if (enuZ > 0.01) visSignNames.push(sName);
          else belowSignNames.push(sName);
        }
      }
      const visVerb = visSignNames.length === 1 ? "sits" : "sit";
      const belowVerb = belowSignNames.length === 1 ? "waits" : "wait";
      const visNote = visSignNames.length && belowSignNames.length
        ? ` Right now ${visSignNames.join(" & ")} ${visVerb} above your horizon while ${belowSignNames.join(" & ")} ${belowVerb} below the rim.`
        : "";

      renderSkyDemoStage({
        kicker: "LIVE ON SKY \u00b7 ELEMENTAL TRIANGLES",
        title: step.title,
        narration: `${step.narration}${visNote}`,
        chips: ELEMENT_TOUR_STEPS.map((s) => s.chip),
        activeChipIdx: stepIdx % ELEMENT_TOUR_STEPS.length,
        onChipClick: (idx) => {
          if (!activeDemo) return;
          activeDemo.stepIdx = idx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 4500);
        },
        showPlayToggle: true,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "natal_transits") {
      const natalAnchors = [];
      if (natalChart?.sunSign) natalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg, sign: natalChart.sunSign.name });
      if (natalChart?.moonSign) natalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg, sign: natalChart.moonSign.name });
      if (natalChart?.risingSign) natalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg, sign: natalChart.risingSign.name });
      if (natalChart?.mcSign) natalAnchors.push({ label: "Natal MC", lonDeg: natalChart.mcSign.eclLonDeg, sign: natalChart.mcSign.name });

      const transitPoints = (currentSkyState?.planets || [])
        .filter((b) => Number.isFinite(b.eclLonDeg))
        .map((b) => ({ label: b.name, lonDeg: b.eclLonDeg, isRetrograde: Boolean(b.isRetrograde) }));

      // Of-date ecliptic -> of-date equatorial vector MUST use eqToEnuMatrix (E only, NOT E*P skyMatrix!)
      const M = currentSkyState?.eqToEnuMatrix || currentSkyState?.skyMatrix;
      const epsRad = (resolveActiveObliquityDeg() * Math.PI) / 180;
      const isLonVis = (deg) => {
        if (!M || !Number.isFinite(deg)) return true;
        const r = (deg * Math.PI) / 180;
        const ex = Math.cos(r);
        const ey = Math.sin(r) * Math.cos(epsRad);
        const ez = Math.sin(r) * Math.sin(epsRad);
        return (M[2] * ex + M[5] * ey + M[8] * ez) > 0.01;
      };

      // Prioritize above-horizon transits first so isolated tour chips always lead with live visible beams!
      const rawHits = (currentDailyBrief?.highlights || []).filter((h) => h.kind === "aspect" && Number.isFinite(h.transitLonDeg) && Number.isFinite(h.natalLonDeg));
      const aspectHits = [...rawHits].sort((a, b) => {
        const va = (isLonVis(a.transitLonDeg) ? 1 : 0) + (isLonVis(a.natalLonDeg) ? 1 : 0);
        const vb = (isLonVis(b.transitLonDeg) ? 1 : 0) + (isLonVis(b.natalLonDeg) ? 1 : 0);
        return vb - va;
      });
      const allBeams = aspectHits.map((h) => ({
        fromLonDeg: h.transitLonDeg,
        toLonDeg: h.natalLonDeg,
        aspectName: h.aspectName,
        angleDeg: h.angleDeg,
        tone: h.tone || "flow",
        label: h.headline || h.title,
      }));

      const chips = ["All Live Beams", ...aspectHits.slice(0, 3).map((h) => `${h.transitBodyName || h.transitPlanet} ${h.angleDeg}\u00b0 ${h.natalBodyName || h.natalLabel}`)];
      const clampedIdx = stepIdx % Math.max(1, chips.length);

      // In Full-Screen Guided Tour (Lesson II: 3 steps):
      //   Step 0: All birth diamonds + live planets + active beams
      //   Step 1: Isolate ONLY the #1 closest visible active transit beam + focus its transiting planet
      //   Step 2: Isolate Moon (6-24h), Jupiter & Saturn (7-30d) directly matching narration!
      let selectedBeams = clampedIdx === 0 ? allBeams : [allBeams[clampedIdx - 1]].filter(Boolean);
      let shownNatalAnchors = natalAnchors;
      let shownTransitPoints = transitPoints;

      if (isGuidedTourOpen) {
        const curLesson = activeGuidedLessons[guidedState.lessonIdx];
        const curStep = curLesson?.steps?.[guidedState.stepIdx];
        const firstBeat = curStep?.beats?.[0] || null;
        const isDeclarativeStep = Boolean(firstBeat?.sceneDirective || firstBeat?.stage || firstBeat?.realDate || firstBeat?.portal?.kind);
        if (!isDeclarativeStep && stepIdx === 0 && guidedState.lessonIdx === 0) {
          selectedBeams = allBeams;
          if (atlasStack.length > 0) {
            atlasStack = [];
            inspectedEntityIndex = null;
            engine.focus.clear();
            syncAllStackViews({ preserveReadingContext: true });
          }
        }
      }

      const spec = {
        mode: "natal_transits",
        natalAnchors: shownNatalAnchors,
        transitPoints: shownTransitPoints,
        beams: selectedBeams,
        paused: !activeDemo.tourPlaying,
      };
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      const activeHit = clampedIdx > 0 ? aspectHits[clampedIdx - 1] : null;
      const activeVisCount = activeHit
        ? (isLonVis(activeHit.transitLonDeg) ? 1 : 0) + (isLonVis(activeHit.natalLonDeg) ? 1 : 0)
        : 2;
      const narration = clampedIdx === 0
        ? `Gold diamonds pin your fixed birth degrees (${natalChart?.sunSign?.name || ""} Sun, ${natalChart?.moonSign?.name || ""} Moon, ${natalChart?.risingSign?.name || ""} Rising). Cyan markers track today\u2019s moving planets, with glowing beams wherever they reach an exact geometric angle.`
        : (activeVisCount === 0
            ? `${activeHit?.headline || "This transit"} (${activeHit?.angleDeg}\u00b0) is active along the Ecliptic right now, though both degrees currently sit below your local horizon (rim ticks mark their direction as the sky rotates).`
            : `Isolating ${activeHit?.headline || "active transit"}: today\u2019s planet connects across the Ecliptic to your fixed birth point at ${activeHit?.angleDeg}\u00b0.`);

      renderSkyDemoStage({
        kicker: "LIVE ON SKY \u00b7 BIRTH SNAPSHOT VS. TODAY",
        title: clampedIdx === 0 ? "LIVE NATAL TRANSIT WEB" : (aspectHits[clampedIdx - 1]?.headline || "ACTIVE TRANSIT").toUpperCase(),
        narration,
        chips,
        activeChipIdx: clampedIdx,
        onChipClick: (idx) => {
          if (!activeDemo) return;
          activeDemo.stepIdx = idx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 4600);
        },
        showPlayToggle: chips.length > 1,
        scrollIntoView: isInitialOpen,
      });
      return;
    }

    if (kind === "formula") {
      const steps = [
        { chip: "0. Welcome", title: "WELCOME \u00b7 BEYOND YOUR SUN SIGN" },
        { chip: "1. Planets", title: "STEP I \u00b7 THE PLANETS" },
        { chip: "2. Signs", title: "STEP II \u00b7 THE 12 SIGNS" },
        { chip: "3. Houses", title: "STEP III \u00b7 RISING SIGN & 12 HOUSES" },
        { chip: "4. Aspect", title: "STEP IV \u00b7 WHAT IS AN ASPECT?" },
        { chip: "5. Angles", title: "STEP V \u00b7 HARMONY, ACTION & BALANCE" },
      ];
      // Outside Guided Tour (inline demo strip), map legacy 4-step indices 0..3 -> 1..4
      const idx = isGuidedTourOpen ? (stepIdx % steps.length) : ((stepIdx % 4) + 1);
      const allPlanets = currentSkyState?.planets || [];
      const visByPriority = ["Jupiter", "Venus", "Mercury", "Saturn", "Mars", "Moon", "Uranus", "Neptune"]
        .map((n) => allPlanets.find((b) => b.name === n && b.visible))
        .find(Boolean);
      const visPlanet = visByPriority
        || allPlanets.find((b) => b.visible && b.name !== "Sun")
        || allPlanets.find((b) => b.visible)
        || null;
      const pName = visPlanet?.name || "Jupiter";
      const pLon = visPlanet?.eclLonDeg ?? getVisibleEclipticAnchorDeg();
      const signIdx = Math.floor(mod360(pLon) / 30) % 12;
      const signName = ZODIAC_SIGNS[signIdx]?.name || "Aries";

      let narration = "";
      let spec = null;
      if (idx === 0) {
        if (!guidedState.detailedSkyView) clearAllIsolation();
        const natalAnchors = [];
        if (natalChart?.sunSign) natalAnchors.push({ label: "Natal Sun", lonDeg: natalChart.sunSign.eclLonDeg });
        if (natalChart?.moonSign) natalAnchors.push({ label: "Natal Moon", lonDeg: natalChart.moonSign.eclLonDeg });
        if (natalChart?.risingSign) natalAnchors.push({ label: "Natal Rising", lonDeg: natalChart.risingSign.eclLonDeg });
        if (natalChart?.sunSign) setGuidedSkyTargetLons([natalChart.sunSign.eclLonDeg]);
        spec = {
          mode: "natal_transits",
          natalAnchors,
          transitPoints: [],
          beams: [],
          revealStage: 1,
          dimBackground: false,
          paused: !activeDemo.tourPlaying,
        };
        narration = "Welcome to Map of the Heavens: gold diamonds mark your frozen birth sky while cyan markers track tonight's living planets.";
      } else if (idx === 1) {
        if (visPlanet?.entityIndex != null) {
          replaceAtlasStack([visPlanet.entityIndex], visPlanet.entityIndex, { preserveReadingContext: true });
        }
        spec = {
          mode: "natal_transits",
          natalAnchors: [],
          transitPoints: [{ label: pName, lonDeg: pLon, isRetrograde: Boolean(visPlanet?.isRetrograde) }],
          beams: [],
          paused: !activeDemo.tourPlaying,
        };
        narration = `First, locate the Planet (${pName}): each planet names WHAT human drive is active, such as Mercury for thought, Venus for harmony, or Jupiter for growth.`;
      } else if (idx === 2) {
        setGuidedSkyTargetLons([signIdx * 30 + 15]);
        const focusIds = [];
        if (visPlanet?.entityIndex != null) focusIds.push(visPlanet.entityIndex);
        const hostCon = findZodiacConstellationEntity(signName);
        if (hostCon != null && !focusIds.includes(hostCon)) focusIds.push(hostCon);
        if (focusIds.length > 0) {
          replaceAtlasStack(focusIds, focusIds[0], { preserveReadingContext: true });
        }
        spec = {
          mode: "precession",
          signIndex: signIdx,
          signName,
          tropicalStartDeg: signIdx * 30,
          tropicalEndDeg: signIdx * 30 + 30,
          highlightLonDeg: pLon,
          sweepDurationSec: 2.4,
          paused: !activeDemo.tourPlaying,
        };
        narration = `Second, look at its 30\u00b0 Zodiac Sign (${signName}): the sign sets the elemental STYLE and temperament through which ${pName} expresses itself.`;
      } else if (idx === 3) {
        if (atlasStack.length > 0) {
          atlasStack = [];
          inspectedEntityIndex = null;
          engine.focus.clear();
          syncAllStackViews({ preserveReadingContext: true });
        }
        const hasBirthHouses = !birthProfile?.timeUnknown && toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg) !== null;
        let ascLon = null;
        let mcLonDeg = null;
        let ascSign = "";
        if (hasBirthHouses) {
          ascLon = natalChart.risingSign.eclLonDeg;
          mcLonDeg = toFiniteNumberOrNull(natalChart?.mcSign?.eclLonDeg);
          ascSign = natalChart.risingSign.name || signForLonDeg(ascLon)?.name || "";
        } else {
          const liveLst = toFiniteNumberOrNull(currentSkyState?.timeState?.lstDeg ?? localBaseTime?.lstDeg);
          const liveLat = toFiniteNumberOrNull(localProfile?.latDeg);
          const liveObl = resolveActiveObliquityDeg();
          const liveAngles = (liveLst !== null && liveLat !== null)
            ? astrologyApi.computeAscendantAndMc(liveLst, liveLat, liveObl)
            : null;
          ascLon = toFiniteNumberOrNull(liveAngles?.ascendantLonDeg);
          mcLonDeg = toFiniteNumberOrNull(liveAngles?.mcLonDeg);
          ascSign = ascLon !== null ? (signForLonDeg(ascLon)?.name || "") : "";
        }
        // Rotate sky so the Eastern Horizon anchor sits right on `ASC` when known!
        if (isGuidedTourOpen && ascLon !== null) {
          setGuidedSkyTargetLons([ascLon], { risingOnEast: true, immediate: true });
        }
        spec = {
          mode: "houses",
          ascLonDeg: ascLon,
          mcLonDeg,
          ascSign,
          timeUnknown: !hasBirthHouses,
          paused: !activeDemo.tourPlaying,
        };
        narration = hasBirthHouses
          ? `Third, the Eastern Horizon at birth (${ascSign} Rising) anchors the 1st House, dividing the full circle into 12 Houses representing concrete areas of life from home to vocation.`
          : `Third, because your exact birth time is not set, we anchor the 1st House to your live Eastern Horizon right now${ascSign ? ` (${ascSign} Rising)` : ""} to show how the 12 Houses divide the sky from home to vocation.`;
      } else {
        const anchorLon = getVisibleEclipticAnchorDeg();
        const lonB = mod360(anchorLon + 120);
        setGuidedSkyTargetLons([anchorLon, lonB]);
        spec = {
          mode: "aspect",
          aspectName: "Trine",
          angleDeg: 120,
          lonADeg: anchorLon,
          lonBDeg: lonB,
          labelA: pName,
          labelB: "Natal Point",
          tone: "flow",
          paused: !activeDemo.tourPlaying,
          animated: true,
        };
        narration = `Fourth, measure the geometric angle (120\u00b0 Trine, 90\u00b0 Square, or 180\u00b0 Opposition) between two points along the Ecliptic to see how those drives interact.`;
      }
      activeDemo.lastSpec = spec;
      engine.setSkyDemo?.(spec);

      renderSkyDemoStage({
        kicker: "LIVE ON SKY \u00b7 FOUR-PART READING FORMULA",
        title: steps[idx].title,
        narration,
        chips: steps.map((s) => s.chip),
        activeChipIdx: idx,
        onChipClick: (cIdx) => {
          if (!activeDemo) return;
          activeDemo.stepIdx = cIdx;
          applyCurrentDemoStep();
          if (activeDemo.tourPlaying) startDemoAutoCycle(activeDemo.intervalMs || 4800);
        },
        showPlayToggle: true,
        scrollIntoView: isInitialOpen,
      });
    }
  }

  function startDemoAutoCycle(intervalMs = 4500) {
    stopDemoTimer();
    if (!activeDemo || !activeDemo.tourPlaying) return;
    // Retrograde chips & narration are phase-locked directly to the Greater Map's 60fps `skyDemoLayer` clock
    // inside `syncLiveReadingInstruments()` — no blind interval drift!
    if (activeDemo.kind === "retrograde") return;
    activeDemo.timerId = setInterval(() => {
      if (!activeDemo || !activeDemo.tourPlaying) return;
      activeDemo.stepIdx += 1;
      applyCurrentDemoStep();
    }, intervalMs);
  }

  function pickBestVisibleElementIdx() {
    // Of-date ecliptic -> of-date equatorial vector MUST use eqToEnuMatrix (E only, NOT E*P skyMatrix!)
    const M = currentSkyState?.eqToEnuMatrix || currentSkyState?.skyMatrix;
    if (!M) return 0;
    const epsRad = (resolveActiveObliquityDeg() * Math.PI) / 180;
    let bestIdx = 0;
    let bestCount = -1;
    let bestAltSum = -999;
    for (let ei = 0; ei < ELEMENT_TOUR_STEPS.length; ei++) {
      let visCnt = 0;
      let altSum = 0;
      for (const sIdx of ELEMENT_TOUR_STEPS[ei].signIndices) {
        const r = ((sIdx * 30 + 15) * Math.PI) / 180;
        const ex = Math.cos(r);
        const ey = Math.sin(r) * Math.cos(epsRad);
        const ez = Math.sin(r) * Math.sin(epsRad);
        const z = M[2] * ex + M[5] * ey + M[8] * ez;
        if (z > 0.02) {
          visCnt++;
          altSum += z;
        }
      }
      if (visCnt > bestCount || (visCnt === bestCount && altSum > bestAltSum)) {
        bestCount = visCnt;
        bestAltSum = altSum;
        bestIdx = ei;
      }
    }
    return bestIdx;
  }

  function startSkyDemo(req = {}) {
    // Cancel any lingering auto-spin so newly selected Sun / Natal / Retrograde never fights a stale spin!
    skySpinAnim = null;
    // If leaving an active formula demo for a different demo, restore prior focus first
    if (activeDemo?.kind === "formula" && Array.isArray(activeDemo.meta?.prevAtlasStack)) {
      const prev = activeDemo.meta.prevAtlasStack;
      replaceAtlasStack(prev, prev[0] ?? null, { preserveReadingContext: true });
    }
    stopDemoTimer();
    let kind = req.kind || "aspect";
    if (kind === "retrograde") {
      soundEngine.play("retrograde");
    } else if (kind === "transit_aspect" || kind === "aspect" || kind === "aspect_tour") {
      soundEngine.play("aspectFocus", { aspectType: req.hit?.aspectName || req.aspectName || "Trine" });
    } else {
      soundEngine.play("tapSoft");
    }
    let stepIdx = 0;
    let tourPlaying = true;
    let intervalMs = 4500;
    const meta = {};

    if (kind === "lesson") {
      const id = req.lessonId;
      if (id === "four-part-formula") {
        kind = "formula";
        meta.prevAtlasStack = [...atlasStack];
        intervalMs = 4800;
      } else if (id === "retrograde-mechanics") {
        kind = "retrograde";
        meta.planetName = pickBestDemoRetrogradePlanet(req.planetName);
        intervalMs = 2250; // Synced 1:1 with 9.0s 3D beacon cycle (4 phases x 2.25s)
      } else if (id === "aspects-and-degrees") {
        kind = "aspect_tour";
        meta.anchorDeg = getVisibleEclipticAnchorDeg();
        intervalMs = 4500;
      } else if (id === "signs-vs-constellations") {
        kind = "precession";
        const anchorSign = Math.floor(getVisibleEclipticAnchorDeg() / 30) % 12;
        meta.signs = [anchorSign, (anchorSign + 1) % 12, (anchorSign + 2) % 12, (anchorSign + 3) % 12];
        intervalMs = 5000;
      } else if (id === "daily-transits") {
        kind = "natal_transits";
        intervalMs = 4600;
      } else if (id === "elements-and-modalities") {
        kind = "elements";
        stepIdx = pickBestVisibleElementIdx();
        intervalMs = 4500;
      } else {
        kind = "aspect_tour";
        meta.anchorDeg = getVisibleEclipticAnchorDeg();
      }
    } else if (kind === "aspect") {
      kind = "aspect_tour";
      meta.anchorDeg = getVisibleEclipticAnchorDeg();
      const idx = ASPECT_TOUR_STEPS.findIndex((s) => s.name.toLowerCase() === String(req.aspectName || "").toLowerCase());
      stepIdx = idx >= 0 ? idx : 0;
      intervalMs = 4500;
    } else if (kind === "transit_aspect") {
      kind = "transit_aspect";
      meta.hit = req.hit;
      tourPlaying = false;
    } else if (kind === "retrograde") {
      kind = "retrograde";
      meta.planetName = pickBestDemoRetrogradePlanet(req.planetName);
      intervalMs = 2250; // Synced 1:1 with 9.0s 3D beacon cycle (4 phases x 2.25s)
    } else if (kind === "elements") {
      kind = "elements";
      const idx = req.element
        ? ELEMENT_TOUR_STEPS.findIndex((s) => s.element.toLowerCase() === String(req.element || "").toLowerCase())
        : -1;
      stepIdx = idx >= 0 ? idx : pickBestVisibleElementIdx();
      intervalMs = 4500;
    } else if (kind === "natal_placement") {
      kind = "natal_placement";
      meta.bodyName = req.bodyName || "";
      meta.signName = req.signName || "";
      meta.targetLonDeg = toFiniteNumberOrNull(req.targetLonDeg);
      meta.signIndex = req.signIndex;
      meta.degreeInSign = req.degreeInSign;
      meta.label = req.label || "";
      meta.isRetrograde = Boolean(req.isRetrograde);
      tourPlaying = false;
    } else if (kind === "precession") {
      kind = "precession";
      const anchorSign = Number.isInteger(req.signIndex) ? req.signIndex : (Math.floor(getVisibleEclipticAnchorDeg() / 30) % 12);
      meta.signs = [anchorSign, (anchorSign + 1) % 12, (anchorSign + 2) % 12, (anchorSign + 3) % 12];
      intervalMs = 5000;
    }

    activeDemo = { kind, stepIdx, tourPlaying, intervalMs, timerId: null, meta, lastSpec: null };
    applyCurrentDemoStep({ isInitialOpen: true });
    if (tourPlaying) startDemoAutoCycle(intervalMs);

    stearnsMargins.setActiveDemoState?.({
      kind,
      planetName: meta.planetName || null,
      aspectName: req.aspectName || meta.hit?.aspectName || null,
      hit: meta.hit || null,
    });

    const demoWedges = extractActiveWedgesForBus();
    if (kind === "natal_placement") {
      const targetLon = toFiniteNumberOrNull(meta.targetLonDeg);
      const degInSign = toFiniteNumberOrNull(meta.degreeInSign);
      const isLiveTarget = Boolean(meta.isLive);
      stateBus.dispatch(ACTION_TYPES.SELECT_TARGET, {
        selectedTarget: {
          kind: isLiveTarget ? "planet" : "natal",
          id: `${isLiveTarget ? "live" : "natal"}:${meta.bodyName || meta.signName || "placement"}`,
          name: meta.bodyName || meta.label || meta.signName || (isLiveTarget ? "Live Placement" : "Natal Placement"),
          entityIndex: null,
          signName: meta.signName || null,
          degInSign,
          eclLonDeg: targetLon,
          altDeg: null,
          isRetrograde: Boolean(meta.isRetrograde),
          isAstrological: true,
        },
        activeWedges: demoWedges,
        truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
      });
    } else if (kind === "transit_aspect" && meta.hit) {
      stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_ASPECT, {
        activeAspect: {
          transitBody: meta.hit.transitBodyName || meta.hit.transitPlanet || null,
          natalBody: meta.hit.natalBodyName || meta.hit.natalLabel || null,
          aspectName: meta.hit.aspectName || null,
          exactAngleDeg: toFiniteNumberOrNull(meta.hit.angleDeg),
          orbDeg: toFiniteNumberOrNull(meta.hit.orbDeg),
          summary: meta.hit.headline || `${meta.hit.transitBodyName || ""} ${meta.hit.aspectName || ""} ${meta.hit.natalBodyName || ""}`.trim(),
        },
        activeWedges: demoWedges,
      });
    } else if (demoWedges.length > 0) {
      stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_WEDGES, { activeWedges: demoWedges });
    }
    stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_DEMO, {
      activeDemo: activeDemo ? { kind: activeDemo.kind, stepIdx: activeDemo.stepIdx, tourPlaying: activeDemo.tourPlaying, meta: activeDemo.meta } : null,
      activeWedges: demoWedges,
    });
    if (typeof syncFullScreenHud === "function") syncFullScreenHud();
  }

  btnSkyDemoPlay?.addEventListener("click", () => {
    if (!activeDemo) return;
    activeDemo.tourPlaying = !activeDemo.tourPlaying;
    syncDemoPlayBtn();
    if (activeDemo.lastSpec) {
      const nextSpec = {
        ...activeDemo.lastSpec,
        keepProgress: true,
        jumpToPhase: false,
        paused: !activeDemo.tourPlaying,
      };
      activeDemo.lastSpec = nextSpec;
      engine.setSkyDemo?.(nextSpec);
    }
    if (activeDemo.tourPlaying) {
      startDemoAutoCycle(activeDemo.intervalMs || 4500);
    } else {
      stopDemoTimer();
    }
  });
  btnSkyDemoClose?.addEventListener("click", clearSkyDemo);

  // Hydrate all Sky Veil bespoke SVG icons & wire 3-way switch
  document.querySelectorAll("[data-veil-icon]").forEach((el) => {
    const mode = el.dataset.veilIcon || "figures";
    el.innerHTML = svgSkyVeilGlyph(mode, { size: 15 });
  });

  let veilPreviewMode = null;
  let veilPreviewTimer = null;
  let veilPreviewHoverPaused = false;
  const VEIL_TAP_PREVIEW_MS = 10000;

  function endLockedVeilPreview({ playRevertCue = false } = {}) {
    if (veilPreviewTimer) {
      clearTimeout(veilPreviewTimer);
      veilPreviewTimer = null;
    }
    veilPreviewHoverPaused = false;
    const wasActive = Boolean(veilPreviewMode);
    const restoreVeil = previousVeilBeforePreview && SKY_VEIL_ORDER.includes(previousVeilBeforePreview)
      ? previousVeilBeforePreview
      : "veiled";
    veilPreviewMode = null;
    previousVeilBeforePreview = null;
    if (wasActive) {
      heavensMembershipVeils?.hideThemePreviewWhisper?.();
      setSkyVeilMode(restoreVeil, { bypassGate: true });
      if (playRevertCue) soundEngine.play("tapSoft");
    }
  }

  function startLockedVeilPreview(norm) {
    // Forgiving live preview: NEVER hijack into signup/upgrade modal after N clicks or repeat taps.
    // Users can freely preview locked sky views; unlocking only opens when they click Unlock.
    if (veilPreviewTimer) {
      clearTimeout(veilPreviewTimer);
      veilPreviewTimer = null;
    }
    if (!veilPreviewMode) {
      previousVeilBeforePreview = skyVeilMode;
    }
    veilPreviewHoverPaused = false;
    veilPreviewMode = norm;
    setSkyVeilMode(norm, { bypassGate: true });
    const label = `${UI_LEXICON.skyVeils[norm]?.label || norm} View`;
    heavensMembershipVeils?.showThemePreviewWhisper?.({
      label,
      mode: "tap",
      durationMs: VEIL_TAP_PREVIEW_MS,
      onUnlock: () => {
        endLockedVeilPreview();
        openUpgradeDrawer({ featureKey: "all_veils", label });
      },
    });
    soundEngine.play("tapSoft");
    veilPreviewTimer = setTimeout(() => {
      if (!veilPreviewHoverPaused) {
        endLockedVeilPreview({ playRevertCue: true });
      }
    }, VEIL_TAP_PREVIEW_MS);
    return true;
  }

  function setSkyVeilMode(nextMode, { bypassGate = false, immediate = false } = {}) {
    const norm = SKY_VEIL_ORDER.includes(nextMode) ? nextMode : "veiled";
    if (!bypassGate && !FREE_SKY_VEILS.has(norm) && !heavensEntitlements.hasFeature("all_veils")) {
      return startLockedVeilPreview(norm);
    }
    if (!bypassGate && FREE_SKY_VEILS.has(norm) && veilPreviewMode) {
      if (veilPreviewTimer) {
        clearTimeout(veilPreviewTimer);
        veilPreviewTimer = null;
      }
      veilPreviewMode = null;
      heavensMembershipVeils?.hideThemePreviewWhisper?.();
    }
    const changed = norm !== skyVeilMode;
    skyVeilMode = norm;
    if (!bypassGate && appView === "wheel") {
      setAppView("sky");
    }
    engine.setSkyVeilMode?.(norm, immediate ? { immediate: true } : undefined);
    skySight?.handleSkyVeilChange?.(norm);
    if (norm === "focus" && atlasStack.length === 0 && !activeDemo) {
      const visIds = (currentSkyState?.planets || [])
        .filter((p) => p?.visible && (p.name !== "Sun" || currentSkyState.showSun) && Number.isInteger(p.entityIndex))
        .map((p) => p.entityIndex);
      if (visIds.length > 0) {
        engine.focus.selectMany(visIds);
      }
    } else if (norm !== "focus" && atlasStack.length === 0 && !activeDemo && activeFilter === "none") {
      engine.focus.clear();
    }
    for (const btn of skyVeilBtns) {
      const on = btn.dataset.skyVeil === norm;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    if (skyVeilCaption) {
      skyVeilCaption.textContent = UI_LEXICON.skyVeils[norm]?.label || "Figures";
    }
    // Keep user's Birth Placements & Live Planet markers toggleable in ALL veil modes (including Stars & Planets)!
    if (showMyAspectsOnSky && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen) {
      applyAmbientPersonalAspects();
    } else if (!showMyAspectsOnSky && !activeDemo && !isGuidedTourOpen) {
      engine.clearSkyDemo?.();
    }
    if (changed) recordMobileUndoSnapshot();
    syncMyAspectsButtons();
    syncFullScreenHud();
    stateBus.dispatch(ACTION_TYPES.SET_VEIL, { veil: norm });
    return true;
  }
  for (const btn of skyVeilBtns) {
    btn.addEventListener("click", () => setSkyVeilMode(btn.dataset.skyVeil));
  }
  const initialVeilParam = (params.get("veil") || "").trim().toLowerCase();
  const initialVeilMode = SKY_VEIL_ORDER.includes(initialVeilParam) ? initialVeilParam : "veiled";
  setSkyVeilMode(initialVeilMode, { bypassGate: true, immediate: true });

  // Inline Docked Place & Finish Folio (lives calmly inside #stearns-left on desktop; always inline below poster on mobile!)
  function setPlacePopoverOpen(next) {
    if (isMobileBroadsheet()) {
      placePopoverOpen = false;
      stearnsMargins.setPlacePanelExpanded(false);
      btnTopLocation?.setAttribute("aria-expanded", "false");
      btnTopLocation?.classList.remove("is-active");
      // Strictly respect active mobile tab (never leak Location & Settings into Right Now!)
      syncMobileTabVisibility();
      return;
    }
    placePopoverOpen = Boolean(next);
    if (placeFinishPopover) placeFinishPopover.hidden = !placePopoverOpen;
    const placeDetailsEl = document.getElementById("st-place-details");
    if (placeDetailsEl && placePopoverOpen) placeDetailsEl.open = true;
    stearnsMargins.setPlacePanelExpanded(placePopoverOpen);
    btnTopLocation?.setAttribute("aria-expanded", String(placePopoverOpen));
    btnTopLocation?.classList.toggle("is-active", placePopoverOpen);
    if (placePopoverOpen) {
      if (isDrawerMode()) {
        setDrawerPane("survey");
        setMenuOpen(true);
      }
      leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }
  btnClosePlacePopover?.addEventListener("click", () => setPlacePopoverOpen(false));

  // Mobile Crown Inline Sky Search Toggle
  function setMobileSearchOpen(next) {
    if (!mobileSearchBar) return;
    const open = Boolean(next);
    mobileSearchBar.hidden = !open;
    btnMobileSearchToggle?.setAttribute("aria-expanded", String(open));
    btnMobileSearchToggle?.classList.toggle("is-active", open);
    if (open) {
      requestAnimationFrame(() => mobileSkySearchInput?.focus());
    } else if (mobileSearchResultsEl) {
      mobileSearchResultsEl.hidden = true;
    }
  }
  btnMobileSearchToggle?.addEventListener("click", () => {
    setMobileSearchOpen(mobileSearchBar?.hidden ?? true);
  });

  // Mobile Esoteric Folio Index Sheet & Sticky Quick-Jump Bar
  function openMobileIndex(next) {
    mobileIndexOpen = Boolean(next);
    if (mobileIndexSheet) mobileIndexSheet.hidden = !mobileIndexOpen;
    if (mobileIndexBackdrop) mobileIndexBackdrop.hidden = !mobileIndexOpen;
    document.body.classList.toggle("is-index-open", mobileIndexOpen);
    btnMobileIndex?.setAttribute("aria-expanded", String(mobileIndexOpen));
    btnMobileIndex?.classList.toggle("is-active", mobileIndexOpen);
  }

  function setActiveFolioJumpPill(sectionId) {
    const key = String(sectionId || "").toLowerCase();
    for (const btn of folioJumpBtns) {
      if (btn.closest("#mobile-folio-nav")) {
        const active = btn.dataset.folioJump === key;
        btn.classList.toggle("is-active", active);
        if (active) {
          btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        }
      }
    }
  }

  let spySuppressUntil = 0;

  function jumpToMobileFolio(sectionId) {
    const key = String(sectionId || "").toLowerCase();
    spySuppressUntil = performance.now() + 750;
    if (mobileIndexOpen) openMobileIndex(false);
    if (isFullScreenMode && !isDesktopChalkboardLocked()) setFullScreenMode(false);
    setActiveFolioJumpPill(key);

    let targetEl = null;
    if (key === "sky") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    } else if (key === "reading") {
      targetEl = stReadingPlateEl;
    } else if (key === "natal") {
      stearnsMargins.setNatalExpanded(true);
      targetEl = stNatalPlateEl;
    } else if (key === "transits") {
      renderOutlookAlerts();
      if (isMobileBroadsheet() && stTransitsPlateEl) {
        stTransitsPlateEl.hidden = false;
        targetEl = stTransitsPlateEl;
      } else {
        setMode("outlook", { openZoom: true });
        return;
      }
    } else if (key === "guide" || key === "primer") {
      stearnsMargins.setPrimerExpanded(true);
      targetEl = stPrimerPlateEl;
    } else if (key === "field" || key === "inset") {
      stearnsMargins.setInsetExpanded(true);
      targetEl = stMiniInsetPlateEl;
    } else if (key === "key") {
      targetEl = stKeyPlateEl;
    } else if (key === "place" || key === "location") {
      if (placeFinishPopover) placeFinishPopover.hidden = false;
      targetEl = placeFinishPopover;
    }

    if (targetEl) {
      requestAnimationFrame(() => {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        targetEl.classList.add("is-focused");
        setTimeout(() => targetEl.classList.remove("is-focused"), 900);
      });
    }
  }

  for (const tBtn of mobileTabBtns) {
    tBtn.addEventListener("click", () => setMobileActiveTab(tBtn.dataset.mobileTab || "now"));
  }

  // Timeline-owned span selector (`6h` · `24h` · `7d` · `30d`) — works in BOTH Tonight & Birth Sky!
  function syncTimelineSpanButtons() {
    for (const sBtn of timelineSpanBtns) {
      const on = sBtn.dataset.timelineSpan === timelineSpan;
      sBtn.classList.toggle("is-active", on);
      sBtn.setAttribute("aria-pressed", String(on));
    }
  }

  function setTimelineSpan(nextSpan, { bypassGate = false } = {}) {
    const valid = ["6h", "24h", "7d", "30d"].includes(nextSpan) ? nextSpan : "24h";
    if (!bypassGate && !FREE_TIMELINE_SPANS.has(valid) && !requirePaidFeature("full_time_travel")) {
      return false;
    }
    const prevMulti = isMultiDayMode();
    const prevOffset = renderedOffset;
    timelineSpan = valid;
    if (valid === "7d") outlookRangeId = "weekly";
    else if (valid === "30d") outlookRangeId = "monthly";
    else if (valid === "24h") outlookRangeId = "daily";
    syncTimelineSpanButtons();
    for (const b of rangeBtns) b.classList.toggle("is-active", b.dataset.range === outlookRangeId);

    const nextMulti = isMultiDayMode();
    if (nextMulti) {
      const maxDays = valid === "30d" ? 30 : 7;
      if (prevMulti) {
        targetOffset = Math.max(0, Math.min(maxDays, prevOffset));
      } else {
        targetOffset = 0;
      }
      lastMultiDayOffset = targetOffset;
    } else if (valid === "6h") {
      if (activeMode === "birth") {
        targetOffset = prevMulti ? 0 : Math.max(0, Math.min(360, prevOffset));
      } else {
        local6hAnchorMin = prevMulti
          ? Math.max(0, Math.min(1439, lastLocalMinuteOfDay))
          : Math.max(0, Math.min(1439, prevOffset));
        targetOffset = 0;
      }
    } else {
      // 24h
      if (activeMode === "birth") {
        targetOffset = prevMulti ? 0 : Math.max(0, Math.min(1440, prevOffset));
      } else if (prevMulti) {
        targetOffset = lastLocalMinuteOfDay;
      } else if (local6hAnchorMin != null) {
        targetOffset = (local6hAnchorMin + prevOffset) % 1440;
        local6hAnchorMin = null;
      } else {
        targetOffset = Math.max(0, Math.min(1440, prevOffset));
      }
    }

    let latestAlerts = lastOutlookAlerts || [];
    if (nextMulti) {
      latestAlerts = renderOutlookAlerts() || [];
      if (document.body.classList.contains("has-stearns-margins")) {
        stearnsMargins.setTransitsExpanded(true);
      }
    } else if (document.body.classList.contains("has-stearns-margins")) {
      stearnsMargins.setTransitsExpanded(false);
    }
    stearnsMargins?.setTimelineSpan?.(valid, latestAlerts);
    if (nextMulti && stearnsMargins?.hasActiveReadingContext?.()) {
      stearnsMargins.clearFocusedReading?.();
    }
    if (activeMode !== "birth") {
      const mappedHorizon = valid === "7d" ? "7d" : (valid === "30d" ? "30d" : (valid === "6h" ? "now" : "24h"));
      if (stearnsMargins?.getReadingHorizon?.() !== mappedHorizon) {
        stearnsMargins.setReadingHorizon?.(mappedHorizon, { silent: true });
      }
      if (activeFsPanel === "reading" && fsFloatingTitleEl) {
        const rMode = stearnsMargins?.getReadingMode?.() || "personal";
        fsFloatingTitleEl.textContent = rMode === "global"
          ? (valid === "7d" ? "7-DAY SKY WEATHER" : (valid === "30d" ? "30-DAY SKY WEATHER" : (valid === "6h" ? "SKY WEATHER \u00b7 6H" : "SKY WEATHER")))
          : (valid === "7d" ? "7-DAY OUTLOOK" : (valid === "30d" ? "30-DAY OUTLOOK" : (valid === "6h" ? "6-HOUR READING" : "DAILY READING")));
      }
    }
    syncMobileTabVisibility();
    syncScrubberBounds();
    applySkyAtContinuousOffset(targetOffset, false, true);
    return true;
  }

  for (const sBtn of timelineSpanBtns) {
    sBtn.addEventListener("click", () => setTimelineSpan(sBtn.dataset.timelineSpan));
  }
  syncTimelineSpanButtons();
  btnMobileIndexClose?.addEventListener("click", () => openMobileIndex(false));
  mobileIndexBackdrop?.addEventListener("click", () => openMobileIndex(false));
  for (const btn of folioJumpBtns) {
    btn.addEventListener("click", () => jumpToMobileFolio(btn.dataset.folioJump));
  }
  btnIndexSearch?.addEventListener("click", () => {
    openMobileIndex(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setMobileSearchOpen(true);
  });
  btnMobileStickyIndex?.addEventListener("click", () => openMobileIndex(!mobileIndexOpen));
  btnIndexFilterAll?.addEventListener("click", () => {
    clearAllIsolation();
    openMobileIndex(false);
  });
  btnIndexFilterPlanets?.addEventListener("click", () => {
    selectPlanetsOnly();
    openMobileIndex(false);
  });
  btnIndexFilterRx?.addEventListener("click", () => {
    selectRetrogradeOnly();
    openMobileIndex(false);
  });
  btnIndexFilterNatal?.addEventListener("click", () => {
    selectTodaysNatal();
    openMobileIndex(false);
  });

  // Mobile sections now switch cleanly in place via 3-tab nested navigation (no scroll-spy needed).

  // Wire Inline Margin Expand / Birth Inscription Toggles
  const toggleInsetInline = () => stearnsMargins.setInsetExpanded(!stearnsMargins.isInsetExpanded());
  stInsetHead?.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    toggleInsetInline();
  });
  stInsetHead?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleInsetInline(); }
  });
  stInsetCanvasTrigger?.addEventListener("click", toggleInsetInline);
  stInsetCanvasTrigger?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleInsetInline(); }
  });
  btnToggleInsetExpand?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleInsetInline();
  });

  stMiniNatalStamp?.addEventListener("click", () => {
    if (requiresBirthAccountGate({ intent: "edit_birth" })) {
      heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
      return;
    }
    if (!isBenchmarkMode && onboardingController?.openBirthSetup) {
      if (isMobileViewport() && activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
      onboardingController.openBirthSetup({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
      return;
    }
    stearnsMargins.setBirthEditorOpen(!stearnsMargins.isBirthEditorOpen());
  });
  document.getElementById("btn-fs-edit-birth")?.addEventListener("click", () => {
    soundEngine.play("tapSoft");
    if (requiresBirthAccountGate({ intent: "edit_birth" })) {
      heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
      return;
    }
    if (onboardingController?.openBirthSetup) {
      onboardingController.openBirthSetup({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
    }
  });
  document.getElementById("btn-fs-save-birth")?.addEventListener("click", () => {
    promptSignInToSaveGuestBirth();
  });
  document.getElementById("btn-ribbon-save-birth")?.addEventListener("click", () => {
    promptSignInToSaveGuestBirth();
  });
  btnCloseBirthEditor?.addEventListener("click", () => {
    stearnsMargins.setBirthEditorOpen(false);
  });
  let inlineEraseArmed = false;
  const btnInlineEraseBirth = document.getElementById("btn-inline-erase-birth");
  btnInlineEraseBirth?.addEventListener("click", () => {
    if (!inlineEraseArmed) {
      inlineEraseArmed = true;
      btnInlineEraseBirth.textContent = "Tap Again to Confirm Erase";
      setTimeout(() => {
        if (inlineEraseArmed) {
          inlineEraseArmed = false;
          btnInlineEraseBirth.textContent = "Erase On-Device Birth Data";
        }
      }, 6000);
      return;
    }
    inlineEraseArmed = false;
    btnInlineEraseBirth.textContent = "Erase On-Device Birth Data";
    hasUnsavedGuestBirth = false;
    clearPendingGuestBirthProfile();
    clearLocalBirthProfile();
    stearnsMargins.setBirthEditorOpen(false);
    applyBirthProfileUpdate(
      {
        ...DEFAULT_BIRTH_PROFILE,
        firstName: "",
        ianaTz: DEFAULT_BIRTH_PROFILE.ianaTz || "America/Los_Angeles",
        isSample: true,
        timeUnknown: false,
      },
      { isSample: true, persistLocal: false, skipServerSync: true }
    );
  });
  btnToggleNatalExpand?.addEventListener("click", () => {
    stearnsMargins.setNatalExpanded(!stearnsMargins.isNatalExpanded());
  });

  btnRibbonEdit?.addEventListener("click", () => {
    if (requiresBirthAccountGate({ intent: "edit_birth" })) {
      heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
      return;
    }
    if (!isBenchmarkMode && onboardingController?.openBirthSetup) {
      if (isMobileViewport() && activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
      onboardingController.openBirthSetup({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
      return;
    }
    if (isDrawerMode()) {
      setDrawerPane("natal");
      setMenuOpen(true);
    }
    stearnsMargins.setBirthEditorOpen(true);
    if (isMobileBroadsheet()) {
      setMobileActiveTab("chart");
      requestAnimationFrame(() => {
        stNatalPlateEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  });

  const togglePlacePopover = () => {
    if (isMobileBroadsheet()) {
      setMobileActiveTab("chart");
      const placeDetailsEl = document.getElementById("st-place-details");
      if (placeDetailsEl) placeDetailsEl.open = true;
      if (placeFinishPopover) {
        placeFinishPopover.hidden = false;
        requestAnimationFrame(() => {
          placeFinishPopover.scrollIntoView({ behavior: "smooth", block: "nearest" });
          setTimeout(() => skyLocationInput?.focus({ preventScroll: true }), 260);
        });
      }
      return;
    }
    setPlacePopoverOpen(!placePopoverOpen);
  };
  btnTopLocation?.addEventListener("click", togglePlacePopover);
  btnOpenLocationZoom?.addEventListener("click", togglePlacePopover);
  btnDrawerLocation?.addEventListener("click", togglePlacePopover);
  btnMobileLocation?.addEventListener("click", () => {
    if (isMobileBroadsheet()) {
      setMobileActiveTab("chart");
      const placeDetailsEl = document.getElementById("st-place-details");
      if (placeDetailsEl) placeDetailsEl.open = true;
      requestAnimationFrame(() => {
        placeFinishPopover?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      return;
    }
    togglePlacePopover();
  });
  btnDrawerOutlook?.addEventListener("click", () => {
    setMode("outlook", { openZoom: true });
  });

  btnCloseInlineTransits?.addEventListener("click", () => {
    stearnsMargins.setTransitsExpanded(false);
  });

  // Standalone Printable Poster (`Print Plate` Clean Studio for Physical Print & Shirt Ordering)
  const printStudioOverlay = document.getElementById("print-studio-overlay");
  const btnPrintStudioExit = document.getElementById("btn-print-studio-exit");
  const btnPrintTogglePlanets = document.getElementById("btn-print-toggle-planets");
  const btnPrintToggleNatal = document.getElementById("btn-print-toggle-natal");
  const btnPrintWhiteLabel = document.getElementById("btn-print-whitelabel");
  const printWhiteLabelBar = document.getElementById("print-whitelabel-bar");
  const printWlClientInput = document.getElementById("print-wl-client");
  const printWlStudioInput = document.getElementById("print-wl-studio");
  const printPresetBtns = Array.from(document.querySelectorAll("[data-print-preset]"));
  const printVeilBtns = Array.from(document.querySelectorAll("[data-print-veil]"));

  function syncPrintStudioUi() {
    if (btnPrintTogglePlanets) {
      btnPrintTogglePlanets.classList.toggle("is-active", printStudioState.showPlanets);
      btnPrintTogglePlanets.setAttribute("aria-pressed", String(printStudioState.showPlanets));
      btnPrintTogglePlanets.textContent = printStudioState.showPlanets ? "Planets: On" : "Planets: Off";
    }
    if (btnPrintToggleNatal) {
      const labelBase = activeMode === "birth" ? "Natal Text" : "Ephemeris";
      btnPrintToggleNatal.classList.toggle("is-active", printStudioState.showNatal);
      btnPrintToggleNatal.setAttribute("aria-pressed", String(printStudioState.showNatal));
      btnPrintToggleNatal.textContent = printStudioState.showNatal ? `${labelBase}: On` : `${labelBase}: Off`;
    }
    if (btnPrintWhiteLabel) {
      const wl = Boolean(printStudioState.whiteLabel);
      btnPrintWhiteLabel.classList.toggle("is-active", wl);
      btnPrintWhiteLabel.setAttribute("aria-pressed", String(wl));
      btnPrintWhiteLabel.textContent = wl ? "White-Label: On" : "White-Label: Off";
    }
    if (printWhiteLabelBar) {
      printWhiteLabelBar.hidden = !printStudioState.whiteLabel;
    }
    for (const btn of printPresetBtns) {
      const on = btn.dataset.printPreset === activePresetId;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    for (const btn of printVeilBtns) {
      const on = btn.dataset.printVeil === skyVeilMode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
  }

  function applyPrintStudioToEngine() {
    engine.setCleanPrintMode?.({
      active: isPrintStudioOpen,
      showPlanets: printStudioState.showPlanets,
      showNatal: printStudioState.showNatal,
    });
    engine.renderOnce(0);
    syncPrintStudioUi();
  }

  function getFocusedIauCodes() {
    const focusedCodes = [];
    if (engine?.focus?.selected?.size > 0 && Array.isArray(catalogs?.meta?.constellations)) {
      for (const idx of engine.focus.selected) {
        const con = catalogs.constellationByEntity?.get?.(idx)
          || catalogs.meta.constellations.find((c) => c.entityIndex === idx);
        if (con?.iauCode) focusedCodes.push(con.iauCode);
      }
    }
    return focusedCodes;
  }

  function resolveCurrentStorePrintTier() {
    if (compassState?.active) return "work";
    if (skyVeilMode === "stars") return "clean";
    if (skyVeilMode === "focus") return "spotlight";
    return "saved";
  }

  function buildCelestialStorefrontUrl({ product = null } = {}) {
    const isBirth = activeMode === "birth";
    const prof = isBirth ? birthProfile : localProfile;
    const baseOrigin = (typeof window !== "undefined" && window.location?.origin && /^https?:/i.test(window.location.origin))
      ? window.location.origin
      : "https://www.pathfindr.world";
    const out = new URL("/prints/", baseOrigin);
    out.searchParams.set("mode", isBirth ? "birth" : "tonight");
    const dateStr = isBirth
      ? (birthProfile?.dateStr || "")
      : (currentSkyState?.dateStr || localProfile?.dateStr || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      out.searchParams.set("date", dateStr);
    }
    const timeRaw = isBirth
      ? String(birthProfile?.timeStr || "").slice(0, 5)
      : String(currentSkyState?.timeStr || localProfile?.timeStr || "").slice(0, 5);
    const timeKnown = isBirth ? !Boolean(birthProfile?.timeUnknown) : Boolean(timeRaw);
    if (timeKnown && /^\d{2}:\d{2}/.test(timeRaw)) {
      out.searchParams.set("time", timeRaw);
      out.searchParams.set("exact", "1");
    } else {
      out.searchParams.set("exact", "0");
    }
    const latNum = toFiniteNumberOrNull(prof?.latDeg);
    const lonNum = toFiniteNumberOrNull(prof?.lonDeg);
    if (latNum !== null && lonNum !== null) {
      out.searchParams.set("lat", latNum.toFixed(4));
      out.searchParams.set("lon", lonNum.toFixed(4));
    }
    const label = prof?.label || currentSkyState?.locationName || "";
    if (label) out.searchParams.set("label", label);
    if (prof?.ianaTz) out.searchParams.set("ianaTz", prof.ianaTz);
    const tzOffset = prof?.tzOffsetStr || currentSkyState?.tzOffsetStr || "";
    if (tzOffset) out.searchParams.set("tzOffset", tzOffset);
    if (activePresetId) out.searchParams.set("preset", activePresetId);
    if (skyVeilMode) out.searchParams.set("veil", skyVeilMode);
    out.searchParams.set("tier", resolveCurrentStorePrintTier());
    out.searchParams.set("gold", showGoldMarkers && showMyAspectsOnSky ? "1" : "0");
    out.searchParams.set("cyan", isLivePlanetsLayerOn() ? "1" : "0");
    out.searchParams.set("beams", showAspectBeams && showMyAspectsOnSky ? "1" : "0");
    if (activeDuneShowing && typeof activeDuneShowing === "object") {
      if (activeDuneShowing.theaterName) out.searchParams.set("duneTheater", String(activeDuneShowing.theaterName).slice(0, 64));
      if (activeDuneShowing.dateStr) out.searchParams.set("duneDate", activeDuneShowing.dateStr);
      if (activeDuneShowing.timeStr) out.searchParams.set("duneTime", String(activeDuneShowing.timeStr).slice(0, 5));
    }
    if (isBirth && birthProfile?.firstName) {
      out.searchParams.set("name", String(birthProfile.firstName).trim().slice(0, 28));
    }
    const focusedCodes = getFocusedIauCodes();
    if (focusedCodes.length > 0) {
      out.searchParams.set("focus", focusedCodes.join(","));
    }
    if (product && ["tarot", "tee", "poster"].includes(String(product).toLowerCase())) {
      out.searchParams.set("product", String(product).toLowerCase());
    }
    const attr = typeof window !== "undefined" ? (window.PathfindrTelemetry?.getAttribution?.() || {}) : {};
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
      const v = attr[k] || params.get(k);
      if (v && !out.searchParams.has(k)) out.searchParams.set(k, String(v).slice(0, 128));
    }
    if (isNativeCapacitor()) {
      if (isNativeIOS()) {
        out.searchParams.set("platform", "ios");
      }
      return `https://www.pathfindr.world${out.pathname}${out.search}`;
    }
    return /^https?:/i.test(window.location?.origin || "")
      ? `${out.pathname}${out.search}`
      : `https://www.pathfindr.world${out.pathname}${out.search}`;
  }

  function openCelestialStorefront({ product = null } = {}) {
    if (typeof window === "undefined") return;
    calendarJournalController?.closeDesktop?.({ silent: true });
    trackHeavensEvent("heavens_shop_clicked", {
      product: product || "all",
      sky_mode: activeMode,
      preset: activePresetId,
      surface: isTarotIntro ? "tarot_intro" : "atlas",
    }, { funnelStep: "heavens_shop_clicked", urgent: true, beacon: true });
    const url = buildCelestialStorefrontUrl({ product });
    if (isNativeCapacitor()) {
      if (window.Capacitor?.Plugins?.Browser?.open) {
        window.Capacitor.Plugins.Browser.open({ url, presentationStyle: "popover" }).catch(() => {
          window.open(url, "_blank", "noopener,noreferrer");
        });
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
      return;
    }
    window.location.assign(url);
  }

  function openPrintStudio() {
    if (!printStudioOverlay) return;
    if (isGuidedTourOpen) closeGuidedTour();
    exitSkySightIfActive({ restore: false });
    if (mobileIndexOpen) openMobileIndex(false);
    setPlacePopoverOpen(false);
    closeMobileSheet({ silent: true });
    calendarJournalController?.closeDesktop?.({ silent: true });
    closeZoomPlate();
    if (menuOpen) setMenuOpen(false);

    printStudioState.prevFullScreen = isFullScreenMode;
    printStudioState.prevLayoutMode = engine.getLayoutMode?.() || "plate";
    printStudioState.prevMobileBroadsheet = isMobileBroadsheet();
    printStudioState.wasPlaying = isPlaying;

    // Pause sky motion cleanly while composing a print plate
    if (isPlaying) setPlaying(false);

    isPrintStudioOpen = true;
    document.body.classList.add("is-print-studio");
    printStudioOverlay.hidden = false;

    engine.setLayoutMode("plate");
    engine.setFullScreenFraming(true);
    engine.setMobileBroadsheet?.(false);
    engine.setStageShiftY(0, { immediate: true });
    applyPrintStudioToEngine();
    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
  }

  function closePrintStudio() {
    if (!isPrintStudioOpen) return;
    isPrintStudioOpen = false;
    document.body.classList.remove("is-print-studio");
    if (printStudioOverlay) printStudioOverlay.hidden = true;

    const restoreFs = isDesktopChalkboardLocked() ? true : printStudioState.prevFullScreen;
    isFullScreenMode = restoreFs;
    document.documentElement.classList.toggle("is-fullscreen", isFullScreenMode);
    document.body.classList.toggle("is-fullscreen", isFullScreenMode);
    engine.setCleanPrintMode?.({ active: false });
    engine.setLayoutMode(printStudioState.prevLayoutMode || "plate");
    engine.setFullScreenFraming(restoreFs);
    syncFullScreenButtons(isFullScreenMode);
    engine.setMobileBroadsheet?.(isMobileBroadsheet());
    engine.setStageShiftY(activeMode === "birth" && !isMobileViewport() ? 0.012 : 0, { immediate: true });
    if (showMyAspectsOnSky && activeMode !== "birth" && !activeDemo) {
      applyAmbientPersonalAspects();
    }
    if (printStudioState.wasPlaying) setPlaying(true);
    if (!isMobileViewport()) syncMarginBounds();
    requestAnimationFrame(() => {
      engine.resize();
      syncGuidedOrreryBounds();
      syncNatalWheel?.({ force: true });
      engine.renderOnce(0);
    });
  }

  function cleanupPrintSnapshot() {
    document.body.classList.remove("is-printing", "has-print-snapshot");
    posterPrintImage?.removeAttribute("src");
  }

  btnPrintStudioExit?.addEventListener("click", closePrintStudio);
  btnPrintTogglePlanets?.addEventListener("click", () => {
    printStudioState.showPlanets = !printStudioState.showPlanets;
    applyPrintStudioToEngine();
  });
  btnPrintToggleNatal?.addEventListener("click", () => {
    printStudioState.showNatal = !printStudioState.showNatal;
    applyPrintStudioToEngine();
  });
  btnPrintWhiteLabel?.addEventListener("click", () => {
    printStudioState.whiteLabel = !printStudioState.whiteLabel;
    syncPrintStudioUi();
    soundEngine.play("tapSoft");
  });
  for (const btn of printPresetBtns) {
    btn.addEventListener("click", () => {
      if (btn.dataset.printPreset && selectPreset(btn.dataset.printPreset)) {
        applyPrintStudioToEngine();
      }
    });
  }
  for (const btn of printVeilBtns) {
    btn.addEventListener("click", () => {
      if (btn.dataset.printVeil && setSkyVeilMode(btn.dataset.printVeil)) {
        applyPrintStudioToEngine();
      }
    });
  }

  // PWA Install / Native Coming Soon Drawer, & Seamless Print / Heavyweight Tee Checkout
  heavensCommerceStudio = createHeavensCommerceStudio({
    drawerEl: document.getElementById("heavens-order-drawer"),
    backdropEl: document.getElementById("heavens-order-backdrop"),
    closeBtn: document.getElementById("btn-order-drawer-close"),
    entitlements: heavensEntitlements,
    stateBus,
    capturePlate: () => {
      if (typeof engine.capturePosterDataUrl === "function") {
        return engine.capturePosterDataUrl({
          width: 2000,
          height: 2500,
          showPlanets: printStudioState.showPlanets,
          showNatal: printStudioState.showNatal,
        });
      }
      engine.renderOnce(0);
      return canvas.toDataURL("image/png");
    },
    getContext: () => {
      const isBirth = activeMode === "birth";
      const activeProf = isBirth ? birthProfile : localProfile;
      const loc = activeProf?.label || birthProfile.label || localProfile.label;
      const activeDate = isBirth
        ? birthProfile.dateStr
        : (currentSkyState?.dateStr || localProfile.dateStr);
      const activeTime = isBirth
        ? String(birthProfile.timeStr || "").slice(0, 5)
        : String(currentSkyState?.timeStr || localProfile.timeStr || "").slice(0, 5);
      const activeTz = isBirth
        ? (birthProfile.tzLabel || "")
        : (currentSkyState?.tzLabel || localProfile.tzLabel || "");
      const activeTimeUnknown = isBirth ? Boolean(birthProfile?.timeUnknown) : false;
      const focusedCodes = [];
      if (engine?.focus?.selected?.size > 0 && Array.isArray(catalogs?.meta?.constellations)) {
        for (const idx of engine.focus.selected) {
          const con = catalogs.constellationByEntity?.get?.(idx)
            || catalogs.meta.constellations.find((c) => c.entityIndex === idx);
          if (con?.iauCode) focusedCodes.push(con.iauCode);
        }
      }
      let activeChart = isBirth ? (natalChart || null) : null;
      if (!isBirth && currentSkyState) {
        try {
          const ts = currentSkyState.timeState || null;
          const tzOff = activeProf?.tzOffsetStr || currentSkyState?.tzOffsetStr || "+00:00";
          const derivedTimeStr = (() => {
            if (activeTime && /^\d{2}:\d{2}/.test(activeTime)) {
              return activeTime.length === 5 ? `${activeTime}:00` : activeTime;
            }
            if (ts && toFiniteNumberOrNull(ts.jdUtc) !== null) {
              const tzMin = toFiniteNumberOrNull(ts.tzOffsetMin) ?? 0;
              const localMs = (ts.jdUtc - 2440587.5) * 86400000.0 + tzMin * 60000.0;
              const d = new Date(localMs);
              if (Number.isFinite(d.getTime())) {
                return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:${String(d.getUTCSeconds()).padStart(2, "0")}`;
              }
            }
            return "12:00:00";
          })();
          activeChart = computeBirthChart({
            dateStr: activeDate,
            timeStr: derivedTimeStr,
            latDeg: toFiniteNumberOrNull(activeProf?.latDeg) ?? MAUI_BENCHMARK.latDeg,
            lonDeg: toFiniteNumberOrNull(activeProf?.lonDeg) ?? MAUI_BENCHMARK.lonDeg,
            tzOffsetStr: tzOff,
            ianaTz: activeProf?.ianaTz || null,
            timeUnknown: false,
          }, catalogs);
        } catch {
          // Never silently substitute the user's natal birth chart for Tonight's sky!
          activeChart = null;
        }
      }
      return {
        preset: activePresetId,
        skyVeil: skyVeilMode,
        skyMode: isBirth ? "birth" : "tonight",
        skyState: currentSkyState || null,
        focusedConstellations: focusedCodes,
        latDeg: toFiniteNumberOrNull(activeProf?.latDeg),
        lonDeg: toFiniteNumberOrNull(activeProf?.lonDeg),
        tzLabel: activeTz,
        title: isBirth
          ? `Birth Sky \u00b7 ${birthProfile.titleLocation || loc}`
          : `Map of the Heavens \u00b7 ${localProfile.titleLocation || loc}`,
        subtitle: isBirth
          ? `${activeDate}${activeTime && !activeTimeUnknown ? ` ${activeTime} ${activeTz}` : ""} \u00b7 ${loc}`
          : `${activeDate}${activeTime ? ` ${activeTime} ${activeTz}` : ""} \u00b7 ${loc}`,
        birthDate: activeDate,
        birthTime: activeTimeUnknown ? "" : activeTime,
        timeUnknown: Boolean(activeTimeUnknown),
        ianaTz: activeProf?.ianaTz || "",
        tzOffset: activeProf?.tzOffsetStr || currentSkyState?.tzOffsetStr || "",
        birthLocation: loc,
        titleLocation: activeProf?.titleLocation || loc,
        sunSign: activeChart?.sunSign?.name || "",
        moonSign: activeChart?.moonSign?.name || "",
        risingSign: activeTimeUnknown ? "" : (activeChart?.risingSign?.name || ""),
        natalChart: activeChart || null,
        showGoldMarkers: Boolean(showGoldMarkers && showMyAspectsOnSky),
        showCyanMarkers: Boolean(isLivePlanetsLayerOn()),
        showAspectBeams: Boolean(showAspectBeams && showMyAspectsOnSky),
        duneShowing: activeDuneShowing && typeof activeDuneShowing === "object"
          ? {
              theaterName: activeDuneShowing.theaterName || "",
              dateStr: activeDuneShowing.dateStr || "",
              timeStr: activeDuneShowing.timeStr || "",
            }
          : null,
        buildStorefrontUrl: (product) => buildCelestialStorefrontUrl({ product }),
      };
    },
  });

  function syncEntitlementLockBadges() {
    const canAllFinishes = heavensEntitlements.hasFeature("all_finishes");
    const canAllVeils = heavensEntitlements.hasFeature("all_veils");
    const canFullTime = heavensEntitlements.hasFeature("full_time_travel");
    const syncBtnLock = (el, locked, featureKey) => {
      if (!el) return;
      el.classList.toggle("is-feature-locked", locked);
      if (locked) el.dataset.lockedFeature = featureKey;
      else delete el.dataset.lockedFeature;
    };
    const namedPresetBtns = [
      [btnArchival, "ASA_SMITH_1850"],
      [btnGilded, "GILDED_OBSIDIAN"],
      [btnAhsoka, "AHSOKA_HOLO"],
      [btnRose, "ROSE_AMETHYST"],
      [btnDune, "DUNE_TAROT"],
      [btnEmerald, "CELESTIAL_EMERALD"],
      [btnSky, "CELESTIAL_SKY"],
      [btnSun, "ARCHIVAL_SUN"],
      [document.getElementById("btn-cosmic-rose"), "COSMIC_ROSE"],
      [document.getElementById("btn-cosmic-emerald"), "COSMIC_EMERALD"],
    ];
    for (const [el, pid] of namedPresetBtns) {
      syncBtnLock(el, !FREE_PLATE_PRESETS.has(pid) && !canAllFinishes, "all_finishes");
    }
    for (const btn of [...quickPresetBtns, ...fsPresetBtns, ...printPresetBtns]) {
      const pid = btn.dataset.quickPreset || btn.dataset.fsPreset || btn.dataset.printPreset;
      syncBtnLock(btn, Boolean(pid && !FREE_PLATE_PRESETS.has(pid) && !canAllFinishes), "all_finishes");
    }
    for (const btn of [...skyVeilBtns, ...fsVeilBtns, ...printVeilBtns]) {
      const v = btn.dataset.skyVeil || btn.dataset.fsVeil || btn.dataset.printVeil;
      syncBtnLock(btn, Boolean(v && !FREE_SKY_VEILS.has(v) && !canAllVeils), "all_veils");
    }
    for (const btn of timelineSpanBtns) {
      const s = btn.dataset.timelineSpan;
      syncBtnLock(btn, Boolean(s && !FREE_TIMELINE_SPANS.has(s) && !canFullTime), "full_time_travel");
    }
    for (const btn of rangeBtns) {
      const r = btn.dataset.range;
      syncBtnLock(btn, Boolean(r && r !== "daily" && !canFullTime), "full_time_travel");
    }
    if (guidedTourLessonsEl && isGuidedTourOpen) {
      const canAllLessons = heavensEntitlements.hasFeature("all_guide_lessons");
      guidedTourLessonsEl.querySelectorAll(".guided-lesson-tab").forEach((tab, idx) => {
        syncBtnLock(tab, idx > 0 && !canAllLessons, "all_guide_lessons");
      });
    }
    const themesLocked = !canAllFinishes;
    document.querySelectorAll("[data-theme-lock-note]").forEach((el) => {
      el.hidden = !themesLocked;
    });
    desktopInstruments?.syncViewState?.({ themesLocked });
    mobileInstruments?.syncViewState?.({ themesLocked });
    syncShowcaseAndClientPills(isSampleBirthProfile ? resolveActivePersonaId(birthProfile) : "");
    onboardingController?.syncSavedCharts?.();
    heavensAccountRef?.sync?.();
  }
  document.querySelectorAll("[data-theme-lock-cta]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      setTopThemeMenuOpen(false);
      setMobileThemeMenuOpen(false);
      openUpgradeDrawer({ featureKey: "all_finishes" });
    });
  });
  syncEntitlementLockBadges();
  heavensEntitlements.onChange(syncEntitlementLockBadges);

  const heavensPwa = createPwaController({
    drawerEl: document.getElementById("heavens-pwa-drawer"),
    backdropEl: document.getElementById("heavens-pwa-backdrop"),
    openBtns: [
      document.getElementById("btn-top-install-app"),
      document.getElementById("btn-mobile-crown-app"),
      document.getElementById("btn-mobile-index-app"),
      document.getElementById("btn-msheet-app"),
    ],
    closeBtn: document.getElementById("btn-pwa-drawer-close"),
    installBtn: document.getElementById("btn-pwa-install-now"),
    statusEl: document.getElementById("pwa-install-status"),
    iosStepsEl: document.getElementById("pwa-ios-steps"),
    waitlistForm: document.getElementById("pwa-waitlist-form"),
    waitlistEmailInput: document.getElementById("pwa-waitlist-email"),
    waitlistStatusEl: document.getElementById("pwa-waitlist-status"),
    onOpen: () => {
      if (mobileIndexOpen) openMobileIndex(false);
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
  });

  const heavensAccount = createHeavensAccountDrawer({
    drawerEl: document.getElementById("heavens-account-drawer"),
    backdropEl: document.getElementById("heavens-account-backdrop"),
    openBtns: [
      document.getElementById("btn-top-account"),
      document.getElementById("btn-mobile-account"),
      document.getElementById("btn-mobile-crown-account"),
      document.getElementById("btn-mobile-index-account"),
      document.getElementById("btn-msheet-account"),
      document.getElementById("btn-intro-account"),
      document.getElementById("btn-tarot-signin-cta"),
      document.getElementById("btn-fs-account"),
    ],
    closeBtn: document.getElementById("btn-account-drawer-close"),
    entitlements: heavensEntitlements,
    onOpen: () => {
      if (mobileIndexOpen) openMobileIndex(false);
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
    onOpenTiers: () => {
      openUpgradeDrawer();
    },
    onOpenStorefront: () => {
      openCelestialStorefront();
    },
    onEraseLocalData: () => {
      hasUnsavedGuestBirth = false;
      clearPendingGuestBirthProfile();
      calendarJournalController?.reloadFromStorage?.();
      if (guidedPersonalizeNameEl) guidedPersonalizeNameEl.value = "";
      if (birthFirstNameInput) birthFirstNameInput.value = "";
      applyBirthProfileUpdate(
        {
          ...DEFAULT_BIRTH_PROFILE,
          firstName: "",
          ianaTz: DEFAULT_BIRTH_PROFILE.ianaTz || "America/Los_Angeles",
          isSample: true,
          timeUnknown: false,
        },
        { isSample: true, persistLocal: false, skipServerSync: true }
      );
      syncShowcaseAndClientPills("");
    },
    getSavedChartsCount: () => loadSavedBirthCharts().length,
    getSavedCharts: () => loadSavedBirthCharts(),
    onSelectSavedChart: (c) => {
      if (!c) return;
      applyBirthProfileUpdate({ ...c, isSample: false }, { isSample: false, persistLocal: true, skipServerSync: true });
      if (birthFirstNameInput) birthFirstNameInput.value = c.firstName || "";
      syncShowcaseAndClientPills("");
      dispatchTarotSurfaceSync();
      soundEngine.play("tapSoft");
    },
    onDeleteSavedChart: (c) => {
      handleDeleteSavedBirthChart(c);
    },
    onManageBirthCharts: () => {
      if (requiresBirthAccountGate({ intent: "edit_birth" })) {
        heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
        return;
      }
      if (isMobileViewport() && activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
      onboardingController?.openBirthSetup?.({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
    },
    onProfileLoaded: () => {
      // Strict on-device privacy invariant: birth date, time & birthplace stay strictly local on this device
      // and are NEVER overwritten from remote database profile rows.
    },
    onAuthChange: (_event, _payload, user) => {
      heavensMembershipVeils?.handleAuthStateUpdate?.(user);
      if (user) {
        const savedPending = commitPendingGuestBirthOnAuth(user);
        if (consumePendingBirthAfterAuth() && !savedPending) {
          setMode("birth", { bypassGate: true, autoFocusNatal: true });
          if (isSampleBirthProfile && onboardingController?.openBirthSetup) {
            onboardingController.openBirthSetup({ replayTour: false, prefillSaved: false, mode: "first" });
          }
        }
      } else {
        syncBirthSaveButtons();
        syncShowcaseAndClientPills(isSampleBirthProfile ? resolveActivePersonaId(birthProfile) : "");
      }
      if (user && isGuidedTourOpen && guidedState.playing) {
        if (btnGuidedSignInVoice) btnGuidedSignInVoice.hidden = true;
        personalGuideClient.clearMemoryCache?.();
        startOrResumeGuidedAudio({ isResume: false });
      }
    },
  });
  heavensAccountRef = heavensAccount;

  heavensMembershipVeils = createHeavensMembershipVeils({
    upgradeVeilEl: document.getElementById("heavens-upgrade-veil"),
    birthGateVeilEl: document.getElementById("heavens-birth-gate-veil"),
    whisperEl: document.getElementById("theme-preview-whisper"),
    inviteWhisperEl: document.getElementById("invite-active-whisper"),
    entitlements: heavensEntitlements,
    getThemeMeta: (pid) => THEME_DISPLAY_META[pid] || null,
    onOpen: () => {
      if (mobileIndexOpen) openMobileIndex(false);
      setTopThemeMenuOpen(false);
      setMobileThemeMenuOpen(false);
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
    onBirthAuthenticated: ({ intent } = {}) => {
      const savedPending = commitPendingGuestBirthOnAuth(window.PathfindrAuth?.currentUser || { ok: true });
      if (savedPending || intent === "save_birth") {
        setMode("birth", { bypassGate: true, autoFocusNatal: true });
        return;
      }
      setMode("birth", { bypassGate: true, autoFocusNatal: true });
      if ((intent === "edit_birth" || isSampleBirthProfile) && onboardingController?.openBirthSetup) {
        onboardingController.openBirthSetup({
          replayTour: false,
          prefillSaved: !isSampleBirthProfile,
          mode: isSampleBirthProfile ? "first" : "edit",
        });
      }
    },
    onPreviewSampleBirth: () => {
      guestAllowedSampleBirth = true;
      setMode("birth", { bypassGate: true, autoFocusNatal: true });
    },
    onWhisperHoverChange: (hovering) => {
      themePreviewHoverPaused = Boolean(hovering);
      veilPreviewHoverPaused = Boolean(hovering);
      if (themePreviewMode === "tap" && themePreviewPresetId) {
        if (themePreviewHoverPaused) {
          clearTimeout(themePreviewTimer);
          themePreviewTimer = null;
        } else {
          clearTimeout(themePreviewTimer);
          themePreviewTimer = setTimeout(() => endLockedThemePreview(), 3200);
        }
      }
      if (veilPreviewMode) {
        if (veilPreviewHoverPaused) {
          clearTimeout(veilPreviewTimer);
          veilPreviewTimer = null;
        } else {
          clearTimeout(veilPreviewTimer);
          veilPreviewTimer = setTimeout(() => endLockedVeilPreview({ playRevertCue: true }), 3200);
        }
      }
    },
    onDismissWhisper: () => {
      endLockedThemePreview();
      endLockedVeilPreview();
    },
  });

  document.getElementById("btn-print-order-studio")?.addEventListener("click", () => {
    openCelestialStorefront({ product: "poster" });
  });
  document.getElementById("btn-pwa-open-tiers")?.addEventListener("click", () => {
    heavensPwa.close();
    openUpgradeDrawer();
  });
  document.getElementById("btn-pwa-open-account")?.addEventListener("click", () => {
    heavensPwa.close();
    heavensAccount.open();
  });
  document.getElementById("btn-pwa-privacy")?.addEventListener("click", () => {
    heavensPwa.close();
    if (typeof window.PathfindrConsent?.showPreferences === "function") {
      window.PathfindrConsent.showPreferences({ mode: "settings" });
    } else if (typeof window.PrintAds?.preferences === "function") {
      window.PrintAds.preferences();
    }
  });

  // Safely initialize bundled Auth & Payments after WebGL boot (never blocks offline/QA rendering)
  if (!cleanMode && !isBenchmarkMode) {
    Promise.resolve().then(async () => {
      try {
        if (window.PathfindrAuth && typeof window.PathfindrAuth.init === "function") {
          await window.PathfindrAuth.init();
        }
      } catch {}
      try {
        const isCheckoutSuccess = params.get("checkout") === "success";
        const checkoutSessionId = String(params.get("session_id") || "").trim();
        const checkoutSource = String(params.get("source") || "").trim();
        if (isCheckoutSuccess && window.PathfindrAuth?.currentUser) {
          let verifiedNow = false;
          if (checkoutSessionId && /^cs_[A-Za-z0-9_]{6,200}$/.test(checkoutSessionId)) {
            try {
              const sessRes = await window.PathfindrAuth.client?.auth?.getSession?.();
              const accessToken = sessRes?.data?.session?.access_token || "";
              if (accessToken) {
                const endpoint = resolveHeavensApiUrl(window.PathfindrConfig?.stripe?.heavensCheckoutEndpoint || "/api/heavens-checkout");
                const vRes = await fetch(endpoint, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`,
                  },
                  body: JSON.stringify({ action: "verify", sessionId: checkoutSessionId }),
                });
                const vJson = await vRes.json().catch(() => ({}));
                if (vRes.ok && vJson?.unlocked) {
                  verifiedNow = true;
                }
              }
            } catch {}
          }
          // Refresh profile (with brief retry if waiting on async webhook e.g. $49+ physical unlock)
          const maxAttempts = verifiedNow ? 1 : (checkoutSource === "physical_order" || checkoutSessionId ? 4 : 2);
          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            if (attempt > 0) await new Promise((r) => setTimeout(r, 1200 * attempt));
            if (typeof window.PathfindrAuth.refreshProfile === "function") {
              await window.PathfindrAuth.refreshProfile();
            }
            if (window.PathfindrAuth.currentProfile) {
              heavensEntitlements.syncFromServerProfile(window.PathfindrAuth.currentProfile, { source: "checkout_return" });
            }
            if (heavensEntitlements.getState().tier !== "free") break;
          }
          try {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete("checkout");
            cleanUrl.searchParams.delete("sku");
            cleanUrl.searchParams.delete("session_id");
            cleanUrl.searchParams.delete("source");
            window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
          } catch {}
        }
      } catch {}
      try {
        if (window.PathfindrPayments && typeof window.PathfindrPayments.init === "function") {
          await window.PathfindrPayments.init();
          if (typeof window.PathfindrPayments.getActiveEntitlements === "function") {
            const ents = await window.PathfindrPayments.getActiveEntitlements();
            heavensEntitlements.applyPaymentsEntitlementResult({ activeEntitlements: ents }, "startup_sync");
          }
          if (window.PathfindrAuth?.currentProfile && typeof heavensEntitlements.syncFromServerProfile === "function") {
            heavensEntitlements.syncFromServerProfile(window.PathfindrAuth.currentProfile, { source: "startup_sync" });
          }
        }
      } catch {}
      heavensAccount.sync();
      heavensMembershipVeils?.sync?.();
      try {
        const inviteCapture = captureInviteCodeFromLocation(window.location.search);
        if (inviteCapture.capturedFromUrl) {
          try {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete("invite");
            cleanUrl.searchParams.delete("invite_code");
            window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
          } catch {}
        }
        if (inviteCapture.code) {
          if (window.PathfindrAuth?.currentUser || window.PathfindrAuth?.isLoggedIn?.()) {
            await heavensMembershipVeils?.tryAutoRedeemPendingInvite?.();
          } else {
            heavensMembershipVeils?.validatePendingInviteStatus?.(inviteCapture.code).catch(() => {});
          }
          heavensAccount.sync();
          heavensMembershipVeils?.sync?.();
        }
      } catch {}
      const signedInStartup = Boolean(window.PathfindrAuth?.currentUser || window.PathfindrAuth?.isLoggedIn?.());
      if (signedInStartup) {
        const savedPending = commitPendingGuestBirthOnAuth(window.PathfindrAuth?.currentUser || { ok: true });
        if (consumePendingBirthAfterAuth() && !savedPending) {
          setMode("birth", { bypassGate: true, autoFocusNatal: true });
          if (isSampleBirthProfile && onboardingController?.openBirthSetup) {
            onboardingController.openBirthSetup({ replayTour: false, prefillSaved: false, mode: "first" });
          }
        }
      } else {
        syncBirthSaveButtons();
      }
    });
  }

  // Load Vercel Analytics, First-Party Telemetry, Meta Pixel & optional TikTok Pixel safely after boot
  initHeavensAnalytics({ cleanMode, isBenchmarkMode });
  if (params.get("checkout") === "success" && params.get("sku") === "heavens_full_folio") {
    try {
      const sid = String(params.get("session_id") || "folio").slice(0, 96);
      const dedupeKey = `pf_hvn_purchase_${sid}`;
      if (!localStorage.getItem(dedupeKey)) {
        localStorage.setItem(dedupeKey, "1");
        trackHeavensEvent("heavens_purchase_verified", {
          product_key: "heavens_full_folio",
          value_usd: (HEAVENS_PRICING.tiers.full_folio?.priceCents || 300) / 100,
          currency: "USD",
        }, { funnelStep: "purchased", urgent: true });
      }
    } catch {}
  }

  // Privacy consent prompt is sequenced deterministically with First-User Onboarding below so modals NEVER stack or deadlock!
  let consentPromptWasTriggered = false;
  function triggerConsentPromptIfNeeded() {
    if (consentPromptWasTriggered) return Boolean(document.getElementById("pathfindr-consent-modal"));
    consentPromptWasTriggered = true;
    if (!cleanMode && !isShopMode && !isBenchmarkMode && typeof window.PathfindrConsent?.promptIfNeeded === "function") {
      try {
        return Boolean(window.PathfindrConsent.promptIfNeeded());
      } catch {
        return false;
      }
    }
    return false;
  }

  window.addEventListener("afterprint", cleanupPrintSnapshot);
  btnPrintPlate?.addEventListener("click", () => openCelestialStorefront());
  document.getElementById("btn-fs-print-shop")?.addEventListener("click", () => openCelestialStorefront());
  document.getElementById("btn-fs-share-card")?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    shareTarotCard();
  });
  document.getElementById("order-full-store-link")?.addEventListener("click", (e) => {
    e.preventDefault();
    openCelestialStorefront();
  });
  document.getElementById("btn-mobile-crown-print")?.addEventListener("click", () => openCelestialStorefront());
  btnPlacePrintPlate?.addEventListener("click", () => openCelestialStorefront());

  // ---------------------------------------------------------------------------
  // Ordered Multi-Target Atlas Stack Management (up to 10!)
  // ---------------------------------------------------------------------------
  function resetFilterFlags() {
    activeFilter = "none";
    preFocusNatalInLocal = false;
    syncPrefocusButton();
    syncQuickFilterButtons();
  }

  function buildStackDetails() {
    const details = [];
    for (const entIdx of atlasStack) {
      const d = extractTargetDetail(entIdx, catalogs, currentSkyState, natalChart);
      if (d) details.push(d);
    }
    return details;
  }

  function syncAllStackViews({ preserveReadingContext = false } = {}) {
    const details = buildStackDetails();
    if (details.length === 0) {
      inspectedEntityIndex = null;
      constellationInspector.setStack([], null);
    } else {
      if (inspectedEntityIndex == null || !atlasStack.includes(inspectedEntityIndex)) {
        inspectedEntityIndex = atlasStack[atlasStack.length - 1];
      }
      constellationInspector.setStack(details, inspectedEntityIndex);
    }

    stearnsMargins.updateStack({
      stackDetails: details,
      selectedSet: engine.focus.selected,
      selectedEntityIndices: Array.from(selectedSkyKeyEntities),
      activeEntityIndex: inspectedEntityIndex,
      preserveReadingContext,
    });

    if (btnAtlasClear) {
      btnAtlasClear.hidden = details.length === 0 && !stearnsMargins.hasActiveReadingContext?.();
    }

    syncTargetStatusBanner();
    syncFocusUI(true);
    syncMobileStageShift();
    if (mobileInstruments) {
      const topDetail = details.length > 0
        ? (details.find((d) => d.entityIndex === inspectedEntityIndex) || details[0])
        : null;
      const readingKey = stearnsMargins?.getActiveReadingKey?.() || null;
      const isActiveNatalOrRxReading = Boolean(
        readingKey && (
          readingKey.startsWith("placement:") ||
          readingKey.startsWith("aspect:") ||
          readingKey.startsWith("rx:")
        )
      );
      if (topDetail && !isActiveNatalOrRxReading) {
        const isPlanet = Number.isInteger(topDetail.entityIndex) && topDetail.entityIndex >= 100 && topDetail.entityIndex <= 111;
        const isConstellation = Number.isInteger(topDetail.entityIndex) && topDetail.entityIndex >= 1 && topDetail.entityIndex <= 88;
        const detailName = topDetail.shortTitle || topDetail.meta?.name || topDetail.name || topDetail.title || "";
        const liveBody = isPlanet ? getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === topDetail.entityIndex) : null;
        const natalPlacement = isPlanet && activeMode === "birth" && Array.isArray(natalChart?.placements)
          ? natalChart.placements.find((p) => p.name === (liveBody?.name || detailName))
          : null;
        const isMoon = String(liveBody?.name || detailName || "").toLowerCase() === "moon";
        const moonObj = isMoon ? (currentSkyState?.planets || []).find((p) => p.name === "Moon") : null;
        const liveSign = liveBody ? signForLonDeg(liveBody.eclLonDeg)?.name : "";
        const natalSign = natalPlacement?.sign || (isMoon ? natalChart?.moonSign?.name : (liveBody?.name === "Sun" ? natalChart?.sunSign?.name : ""));
        const signName = (activeMode === "birth" ? natalSign : liveSign) || topDetail.signName || "";
        const domain = isConstellation
          ? "constellation"
          : (activeMode === "birth" ? "natal" : (isPlanet ? "tonight" : "star"));
        const isRx = Boolean(liveBody?.isRetrograde || natalPlacement?.isRetrograde);
        mobileInstruments.syncFocusContext?.({
          domain,
          title: (!isConstellation && signName) ? `${detailName} in ${signName}` : detailName,
          subtitle: isRx ? "\u211E" : "",
          bodyName: liveBody?.name || detailName,
          signName: isConstellation ? "" : signName,
          isRetrograde: isRx,
          moon: moonObj || null,
          hasReturnToReading: Boolean(readingKey || activeMobileSheet === "reading" || activeMobileSheet === "chart"),
        });
      } else if (!readingKey) {
        mobileInstruments.syncFocusContext?.(null);
      }
    }
    if (activeMobileSheet === "aspects" && mobileAspectsPaneEl) {
      stearnsMargins.renderMobileAspectsPane?.(mobileAspectsPaneEl);
    }
  }

  function formatCompassFromAz(azDeg) {
    if (!Number.isFinite(azDeg)) return "";
    const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    const norm = ((azDeg % 360) + 360) % 360;
    return dirs[Math.round(norm / 22.5) % 16];
  }

  function syncSkyFocusPin() {
    if (!skyFocusPinEl || !skyFocusPinLabelEl || !skyFocusPinGlyphEl) return;
    const syncFocusPinBusIfChanged = (visible, label) => {
      const pinWedges = extractActiveWedgesForBus();
      const wedgeSigns = pinWedges.map((w) => w.signName).filter(Boolean);
      const sig = `${visible ? 1 : 0}|${label}|${pinWedges.length}|${wedgeSigns.join(",")}`;
      if (sig === lastFocusPinBusSig) return;
      lastFocusPinBusSig = sig;
      stateBus.markSurfaceSynced("focusPin", {
        visible,
        label,
        wedgeCount: pinWedges.length,
        wedgeSigns,
      });
    };
    const hideFocusPin = () => {
      if (!skyFocusPinEl.hidden) skyFocusPinEl.hidden = true;
      skyFocusPinLabelEl.textContent = "";
      syncFocusPinBusIfChanged(false, "");
    };
    if (
      isTarotIntro ||
      isGuidedTourOpen ||
      isPrintStudioOpen ||
      isFsPureSky ||
      compassState.active ||
      skySight?.isActive?.() ||
      currentView !== "zenith" ||
      !currentSkyState?.skyMatrix
    ) {
      hideFocusPin();
      return;
    }

    let targetVec = null;
    let pinText = "";
    let pinGlyph = "\u25C6";
    let variant = "gold";
    let isLivePlanetPin = false;

    const BODY_SYM = {
      Sun: "\u2609", Moon: "\u263D", Mercury: "\u263F", Venus: "\u2640",
      Mars: "\u2642", Jupiter: "\u2643", Saturn: "\u2644", Uranus: "\u2645",
      Neptune: "\u2646", Pluto: "\u2647", Ascendant: "ASC", Midheaven: "MC",
      "North Node": "\u260A", "South Node": "\u260B",
    };

    if (activeDemo?.kind === "natal_placement") {
      const targetLon = toFiniteNumberOrNull(activeDemo.meta?.targetLonDeg);
      if (targetLon !== null) {
        targetVec = resolveNatalJ2000Vec(activeDemo.meta?.bodyName, targetLon)
          || eclipticLonLatToJ2000Vec(
            targetLon,
            0,
            currentSkyState.timeState?.jdUtc,
            currentSkyState.timeState?.obliquityDeg
          );
        const bodyRaw = String(activeDemo.meta?.bodyName || "").trim();
        const signRaw = String(activeDemo.meta?.signName || "").trim();
        const degVal = toFiniteNumberOrNull(activeDemo.meta?.degreeInSign);
        const degStr = degVal !== null ? `${Math.floor(degVal)}\u00b0` : "";
        const zMatch = ZODIAC_SIGNS.find((z) => z.name.toLowerCase() === signRaw.toLowerCase());
        const zSym = zMatch?.symbol ? ` ${zMatch.symbol}` : "";
        const isAsc = /ascendant|rising/i.test(bodyRaw);
        pinText = isAsc
          ? `${signRaw}${zSym} Rising${degStr ? ` ${degStr}` : ""}`
          : `${bodyRaw || "Birth"} \u00b7 ${degStr ? `${degStr} ` : ""}${signRaw}${zSym}`;
        pinGlyph = BODY_SYM[bodyRaw] || "\u25C6";
        variant = activeDemo.meta?.isRetrograde ? "rx" : "gold";
      }
    } else if (inspectedEntityIndex != null) {
      const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === inspectedEntityIndex) || null;
      if (body) {
        isLivePlanetPin = true;
        const lon = toFiniteNumberOrNull(body.eclLonDeg);
        targetVec = Array.isArray(body.j2000Vec) && body.j2000Vec.length >= 3
          ? body.j2000Vec
          : (lon !== null
              ? eclipticLonLatToJ2000Vec(lon, 0, currentSkyState.timeState?.jdUtc, currentSkyState.timeState?.obliquityDeg)
              : null);
        let signTxt = "";
        if (lon !== null) {
          const norm = ((lon % 360) + 360) % 360;
          const zIdx = Math.floor(norm / 30) % 12;
          const zSign = ZODIAC_SIGNS[zIdx];
          if (zSign) signTxt = `${Math.floor(norm - zIdx * 30)}\u00b0 ${zSign.name} ${zSign.symbol || ""}`.trim();
        }
        const rxTag = body.isRetrograde ? " \u211E" : "";
        pinText = `${body.name}${rxTag}${signTxt ? ` \u00b7 ${signTxt}` : ""}`;
        pinGlyph = BODY_SYM[body.name] || "\u25C6";
        variant = body.isRetrograde ? "rx" : "gold";
      }
    }

    if (!targetVec || !pinText) {
      hideFocusPin();
      return;
    }

    const horiz = projectJ2000ToLiveAltAz(targetVec, currentSkyState.skyMatrix);
    if (!horiz) {
      hideFocusPin();
      return;
    }
    const azDeg = horiz.azDeg;
    const compass = horiz.compassDir || formatCompassFromAz(azDeg);
    const liveAltDeg = horiz.altDeg;
    const altRad = (liveAltDeg * Math.PI) / 180;
    const azRad = (azDeg * Math.PI) / 180;
    const cosAlt = Math.cos(altRad);
    const ex = cosAlt * Math.sin(azRad);
    const ey = cosAlt * Math.cos(azRad);
    const ez = Math.sin(altRad);
    const dipDeg = Math.round(Math.abs(liveAltDeg));

    // Keep #sky-target-status text 100% locked to the SAME 60fps ENU dip/compass math as the rim pin (0° lag!)
    if (skyTargetStatusEl && !skyTargetStatusEl.hidden && skyTargetTextEl) {
      if (activeDemo?.kind === "natal_placement" && ez < 0.012) {
        const lbl = activeDemo.meta?.label || `${activeDemo.meta?.signName || "Placement"}`;
        const liveStatusTxt = isMobileViewport()
          ? `${lbl} \u00b7 ${dipDeg}\u00b0 below ${compass}`
          : `${lbl} \u00b7 ${dipDeg}\u00b0 below ${compass} horizon (marked on rim)`;
        if (skyTargetTextEl.textContent !== liveStatusTxt) {
          skyTargetTextEl.textContent = liveStatusTxt;
        }
      }
    }

    let u = 0;
    let v = 0;
    let isBelowRim = false;
    if (ez < 0.012) {
      // On mobile, NEVER clip the sky circle with a floating rim DOM pin — route the live below-horizon
      // readout cleanly into `#mobile-focus-whisper` strictly above NORTH HORIZON!
      if (isMobileViewport()) {
        hideFocusPin();
        const mobileBelowTxt = `${dipDeg}\u00b0 below ${compass}`;
        const sigKey = `${pinText}|${mobileBelowTxt}`;
        if (skyFocusPinEl.dataset.mobileBelowSig !== sigKey) {
          skyFocusPinEl.dataset.mobileBelowSig = sigKey;
          mobileInstruments?.syncFocusContext?.({
            domain: activeDemo?.kind === "natal_placement" ? "natal" : "tonight",
            title: pinText,
            belowHorizonText: mobileBelowTxt,
          }, { merge: true });
        }
        return;
      }
      // Below horizon (Desktop): place crisp boxless engraved degree marker RIGHT ON THE CIRCLE'S EDGE at true azimuth!
      const hLen = Math.hypot(ex, ey);
      if (hLen < 1e-5) {
        hideFocusPin();
        return;
      }
      u = (-ex / hLen) * 1.015;
      v = (ey / hLen) * 1.015;
      pinText = `${pinText} \u00b7 ${dipDeg}\u00b0 below ${compass}`;
      isBelowRim = true;
    } else {
      if (skyFocusPinEl.dataset.mobileBelowSig) {
        delete skyFocusPinEl.dataset.mobileBelowSig;
      }
      // Above-horizon live planets AND natal placements already have crisp engraved WebGL icons + labels —
      // NEVER stamp a redundant DOM popup right next to them! (Below-horizon targets still get the rim pin.)
      if (isLivePlanetPin || activeDemo?.kind === "natal_placement") {
        hideFocusPin();
        return;
      }
      const inv = 1.0 / (1.0 + Math.max(0.0, ez));
      u = -ex * inv;
      v = ey * inv;
      const rSq = u * u + v * v;
      if (rSq > 0.992) {
        const rLen = Math.sqrt(rSq);
        u = (u / rLen) * 1.015;
        v = (v / rLen) * 1.015;
        isBelowRim = true;
      }
    }
    const xM = SHEET.discCxM + u * SHEET.discRM;
    const yM = SHEET.discCyM + v * SHEET.discRM;
    const proj = engine.projectWorldToClient?.(xM, yM, 0);
    if (!proj || !proj.visible) {
      hideFocusPin();
      return;
    }

    skyFocusPinEl.hidden = false;
    skyFocusPinEl.classList.toggle("is-cyan", variant === "cyan");
    skyFocusPinEl.classList.toggle("is-rx", variant === "rx");
    skyFocusPinEl.classList.toggle("is-below-rim", isBelowRim);
    skyFocusPinGlyphEl.textContent = pinGlyph;
    skyFocusPinLabelEl.textContent = pinText;
    // Keep rim degree marker 100% clear of open side drawers AND any visible onboarding tour card!
    const vw = window.innerWidth || 1440;
    const leftPanelOpen = Boolean(fsFloatingPanelEl && !fsFloatingPanelEl.hidden);
    const rightPanelOpen = Boolean(compassDrawerEl && !compassDrawerEl.hidden);
    const cjDrawerEl = document.getElementById("desktop-calendar-journal-drawer");
    const cjDrawerOpen = Boolean(cjDrawerEl && !cjDrawerEl.hidden);
    let leftSafeX = leftPanelOpen ? (fsFloatingPanelEl.getBoundingClientRect().right + 14) : 14;
    let rightSafeX = rightPanelOpen ? (compassDrawerEl.getBoundingClientRect().left - 14) : (vw - 14);
    if (cjDrawerOpen) {
      const cjRect = cjDrawerEl.getBoundingClientRect();
      if (cjRect.width > 0) rightSafeX = Math.min(rightSafeX, cjRect.left - 14);
    }
    let px = Math.round(proj.clientX);
    let py = Math.round(proj.clientY);
    const tourCardEl = document.querySelector(".ob-tour-card");
    if (tourCardEl && !tourCardEl.closest("[hidden]")) {
      const tcRect = tourCardEl.getBoundingClientRect();
      if (tcRect.width > 0 && tcRect.height > 0 && py >= (tcRect.top - 48) && py <= (tcRect.bottom + 48)) {
        if ((tcRect.left + tcRect.width * 0.5) >= vw * 0.5) {
          rightSafeX = Math.min(rightSafeX, tcRect.left - 16);
        } else {
          leftSafeX = Math.max(leftSafeX, tcRect.right + 16);
        }
      }
    }
    const pinW = Math.max(220, Math.ceil(skyFocusPinEl.offsetWidth || 260));
    let txPct = isBelowRim ? (u > 0.35 ? 6 : u < -0.35 ? -106 : -50) : -50;
    let tyPct = isBelowRim ? (v > 0.35 ? -125 : v < -0.35 ? 25 : -50) : -155;
    // If anchored outside the left/right rim and it would clip behind a drawer or tour card, flip inward cleanly!
    if (isBelowRim && u < -0.35 && (px - pinW) < leftSafeX) {
      txPct = 8;
      px = Math.max(px + 6, Math.round(leftSafeX));
    } else if (isBelowRim && u > 0.35 && (px + pinW) > rightSafeX) {
      txPct = -108;
      px = Math.min(px - 6, Math.round(rightSafeX));
    } else if (txPct === -50) {
      if ((px + pinW * 0.5) > rightSafeX) {
        txPct = -104;
        px = Math.min(px, Math.round(rightSafeX));
      } else if ((px - pinW * 0.5) < leftSafeX) {
        txPct = 4;
        px = Math.max(px, Math.round(leftSafeX));
      }
    }
    skyFocusPinEl.style.transform = `translate3d(${px}px, ${py}px, 0) translate(${txPct}%, ${tyPct}%)`;
    syncFocusPinBusIfChanged(!skyFocusPinEl.hidden, pinText);
  }

  function syncTargetStatusBanner() {
    if (!skyTargetStatusEl || !skyTargetTextEl || !skyTargetIconEl) return;
    if (isTarotIntro || isGuidedTourOpen || isPrintStudioOpen || isFsPureSky || skySight?.isActive?.()) {
      skyTargetStatusEl.hidden = true;
      document.body.classList.remove("has-sky-target-status");
      skyTargetStatusEl.classList.remove("is-below", "is-visible-body");
      engine.setSelectionReticle?.(null);
      syncSkyFocusPin();
      return;
    }

    // When a Natal Placement (`Leo Rising`, `Scorpio Moon`, etc.) is focused, ALWAYS show a crisp
    // status cue on the map (both above AND below horizon!) + project the live on-map callout pin!
    if (activeDemo?.kind === "natal_placement" && !compassState.active) {
      const pullSt = engine.getHorizonPullState?.();
      const targetLon = toFiniteNumberOrNull(activeDemo.meta?.targetLonDeg);
      if (targetLon !== null && currentSkyState?.skyMatrix) {
        const vec = resolveNatalJ2000Vec(activeDemo.meta?.bodyName, targetLon)
          || eclipticLonLatToJ2000Vec(targetLon, 0, currentSkyState.timeState?.jdUtc, currentSkyState.timeState?.obliquityDeg);
        const horiz = projectJ2000ToLiveAltAz(vec, currentSkyState.skyMatrix);
        const lbl = activeDemo.meta?.label || `${activeDemo.meta?.signName || "Placement"}`;
        if (horiz && (Math.sin((horiz.altDeg * Math.PI) / 180) < 0.012 || pullSt?.active)) {
          const compass = horiz.compassDir || formatCompassFromAz(horiz.azDeg);
          skyTargetStatusEl.hidden = false;
          skyTargetStatusEl.classList.add("is-below");
          skyTargetStatusEl.classList.remove("is-visible-body");
          skyTargetIconEl.innerHTML = svgUiGlyph("belowHorizon", { size: 14 });
          const dipDeg = Math.round(Math.abs(horiz.altDeg));
          skyTargetTextEl.textContent = isMobileViewport()
            ? `${lbl} \u00b7 ${dipDeg}\u00b0 below ${compass}`
            : `${lbl} \u00b7 ${dipDeg}\u00b0 below ${compass} horizon (marked on rim)`;
          if (btnSkyTargetAction) {
            btnSkyTargetAction.textContent = "Watch Rise";
            btnSkyTargetAction.hidden = false;
          }
          document.body.classList.add("has-sky-target-status");
          syncSkyFocusPin();
          return;
        }
        skyTargetStatusEl.hidden = false;
        skyTargetStatusEl.classList.remove("is-below");
        skyTargetStatusEl.classList.add("is-visible-body");
        skyTargetIconEl.innerHTML = `<span class="sky-target-pip" aria-hidden="true"></span>`;
        skyTargetTextEl.textContent = `${lbl}`;
        if (btnSkyTargetAction) btnSkyTargetAction.hidden = true;
        document.body.classList.add("has-sky-target-status");
        syncSkyFocusPin();
        return;
      }
    }

    if (inspectedEntityIndex == null) {
      skyTargetStatusEl.hidden = true;
      document.body.classList.remove("has-sky-target-status");
      skyTargetStatusEl.classList.remove("is-below", "is-visible-body");
      engine.setSelectionReticle?.(null);
      syncSkyFocusPin();
      return;
    }

    const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === inspectedEntityIndex) || null;
    if (!body) {
      // Constellation or non-planet target: clear planet reticle cleanly
      skyTargetStatusEl.hidden = true;
      document.body.classList.remove("has-sky-target-status");
      skyTargetStatusEl.classList.remove("is-below", "is-visible-body");
      engine.setSelectionReticle?.(null);
      syncSkyFocusPin();
      return;
    }

    const isAboveHorizon = Boolean(body.visible);
    const isHiddenDaytimeSun = body.name === "Sun" && isAboveHorizon && !currentSkyState?.showSun;
    const isVis = isAboveHorizon && !isHiddenDaytimeSun;
    // Project live ENU from skyMatrix via canonical compass-engine so status & rim pin ALWAYS match to 0°!
    let liveAltDeg = toFiniteNumberOrNull(body.altDeg);
    let liveAzDeg = toFiniteNumberOrNull(body.azDeg);
    if (currentSkyState?.skyMatrix && Array.isArray(body.j2000Vec) && body.j2000Vec.length >= 3) {
      const horiz = projectJ2000ToLiveAltAz(body.j2000Vec, currentSkyState.skyMatrix);
      if (horiz) {
        liveAltDeg = horiz.altDeg;
        liveAzDeg = horiz.azDeg;
      }
    }
    const compass = formatCompassFromAz(liveAzDeg);
    const altAbs = liveAltDeg !== null ? Math.abs(Math.round(liveAltDeg)) : null;
    let signTxt = "";
    const bodyLon = toFiniteNumberOrNull(body.eclLonDeg);
    if (bodyLon !== null) {
      const normLon = ((bodyLon % 360) + 360) % 360;
      const zIdx = Math.floor(normLon / 30) % 12;
      const zSign = ZODIAC_SIGNS[zIdx];
      const degInSign = Math.floor(normLon - zIdx * 30);
      if (zSign) signTxt = isMobileViewport() ? `${zSign.name.slice(0, 3)} ${degInSign}\u00b0` : `${zSign.name} ${degInSign}\u00b0`;
    }
    const rxSuffix = body.isRetrograde ? " \u211E" : "";
    const compact = isMobileViewport();

    engine.setSelectionReticle?.({
      vec: body.j2000Vec || body.vec || null,
      lonDeg: body.eclLonDeg,
      isRetrograde: Boolean(body.isRetrograde),
      name: body.name,
      visible: isVis,
    });

    skyTargetStatusEl.hidden = false;
    document.body.classList.add("has-sky-target-status");
    skyTargetStatusEl.classList.toggle("is-below", !isVis && !isHiddenDaytimeSun);
    skyTargetStatusEl.classList.toggle("is-visible-body", isVis || isHiddenDaytimeSun);

    if (isVis) {
      skyTargetIconEl.innerHTML = `<span class="sky-target-pip" aria-hidden="true"></span>`;
      const altPart = altAbs != null ? `${compass ? `${compass} ` : ""}${altAbs}\u00b0 alt` : "";
      skyTargetTextEl.textContent = compact
        ? `${body.name}${rxSuffix}${signTxt ? ` \u00b7 ${signTxt}` : ""}`
        : `${body.name}${rxSuffix}${signTxt ? ` \u00b7 ${signTxt}` : ""}${altPart ? ` \u00b7 ${altPart}` : ""}`;
      if (btnSkyTargetAction) btnSkyTargetAction.hidden = true;
    } else if (isHiddenDaytimeSun) {
      skyTargetIconEl.innerHTML = `<span class="sky-target-pip" aria-hidden="true"></span>`;
      skyTargetTextEl.textContent = `${body.name}${signTxt ? ` \u00b7 ${signTxt}` : ""} \u00b7 Daytime body`;
      if (btnSkyTargetAction) btnSkyTargetAction.hidden = true;
    } else {
      skyTargetIconEl.innerHTML = svgUiGlyph("belowHorizon", { size: 14 });
      const dipTxt = altAbs != null ? `${altAbs}\u00b0 below ${compass || "horizon"}` : `below ${compass || "horizon"}`;
      skyTargetTextEl.textContent = compact
        ? `${body.name}${rxSuffix}${signTxt ? ` \u00b7 ${signTxt}` : ""} \u00b7 ${dipTxt}`
        : `${body.name}${rxSuffix}${signTxt ? ` \u00b7 ${signTxt}` : ""} \u00b7 ${dipTxt} (marked on rim)`;
      if (btnSkyTargetAction) {
        btnSkyTargetAction.textContent = "Watch Rise";
        btnSkyTargetAction.hidden = false;
      }
    }
    syncSkyFocusPin();
  }

  btnSkyTargetClear?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEngine.play("panelClose");
    clearAllIsolation();
  });
  btnSkyTargetAction?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEngine.play("viewSwitch");
    if (activeMode === "birth") setMode("local");
    setTimelineSpan("24h");
    if (!isPlaying) setPlaying(true);
  });

  function addToAtlasStack(entityIndex) {
    if (entityIndex == null) return;
    if (!atlasStack.includes(entityIndex)) {
      if (atlasStack.length >= MAX_ATLAS_STACK) {
        atlasStack.shift();
      }
      atlasStack.push(entityIndex);
    }
    inspectedEntityIndex = entityIndex;
    engine.focus.selectMany(atlasStack);
    syncAllStackViews();
    syncInspectedTargetToStateBus();
  }

  function removeFromAtlasStack(entityIndex) {
    resetFilterFlags();
    atlasStack = atlasStack.filter((id) => id !== entityIndex);
    if (atlasStack.length === 0) {
      engine.focus.clear();
      inspectedEntityIndex = null;
    } else {
      engine.focus.selectMany(atlasStack);
      if (inspectedEntityIndex === entityIndex) {
        inspectedEntityIndex = atlasStack[atlasStack.length - 1];
      }
    }
    syncAllStackViews();
    syncInspectedTargetToStateBus();
  }

  function toggleAtlasTarget(entityIndex) {
    if (entityIndex == null) return;
    if (atlasStack.includes(entityIndex)) {
      removeFromAtlasStack(entityIndex);
    } else {
      resetFilterFlags();
      addToAtlasStack(entityIndex);
      if (isMobileBroadsheet() && mobileActiveTab !== "now") {
        setMobileActiveTab("now");
      }
    }
  }

  function extractActiveWedgesForBus() {
    const specWedges = activeDemo?.lastSpec?.tropicalWedges;
    if (Array.isArray(specWedges) && specWedges.length > 0) {
      return specWedges;
    }
    if (activeDemo?.kind === "natal_placement") {
      const targetLon = toFiniteNumberOrNull(activeDemo.meta?.targetLonDeg);
      if (targetLon !== null) {
        const norm = ((targetLon % 360) + 360) % 360;
        const signIndex = Math.floor(norm / 30) % 12;
        const sign = ZODIAC_SIGNS[signIndex];
        return [{
          signIndex,
          signName: sign?.name || activeDemo.meta?.signName || null,
          startLonDeg: signIndex * 30,
          endLonDeg: signIndex * 30 + 30,
          markerLonDeg: norm,
          tone: activeDemo.meta?.isRetrograde ? "rx" : "gold",
          label: activeDemo.meta?.label || "",
        }];
      }
    }
    return [];
  }

  function buildBusTargetFromEntity(entityIdx) {
    if (entityIdx == null) return null;
    const planet = (currentSkyState?.planets || []).find((p) => p?.entityIndex === entityIdx) || null;
    if (planet) {
      const lon = toFiniteNumberOrNull(planet.eclLonDeg);
      const norm = lon !== null ? ((lon % 360) + 360) % 360 : null;
      const signIdx = norm !== null ? (Math.floor(norm / 30) % 12) : null;
      const signName = signIdx !== null ? (ZODIAC_SIGNS[signIdx]?.name || null) : null;
      const degInSign = norm !== null && signIdx !== null ? (norm - signIdx * 30) : null;
      const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown);
      const risingIdx = !isNoon && Number.isInteger(natalChart?.risingSign?.index) ? natalChart.risingSign.index : null;
      const houseNum = !isNoon && risingIdx !== null && signIdx !== null
        ? ((signIdx - risingIdx + 12) % 12) + 1
        : null;
      return {
        kind: "planet",
        id: planet.name,
        name: planet.name,
        entityIndex: planet.entityIndex,
        signName,
        degInSign,
        eclLonDeg: lon,
        iauCode: null,
        altDeg: toFiniteNumberOrNull(planet.altDeg),
        isRetrograde: Boolean(planet.isRetrograde),
        isAstrological: true,
        houseNum,
      };
    }
    const con = catalogs?.constellationByEntity?.get(entityIdx) || null;
    if (con) {
      return {
        kind: "constellation",
        id: con.iauCode || String(entityIdx),
        name: con.name || con.iauCode || `Constellation ${entityIdx}`,
        entityIndex: con.entityIndex ?? entityIdx,
        signName: null,
        degInSign: null,
        eclLonDeg: null,
        iauCode: con.iauCode || null,
        altDeg: null,
        isRetrograde: false,
        isAstrological: false,
        houseNum: null,
      };
    }
    const detail = extractTargetDetail(entityIdx, catalogs, currentSkyState, natalChart);
    if (detail) {
      const resolvedDetailName = detail.shortTitle || detail.meta?.name || detail.name || detail.title || String(entityIdx);
      const isStar = detail.kind === "star" || (Number.isInteger(entityIdx) && entityIdx >= 140);
      return {
        kind: isStar ? "star" : "constellation",
        id: detail.iauCode || detail.meta?.iauCode || resolvedDetailName,
        name: resolvedDetailName,
        entityIndex: entityIdx,
        signName: null,
        degInSign: null,
        eclLonDeg: null,
        iauCode: detail.iauCode || detail.meta?.iauCode || null,
        altDeg: toFiniteNumberOrNull(detail.altDeg),
        isRetrograde: false,
        isAstrological: false,
        houseNum: null,
      };
    }
    return null;
  }

  function syncInspectedTargetToStateBus(opts = {}) {
    if (inspectedEntityIndex != null) {
      const tgt = buildBusTargetFromEntity(inspectedEntityIndex);
      if (tgt) {
        stateBus.dispatch(ACTION_TYPES.SELECT_TARGET, {
          selectedTarget: tgt,
          atlasStack: [...atlasStack],
          activeWedges: extractActiveWedgesForBus(),
          truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
        });
      }
    } else if (!opts.preserveReadingContext) {
      stateBus.dispatch(ACTION_TYPES.CLEAR_SELECTION, { clearWedges: false });
    }
  }

  // Canonical target selection shared by 3D globe clicks, search bar commits, and AR Sky-Sight inspection
  function selectCanonicalTarget(entityIndex, { toggle = false, openDetails = false, silent = false } = {}) {
    if (entityIndex == null) return false;
    if (compassState.active) {
      setCompassMeasureActive(false, { silent: true });
    }
    const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === entityIndex) || null;
    if (body) {
      if (!silent) soundEngine.play("planetTap", { planetName: body.name, isBelowHorizon: !body.visible });
      if (activeDemo) {
        clearSkyDemo();
        refreshMarkerLayerOverlay();
      }
      if (toggle && atlasStack.length >= 1 && atlasStack[0] === entityIndex && inspectedEntityIndex === entityIndex) {
        clearAllIsolation();
        return true;
      }
      resetFilterFlags();
      const dualIds = resolvePlanetWithHostStack(entityIndex);
      replaceAtlasStack(dualIds, entityIndex);
    } else {
      if (activeDemo) {
        clearSkyDemo({ preservePersonalOverlay: true });
        stearnsMargins.clearReadingContext?.();
        refreshMarkerLayerOverlay();
      }
      if (!silent) soundEngine.play("tapSoft");
      if (toggle) {
        toggleAtlasTarget(entityIndex);
      } else {
        resetFilterFlags();
        replaceAtlasStack([entityIndex], entityIndex);
      }
    }
    if (openDetails && atlasStack.includes(entityIndex)) {
      if (isMobileViewport()) {
        openMobileSheet("reading", { toggle: false, detent: "half" });
      } else if (isFullScreenMode) {
        if (!isFsPureSky) openFsFloatingPanel("reading", { toggle: false });
      } else if (isDrawerMode()) {
        constellationInspector.openOverlay();
      } else {
        stearnsMargins.setLeftExpanded?.(true);
        leftMarginEl?.querySelector(".st-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
    return true;
  }

  function replaceAtlasStack(indices, primaryIdx = null, opts = {}) {
    const dedup = [];
    for (const id of indices || []) {
      if (id != null && !dedup.includes(id)) {
        dedup.push(id);
        if (dedup.length >= MAX_ATLAS_STACK) break;
      }
    }
    atlasStack = dedup;
    if (atlasStack.length === 0) {
      engine.focus.clear();
      inspectedEntityIndex = null;
    } else {
      engine.focus.selectMany(atlasStack);
      inspectedEntityIndex = primaryIdx != null && atlasStack.includes(primaryIdx)
        ? primaryIdx
        : atlasStack[0];
    }
    syncAllStackViews(opts);
    syncInspectedTargetToStateBus(opts);
  }

  function clearAllIsolation() {
    resetFilterFlags();
    selectedSkyKeyEntities.clear();
    stearnsMargins.setSelectedSymbols?.([]);
    atlasStack = [];
    inspectedEntityIndex = null;
    engine.focus.clear();
    engine.setSelectionReticle?.(null);
    natalWheelController?.clearSelection?.();
    syncAllStackViews();
    stateBus.dispatch(ACTION_TYPES.CLEAR_SELECTION, { clearWedges: false });
  }

  // Seamless Global Click-Outside / Empty-Space Collapse
  function collapseAllOpenUi({ preserveFocusIfIdle = false } = {}) {
    let didCollapse = false;

    if (placePopoverOpen) {
      setPlacePopoverOpen(false);
      didCollapse = true;
    }
    if (searchResultsEl && !searchResultsEl.hidden) {
      searchResultsEl.hidden = true;
      didCollapse = true;
    }
    if (mobileSearchBar && !mobileSearchBar.hidden) {
      setMobileSearchOpen(false);
      didCollapse = true;
    }
    if (activeFsPanel) {
      closeFsFloatingPanel({ silent: true });
      didCollapse = true;
    }
    if (calendarJournalController?.isDesktopOpen?.()) {
      calendarJournalController.closeDesktop({ silent: true });
      didCollapse = true;
    }
    if (activeMobileSheet) {
      closeMobileSheet({ silent: true });
      didCollapse = true;
    }
    if (activeDemo && !isGuidedTourOpen) {
      clearSkyDemo();
      didCollapse = true;
    }
    if (stearnsMargins.collapseAllExpanded?.()) {
      didCollapse = true;
    }
    const wSt = natalWheelController?.getState?.();
    if (!preserveFocusIfIdle && (wSt?.selectedBodyId || wSt?.selectedAspectId || wSt?.selectedSignIndex !== null)) {
      natalWheelController.clearSelection();
      stearnsMargins.clearReadingContext?.();
      didCollapse = true;
    }
    if (!preserveFocusIfIdle && (engine.focus.isActive() || atlasStack.length > 0)) {
      clearAllIsolation();
      didCollapse = true;
    }

    if (didCollapse) {
      soundEngine.play("panelClose");
    }
    return didCollapse;
  }

  // Pick natal Primary Triad (including visible Sun & Moon in Birth mode so Sun stays illuminated)
  function getBirthBigThreeFocusIds() {
    const ids = [...(natalChart.bigThreeEntityIds || [])];
    const bodies = currentSkyState?.planets || [];
    for (const lumName of ["Sun", "Moon"]) {
      const b = bodies.find((p) => p.name === lumName && p.visible);
      if (b && !ids.includes(b.entityIndex)) {
        ids.unshift(b.entityIndex);
      }
    }
    return ids;
  }

  // Pick visible-first natal focus IDs in Tonight's Sky so we never dim the whole sky blank!
  function getVisibleNatalFocusIds() {
    const candidates = [
      ...(currentDailyBrief?.activeEntityIds || []),
      ...(natalChart.bigThreeEntityIds || []),
      ...(natalChart.allNatalConEntityIds || []),
    ];
    const visible = [];
    const seen = new Set();
    for (const id of candidates) {
      if (id == null || seen.has(id)) continue;
      seen.add(id);
      if (!isEntityBelowHorizon(id, currentSkyState, catalogs)) {
        visible.push(id);
      }
    }
    if (visible.length > 0) return visible.slice(0, 4);
    return (natalChart.bigThreeEntityIds || []).slice(0, 3);
  }

  // ---------------------------------------------------------------------------
  // Worldwide Location Pickers (BOTH Tonight's Sky & Birth Chart!)
  // ---------------------------------------------------------------------------
  function applyLocalLocation(locProfile) {
    if (!locProfile) return;
    lastLiveSkyState = null;
    lastLiveSkyComputedMs = 0;
    if (isBenchmarkMode) {
      const tz = locProfile.ianaTz
        ? resolveTimezoneForDate(locProfile.ianaTz, localProfile.dateStr, locProfile.lonDeg, localProfile.timeStr || "12:00:00")
        : { tzOffsetStr: locProfile.tzOffsetStr, tzLabel: locProfile.tzLabel };
      localProfile = {
        ...localProfile,
        label: locProfile.label,
        locationName: locProfile.locationName,
        titleLocation: locProfile.titleLocation,
        latDeg: locProfile.latDeg,
        lonDeg: locProfile.lonDeg,
        ianaTz: locProfile.ianaTz || null,
        tzOffsetStr: tz.tzOffsetStr,
        tzLabel: tz.tzLabel,
      };
    } else {
      const liveClock = computeLiveLocalClock(locProfile.ianaTz || null, locProfile.lonDeg);
      localProfile = {
        ...localProfile,
        label: locProfile.label,
        locationName: locProfile.locationName,
        titleLocation: locProfile.titleLocation,
        latDeg: locProfile.latDeg,
        lonDeg: locProfile.lonDeg,
        ianaTz: locProfile.ianaTz || null,
        dateStr: liveClock.dateStr,
        timeStr: "00:00:00",
        tzOffsetStr: liveClock.tzOffsetStr,
        tzLabel: liveClock.tzLabel,
      };
      lastLocalMinuteOfDay = liveClock.minuteOfDay;
    }
    localBaseTime = computeTimeState(
      localProfile.dateStr,
      localProfile.timeStr,
      localProfile.tzOffsetStr,
      localProfile.lonDeg
    );
    skyLocPicker.setValue(localProfile.label);
    syncTopLocationLabel();
    lastBriefKey = "";
    desktopInstruments?.syncSkyContext?.({
      locationLabel: localProfile.label || localProfile.locationName || "",
    });
    if (activeMode !== "birth") {
      mobileInstruments?.syncSkyContext?.({
        locationLabel: localProfile.label || localProfile.locationName || "Local Horizon",
      });
    }
    skySight?.handleLocationChange?.(localProfile);
    calendarJournalController?.syncObserverChange?.();
    onboardingController?.syncLocation?.();
    stateBus.dispatch(ACTION_TYPES.SET_OBSERVER, {
      observer: localProfile,
    });
    if (activeMode !== "birth") {
      targetOffset = isMultiDayMode()
        ? 0
        : (activeMode === "local" && !isBenchmarkMode ? lastLocalMinuteOfDay : 0);
      syncScrubberBounds();
      applySkyAtContinuousOffset(targetOffset, false, true);
      engine.snapLabelMotion();
    } else if (currentSkyState) {
      // Refresh skySight magnetic declination even while viewing Birth Sky
      skySight?.handleSkyStateUpdate?.({
        ...currentSkyState,
        latDeg: toFiniteNumberOrNull(localProfile.latDeg) ?? currentSkyState.latDeg,
        lonDeg: toFiniteNumberOrNull(localProfile.lonDeg) ?? currentSkyState.lonDeg,
      });
    }
  }

  function syncTopLocationLabel() {
    const raw = activeMode === "birth"
      ? (birthProfile.label || birthProfile.locationName || "Birthplace")
      : (localProfile.label || localProfile.locationName || "Maui, Hawai\u02BBi");
    const shortTxt = raw.length > 22 ? `${raw.slice(0, 20)}\u2026` : raw;
    if (topLocationLabel) topLocationLabel.textContent = shortTxt;
    if (mobileLocationLabel) mobileLocationLabel.textContent = shortTxt;
    if (btnTopLocation) {
      btnTopLocation.title = UI_LEXICON.navigation.locationTriggerTitle;
    }
  }

  function formatBirthContextLabel(profile, { includeTime = false } = {}) {
    if (!profile) return "";
    const first = String(profile.firstName || "").trim();
    const datePart = profile.dateStr || "";
    const timePart = profile.timeUnknown
      ? " \u00b7 Noon Chart"
      : (includeTime && profile.timeStr ? ` ${String(profile.timeStr).slice(0, 5)}` : "");
    const locPart = profile.label ? ` \u00b7 ${profile.label}` : "";
    const prefix = first ? `${first} \u00b7 ` : "";
    return `${prefix}${datePart}${timePart}${locPart}`;
  }

  function syncBirthRibbonText() {
    const noonSuffix = birthProfile?.timeUnknown ? " \u00b7 Noon Chart" : "";
    const first = String(birthProfile?.firstName || "").trim();
    const loc = birthProfile.label || birthProfile.locationName || "";
    const city = String(loc).split(",")[0].trim();
    if (birthRibbonMeta) {
      if (isSampleBirthProfile && !isBenchmarkMode) {
        birthRibbonMeta.textContent = "Sample Birth Sky \u00b7 Enter Your Birthdate";
      } else {
        const hhmm = String(birthProfile.timeStr || "12:00:00").slice(0, 5);
        const firstPrefix = first ? `${first} \u00b7 ` : "";
        birthRibbonMeta.textContent = birthProfile?.timeUnknown
          ? `${firstPrefix}${formatBirthPlateDate(birthProfile.dateStr)} \u00b7 Noon Chart \u00b7 ${loc}`
          : `${firstPrefix}${formatBirthPlateDate(birthProfile.dateStr)} \u00b7 ${hhmm} ${birthProfile.tzLabel || ""} \u00b7 ${loc}`;
      }
    }
    const hhmm = String(birthProfile.timeStr || "12:00:00").slice(0, 5);
    const sampleTimeSuffix = birthProfile?.timeUnknown
      ? " \u00b7 Noon Chart"
      : ` \u00b7 ${hhmm}${birthProfile.tzLabel ? ` ${birthProfile.tzLabel}` : ""}`;
    if (stMiniNatalStamp && isSampleBirthProfile && !isBenchmarkMode) {
      stMiniNatalStamp.textContent = "Enter Your Birth Details";
    }
    const fsBirthEditLabel = document.getElementById("fs-birth-edit-label");
    if (fsBirthEditLabel) {
      if (isSampleBirthProfile && !isBenchmarkMode) {
        fsBirthEditLabel.textContent = "Set Birthdate";
      } else {
        const prefix = first ? `${first} \u00b7 ` : "";
        fsBirthEditLabel.textContent = `${prefix}${formatBirthPlateDate(birthProfile.dateStr)}${city ? ` \u00b7 ${city}` : ""}`;
      }
    }
  }
  function syncBirthSaveButtons() {
    const showSave = Boolean(hasUnsavedGuestBirth && !isSampleBirthProfile && !isAuthSignedInNow());
    const btnFsSave = document.getElementById("btn-fs-save-birth");
    const btnRibbonSave = document.getElementById("btn-ribbon-save-birth");
    const sepRibbonSave = document.getElementById("birth-ribbon-save-sep");
    if (btnFsSave) btnFsSave.hidden = !(showSave && activeMode === "birth");
    if (btnRibbonSave) btnRibbonSave.hidden = !showSave;
    if (sepRibbonSave) sepRibbonSave.hidden = !showSave;
    desktopInstruments?.syncSkyContext?.({ isUnsavedBirth: showSave });
    mobileInstruments?.syncSkyContext?.({ isUnsavedBirth: showSave });
  }

  function promptSignInToSaveGuestBirth() {
    soundEngine.play("tapSoft");
    if (!isSampleBirthProfile && birthProfile?.dateStr) {
      stashPendingGuestBirthProfile(birthProfile);
    }
    trackHeavensEvent("heavens_save_birth_clicked", {
      signed_in: isAuthSignedInNow(),
      is_unsaved_guest: Boolean(hasUnsavedGuestBirth),
    }, { urgent: true });
    if (isAuthSignedInNow()) {
      commitPendingGuestBirthOnAuth(window.PathfindrAuth?.currentUser || { ok: true });
      return;
    }
    if (isMobileViewport() && activeMobileSheet) {
      closeMobileSheet({ silent: true });
    }
    heavensMembershipVeils?.openBirthGate?.({ intent: "save_birth" });
  }

  function commitPendingGuestBirthOnAuth(user) {
    if (!user) return false;
    const candidate = (hasUnsavedGuestBirth && !isSampleBirthProfile && birthProfile?.dateStr)
      ? { ...birthProfile }
      : consumePendingGuestBirthProfile();
    if (!candidate || !candidate.dateStr) return false;
    clearPendingGuestBirthProfile();
    hasUnsavedGuestBirth = false;
    const maxCharts = getMaxSavedBirthCharts(heavensEntitlements);
    const existing = loadSavedBirthCharts();
    const upRes = upsertSavedBirthChart(
      { ...candidate, isSample: false },
      {
        maxCharts,
        activeChartId: existing.length >= maxCharts && existing[0]?.chartId ? existing[0].chartId : null,
      }
    );
    const savedChart = upRes.ok && upRes.chart ? upRes.chart : { ...candidate, isSample: false };
    if (!upRes.ok) saveLocalBirthProfile(savedChart);
    if (birthFirstNameInput) birthFirstNameInput.value = savedChart.firstName || "";
    applyBirthProfileUpdate(savedChart, {
      isSample: false,
      persistLocal: true,
      skipServerSync: true,
    });
    setMode("birth", { bypassGate: true, autoFocusNatal: true });
    syncBirthSaveButtons();
    syncShowcaseAndClientPills("");
    heavensAccountRef?.sync?.();
    const who = String(savedChart.firstName || "").trim();
    showShareToast(who ? `Saved ${who}\u2019s Birth Sky` : "Birth Sky saved");
    trackHeavensEvent("heavens_birth_sky_saved", {
      has_name: Boolean(who),
    }, { urgent: true });
    return true;
  }

  syncTopLocationLabel();
  syncBirthRibbonText();
  syncBirthSaveButtons();

  function applyBirthProfileUpdate(
    overrides = {},
    { fromServer = false, isSample = false, persistLocal = true, skipServerSync = true, skipBusDispatch = false } = {}
  ) {
    const nextDate = overrides.dateStr ?? (birthDateInput.value || birthProfile.dateStr);
    const rawTime = overrides.timeStr ?? (birthTimeInput.value || "12:00");
    const nextTime = rawTime.length === 5 ? `${rawTime}:00` : rawTime;

    if (
      !fromServer &&
      !skipServerSync &&
      window.PathfindrAuth?.isLoggedIn?.() &&
      !heavensEntitlements.hasFeature("unlimited_profiles")
    ) {
      const lockedDate = window.PathfindrAuth?.currentProfile?.natal_birth_date
        ? String(window.PathfindrAuth.currentProfile.natal_birth_date).slice(0, 10)
        : null;
      if (lockedDate && nextDate !== lockedDate) {
        if (birthDateInput) birthDateInput.value = lockedDate;
        openUpgradeDrawer({ featureKey: "unlimited_profiles" });
        return;
      }
    }
    const ianaTz = overrides.ianaTz !== undefined ? overrides.ianaTz : birthProfile.ianaTz;
    const lonDeg = overrides.lonDeg !== undefined ? overrides.lonDeg : birthProfile.lonDeg;
    const tz = ianaTz
      ? resolveTimezoneForDate(ianaTz, nextDate, lonDeg, nextTime)
      : {
          tzOffsetStr: overrides.tzOffsetStr || birthProfile.tzOffsetStr,
          tzLabel: overrides.tzLabel || birthProfile.tzLabel,
        };

    isSampleBirthProfile = Boolean(isSample || overrides.isSample);
    birthProfile = {
      ...birthProfile,
      ...overrides,
      id: overrides.id !== undefined ? overrides.id : (isSampleBirthProfile ? birthProfile.id : null),
      chartId: overrides.chartId !== undefined ? overrides.chartId : (isSampleBirthProfile ? null : (birthProfile.chartId || null)),
      dateStr: nextDate,
      timeStr: nextTime,
      ianaTz,
      tzOffsetStr: tz.tzOffsetStr,
      tzLabel: tz.tzLabel,
      isSample: isSampleBirthProfile,
    };

    if (birthDateInput && birthDateInput.value !== birthProfile.dateStr) {
      birthDateInput.value = birthProfile.dateStr;
    }
    if (birthTimeInput) {
      const hhmm = String(birthProfile.timeStr || "12:00:00").slice(0, 5);
      if (birthTimeInput.value !== hhmm) birthTimeInput.value = hhmm;
    }
    if (persistLocal && !isSampleBirthProfile && !isBenchmarkMode) {
      if (!isAuthSignedInNow() && loadSavedBirthCharts().length === 0) {
        hasUnsavedGuestBirth = true;
        stashPendingGuestBirthProfile(birthProfile);
      } else {
        hasUnsavedGuestBirth = false;
        clearPendingGuestBirthProfile();
        const upRes = upsertSavedBirthChart(birthProfile, {
          maxCharts: getMaxSavedBirthCharts(heavensEntitlements),
          activeChartId: birthProfile.chartId || null,
        });
        if (upRes.ok && upRes.chart) {
          birthProfile.chartId = upRes.chart.chartId;
        } else if (upRes.reason !== "limit_reached") {
          saveLocalBirthProfile(birthProfile);
        }
      }
      // Show privacy/age consent prompt only when the user actually submits their personal birth info (fail-closed by default before then)
      if (!fromServer) {
        setTimeout(() => triggerConsentPromptIfNeeded(), 450);
      }
    }

    birthBaseTime = computeTimeState(
      birthProfile.dateStr,
      birthProfile.timeStr,
      birthProfile.tzOffsetStr,
      birthProfile.lonDeg
    );
    natalChart = computeBirthChart(birthProfile, catalogs);
    birthLocPicker.setValue(birthProfile.label);
    syncTopLocationLabel();
    syncBirthRibbonText();
    lastBriefKey = ""; // Force fresh transit/aspect brief calculation

    // Clear stale reading context, inspection/focus stack, reticles, horizon pulls,
    // natal/transit demos, and stale/invalid natal Brass Compass endpoints on persona/profile change
    stearnsMargins.clearReadingContext?.();
    if (fsFloatingTitleEl && activeFsPanel === "reading") {
      fsFloatingTitleEl.textContent = activeMode === "birth" ? "BIRTH SKY" : "DAILY READING";
    }
    if (!isGuidedTourOpen) {
      if (activeDemo) {
        clearSkyDemo({ preservePersonalOverlay: false });
      }
      resetFilterFlags();
      selectedSkyKeyEntities.clear();
      stearnsMargins.setSelectedSymbols?.([]);
      atlasStack = [];
      inspectedEntityIndex = null;
      engine.focus.clear();
      engine.setSelectionReticle?.(null);
      engine.setHorizonPull?.(null);
      constellationInspector.setStack([], null);
      syncAllStackViews();
    }

    let preservedManualCompass = false;
    if (compassState.active) {
      const hadNatalA = Boolean(compassState.pointA?.isNatal || compassState.pointA?.kind === "natal");
      const hadNatalB = Boolean(compassState.pointB?.isNatal || compassState.pointB?.kind === "natal");
      if (hadNatalA || hadNatalB) {
        const nextA = compassState.pointA ? resolveLiveCompassPoint(compassState.pointA) : null;
        const nextB = compassState.pointB ? resolveLiveCompassPoint(compassState.pointB) : null;
        const droppedNatal = (hadNatalA && !nextA) || (hadNatalB && !nextB);
        if (compassState.openedByReading || droppedNatal || (!nextA && !nextB)) {
          setCompassMeasureActive(false, { silent: true });
        } else {
          compassState.pointA = nextA;
          compassState.pointB = nextB;
          preservedManualCompass = true;
          syncCompassConstellationSpotlight();
          projectCompassDemo({ animateOpen: false });
          syncCompassUi({ refreshGrid: true });
        }
      } else if (compassState.openedByReading) {
        setCompassMeasureActive(false, { silent: true });
      } else {
        preservedManualCompass = true;
      }
    }

    if (activeMode === "birth") {
      targetOffset = 0;
      syncScrubberBounds();
      applySkyAtContinuousOffset(0, false, true, { skipTruthBusDispatch: true });
      engine.snapLabelMotion();
    } else if (currentSkyState) {
      applySkyAtContinuousOffset(renderedOffset, false, false, { skipTruthBusDispatch: true });
      if (showMyAspectsOnSky && !activeDemo && !isGuidedTourOpen) {
        applyAmbientPersonalAspects();
      }
    }

    onboardingController?.syncSampleBanner?.();
    syncBirthSaveButtons();
    syncShowcaseAndClientPills(resolveActivePersonaId(birthProfile));
    heavensAccountRef?.sync?.();
    natalWheelController?.clearSelection?.();
    syncNatalWheel?.({ force: true });

    if (!skipBusDispatch) {
      const freshTruthSnap = getOrComputeVerifiedTruthSnapshot({ force: true });
      stateBus.dispatch(ACTION_TYPES.SET_PROFILE, {
        activeProfile: birthProfile,
        activePersonaId: resolveActivePersonaId(birthProfile),
        natalChart,
        skyState: currentSkyState,
        atlasStack: [...atlasStack],
        observationDate: getCurrentObservationIso(),
        truthSnapshot: freshTruthSnap,
        preserveCompass: preservedManualCompass,
        ...(preservedManualCompass
          ? {
              compassState: {
                active: true,
                anchorA: compassState.pointA,
                anchorB: compassState.pointB,
              },
            }
          : {}),
      });
      syncCompassBearingMirrors();
      syncNatalWheel?.({ force: true });
    }

    if (
      !fromServer &&
      !skipServerSync &&
      !isSampleBirthProfile &&
      window.PathfindrAuth?.isLoggedIn?.() &&
      typeof window.PathfindrAuth.saveNatalProfile === "function"
    ) {
      window.PathfindrAuth.saveNatalProfile({
        birthDate: birthProfile.dateStr,
        birthTime: birthProfile.timeStr,
        locationName: birthProfile.label || birthProfile.locationName,
        latDeg: birthProfile.latDeg,
        lonDeg: birthProfile.lonDeg,
        ianaTz: birthProfile.ianaTz,
      }).then((res) => {
        if (res?.upgradeRequired && res.lockedBirthDate) {
          const lockedStr = String(res.lockedBirthDate).slice(0, 10);
          if (birthDateInput) birthDateInput.value = lockedStr;
          applyBirthProfileUpdate({ dateStr: lockedStr }, { fromServer: true });
          openUpgradeDrawer({ featureKey: "unlimited_profiles" });
        }
      }).catch(() => {});
    }
  }

    const skyLocPicker = attachWorldLocationPicker({
    inputEl: skyLocationInput,
    resultsEl: skyLocationResults,
    getDateStr: () => localProfile.dateStr,
    onSelect: (loc) => {
      userManuallyPickedLocation = true;
      applyLocalLocation(loc);
    },
  });

  const birthLocPicker = attachWorldLocationPicker({
    inputEl: birthLocationInput,
    resultsEl: birthLocationResults,
    getDateStr: () => birthDateInput.value || birthProfile.dateStr,
    onSelect: (loc) => applyBirthProfileUpdate({
      label: loc.label,
      locationName: loc.locationName,
      titleLocation: loc.titleLocation,
      latDeg: loc.latDeg,
      lonDeg: loc.lonDeg,
      ianaTz: loc.ianaTz,
      tzOffsetStr: loc.tzOffsetStr,
      tzLabel: loc.tzLabel,
    }),
  });

  birthDateInput?.addEventListener("change", () => applyBirthProfileUpdate({}));
  birthTimeInput?.addEventListener("change", () => applyBirthProfileUpdate({ timeUnknown: false }));

  // ---------------------------------------------------------------------------
  // Speed Dial, Vernier, Drawer
  // ---------------------------------------------------------------------------
  function isMultiDayMode() {
    return timelineSpan === "7d" || timelineSpan === "30d" || (activeMode === "outlook" && outlookRangeId !== "daily");
  }

  function syncSpeedUI() {
    const spec = SPEED_STEPS[speedIndex] || SPEED_STEPS[1];
    if (speedReadout) speedReadout.textContent = spec.label;
    if (speedAstrolabeHost) {
      speedAstrolabeHost.innerHTML = svgTempoAstrolabe({
        stepIndex: speedIndex,
        totalSteps: SPEED_STEPS.length,
        isPlaying,
        size: 42,
      });
    }
  }

  function setSpeedIndex(nextIdx) {
    speedIndex = Math.max(0, Math.min(SPEED_STEPS.length - 1, nextIdx));
    syncSpeedUI();
  }

  btnSpeedDown?.addEventListener("click", () => setSpeedIndex(speedIndex - 1));
  btnSpeedUp?.addEventListener("click", () => setSpeedIndex(speedIndex + 1));
  btnSpeedCycle?.addEventListener("click", () => setSpeedIndex((speedIndex + 1) % SPEED_STEPS.length));
  syncSpeedUI();

  function syncVernierNeedle(val) {
    if (!vernierNeedle || !timeScrubber) return;
    const mn = Number(timeScrubber.min);
    const mx = Number(timeScrubber.max);
    const frac = mx > mn ? Math.max(0, Math.min(1, (val - mn) / (mx - mn))) : 0;
    // Always use single percentage anchor + center transform (zero left + translate3d double-offset!)
    vernierNeedle.style.left = `${(frac * 100).toFixed(3)}%`;
    vernierNeedle.style.transform = "translateX(-50%)";
    mobileInstruments?.syncTimelineState?.({
      span: timelineSpan,
      isPlaying,
      timeLabel: timeReadout?.textContent || "",
      fraction: frac,
    });
  }

  function setMenuOpen(next) {
    menuOpen = Boolean(next);
    if (menuOpen) {
      calendarJournalController?.closeDesktop?.({ silent: true });
    }
    menuBackdrop.hidden = !menuOpen;
    document.body.classList.toggle("is-menu-open", menuOpen);
    btnMenu.setAttribute("aria-expanded", String(menuOpen));
    if (!menuOpen) {
      if (searchResultsEl) searchResultsEl.hidden = true;
      if (drawerSearchResultsEl) drawerSearchResultsEl.hidden = true;
    } else if (drawerPane === "natal") {
      stearnsMargins.selectClusterInset(stearnsMargins.getActiveClusterInset());
    }
  }

  btnMenu.addEventListener("click", () => setMenuOpen(!menuOpen));
  btnMenuClose.addEventListener("click", () => setMenuOpen(false));
  menuBackdrop.addEventListener("click", () => setMenuOpen(false));

  function syncPrefocusButton() {
    if (btnPrefocusNatal) {
      btnPrefocusNatal.classList.toggle("is-active", preFocusNatalInLocal);
      btnPrefocusNatal.setAttribute("aria-pressed", String(preFocusNatalInLocal));
    }
    if (btnMiniPrefocusNatal) {
      btnMiniPrefocusNatal.classList.toggle("is-active", preFocusNatalInLocal);
      btnMiniPrefocusNatal.setAttribute("aria-pressed", String(preFocusNatalInLocal));
    }
  }

  function syncQuickFilterButtons() {
    btnPlanetsOnly?.classList.toggle("is-active", activeFilter === "planets");
    btnPlanetsOnly?.setAttribute("aria-pressed", String(activeFilter === "planets"));
    btnRxOnly?.classList.toggle("is-active", activeFilter === "retrograde");
    btnRxOnly?.setAttribute("aria-pressed", String(activeFilter === "retrograde"));
    btnNatalToday?.classList.toggle("is-active", activeFilter === "natal");
    btnNatalToday?.setAttribute("aria-pressed", String(activeFilter === "natal"));
    const isAllClear = (activeFilter === "none" || !activeFilter) && atlasStack.length === 0;
    btnIndexFilterAll?.classList.toggle("is-active", isAllClear);
    btnIndexFilterAll?.setAttribute("aria-pressed", String(isAllClear));
    btnIndexFilterPlanets?.classList.toggle("is-active", activeFilter === "planets");
    btnIndexFilterPlanets?.setAttribute("aria-pressed", String(activeFilter === "planets"));
    btnIndexFilterRx?.classList.toggle("is-active", activeFilter === "retrograde");
    btnIndexFilterRx?.setAttribute("aria-pressed", String(activeFilter === "retrograde"));
    btnIndexFilterNatal?.classList.toggle("is-active", activeFilter === "natal");
    btnIndexFilterNatal?.setAttribute("aria-pressed", String(activeFilter === "natal"));
  }

  let lastOutlookAlerts = [];
  function renderOutlookAlerts() {
    const rangeSpec = OUTLOOK_RANGES[outlookRangeId] || OUTLOOK_RANGES.weekly;
    const alerts = scanOutlookAlerts(localBaseTime.jdUtc, rangeSpec.days, catalogs, natalChart);
    lastOutlookAlerts = Array.isArray(alerts) ? alerts : [];
    const rxCount = alerts.filter((a) => a.type === "retrograde_active" || a.type === "station_retrograde").length;
    const summaryText = rxCount > 0
      ? `${rangeSpec.stepLabel} \u00b7 ${rxCount} retrograde passage${rxCount === 1 ? "" : "s"}`
      : `${rangeSpec.stepLabel} \u00b7 All classical planets direct`;

    if (outlookSummaryEl) outlookSummaryEl.textContent = summaryText;
    if (inlineOutlookSummaryEl) inlineOutlookSummaryEl.textContent = summaryText;

    const targetHosts = [outlookAlertsEl, inlineOutlookAlertsEl].filter(Boolean);
    for (const host of targetHosts) {
      host.textContent = "";
      if (alerts.length === 0) {
        const empty = document.createElement("div");
        empty.className = "st-empty-note";
        empty.textContent = UI_LEXICON.transits.emptySummary;
        host.appendChild(empty);
        continue;
      }

      for (const al of alerts.slice(0, 5)) {
        const isRxAlert = al.type === "retrograde_active" || al.type === "station_retrograde" || al.type === "station_direct";
        const rowWrap = document.createElement("div");
        rowWrap.className = "st-transit-item-wrap";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `st-transit-row st-transit-row--${al.severity || "info"}`;
        const glyphEl = document.createElement("span");
        glyphEl.className = "st-transit-glyph";
        glyphEl.setAttribute("aria-hidden", "true");
        glyphEl.innerHTML = svgBodyGlyph(al.planet || "Sun", {
          size: 17,
          isRetrograde: al.type === "retrograde_active" || al.type === "station_retrograde",
        });
        const copy = document.createElement("span");
        copy.className = "st-transit-copy";
        const tSpan = document.createElement("span");
        tSpan.className = "st-transit-title";
        tSpan.textContent = al.title.replace(/\bRx\b/g, "Retrograde");
        const dSpan = document.createElement("span");
        dSpan.className = "st-transit-detail";
        dSpan.textContent = al.detail.replace(/\bRx\b/g, "Retrograde");
        copy.appendChild(tSpan);
        copy.appendChild(dSpan);
        btn.appendChild(glyphEl);
        btn.appendChild(copy);

        // NEVER stop playback or reset time on Transit alert click!
        // Focus the planet + constellation and launch its live on-map demo while the clock keeps looping smoothly!
        btn.addEventListener("click", () => {
          const pIdx = ENTITY_SLOTS.PLANET_IDS[al.planet];
          const conIdx = al.entityIndex;
          resetFilterFlags();
          const pickIds = [pIdx, conIdx].filter((x) => x != null && !isEntityBelowHorizon(x, currentSkyState, catalogs));
          if (pickIds.length) {
            replaceAtlasStack(pickIds, pickIds[0], { preserveReadingContext: isRxAlert });
          } else if (pIdx != null) {
            replaceAtlasStack([pIdx], pIdx, { preserveReadingContext: isRxAlert });
          }
          if (isRxAlert && al.planet) {
            stearnsMargins.showRetrogradeReading(al.planet);
            startSkyDemo({ kind: "retrograde", planetName: al.planet });
          }
          closeZoomPlate();
          if (isDrawerMode()) setMenuOpen(false);
        });
        rowWrap.appendChild(btn);

        // Optional opt-in Jump to Date micro-link for future stations (never hijacks running clock unless explicitly clicked!)
        if (Number(al.offsetDays) > 0.5) {
          const jumpBtn = document.createElement("button");
          jumpBtn.type = "button";
          jumpBtn.className = "st-transit-jump-link";
          jumpBtn.textContent = "Jump to Station Date";
          jumpBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const daysAway = Number(al.offsetDays);
            const neededSpan = daysAway <= 7 ? "7d" : "30d";
            outlookRangeId = daysAway <= 7 ? "weekly" : (daysAway <= 30 ? "monthly" : "yearly");
            timelineSpan = neededSpan;
            syncTimelineSpanButtons();
            for (const b of rangeBtns) b.classList.toggle("is-active", b.dataset.range === outlookRangeId);
            if (activeMode === "birth") setMode("local", { immediate: true });
            targetOffset = Math.min(timelineSpan === "30d" ? 30 : 7, daysAway);
            lastMultiDayOffset = targetOffset;
            syncScrubberBounds();
            applySkyAtContinuousOffset(targetOffset, false, true);
            closeZoomPlate();
          });
          rowWrap.appendChild(jumpBtn);
        }

        host.appendChild(rowWrap);
      }
    }
    return lastOutlookAlerts;
  }

  function updateTransitTrailsForSky(skyState, force = false) {
    if (!isMultiDayMode()) {
      engine.setTransitTrails([]);
      return;
    }
    const now = performance.now();
    if (!force && now - lastTrailUpdateAt < 140) return;
    lastTrailUpdateAt = now;

    const spanDays = outlookRangeId === "weekly" ? 28 : (outlookRangeId === "monthly" ? 60 : 120);
    const visNames = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].filter((pName) => {
      const body = (skyState.planets || []).find((b) => b.name === pName);
      return Boolean(body && body.visible);
    });
    if (!visNames.length) {
      engine.setTransitTrails([]);
      return;
    }
    const batch = sampleMultiplePlanetTransitPaths(visNames, skyState, spanDays, 32);
    const trails = [];
    for (const pName of visNames) {
      const pts = batch[pName];
      if (Array.isArray(pts) && pts.some(Boolean)) trails.push(pts);
    }
    engine.setTransitTrails(trails);
  }

  function syncScrubberBounds() {
    if (isMultiDayMode()) {
      const maxDays = timelineSpan === "30d" ? 30 : (timelineSpan === "7d" ? 7 : (OUTLOOK_RANGES[outlookRangeId]?.days || 7));
      timeScrubber.min = "0";
      timeScrubber.max = String(maxDays);
      timeScrubber.step = maxDays > 60 ? "0.05" : "0.01";
      targetOffset = Math.max(0, Math.min(maxDays, targetOffset));
      renderedOffset = targetOffset;
      timeScrubber.value = String(renderedOffset);
      if (vernierMinLabel) vernierMinLabel.textContent = activeMode === "birth" ? "At Birth" : "Now";
      if (vernierMaxLabel) vernierMaxLabel.textContent = `+${maxDays}d`;
    } else if (timelineSpan === "6h") {
      timeScrubber.min = "0";
      timeScrubber.max = "360";
      timeScrubber.step = "0.25";
      targetOffset = Math.max(0, Math.min(360, targetOffset));
      renderedOffset = targetOffset;
      timeScrubber.value = String(renderedOffset);
      if (vernierMinLabel) vernierMinLabel.textContent = activeMode === "birth" ? "At Birth" : "Now";
      if (vernierMaxLabel) vernierMaxLabel.textContent = "+6h";
    } else if (activeMode === "birth") {
      timeScrubber.min = "0";
      timeScrubber.max = "1440";
      timeScrubber.step = "0.5";
      targetOffset = Math.max(0, Math.min(1440, targetOffset));
      renderedOffset = targetOffset;
      timeScrubber.value = String(renderedOffset);
      if (vernierMinLabel) vernierMinLabel.textContent = "At Birth";
      if (vernierMaxLabel) vernierMaxLabel.textContent = "+24h";
    } else if (isBenchmarkMode) {
      timeScrubber.min = "-180";
      timeScrubber.max = "360";
      timeScrubber.step = "0.25";
      targetOffset = Math.max(-180, Math.min(360, targetOffset));
      renderedOffset = targetOffset;
      timeScrubber.value = String(renderedOffset);
      if (vernierMinLabel) vernierMinLabel.textContent = "-3h";
      if (vernierMaxLabel) vernierMaxLabel.textContent = "+6h";
    } else {
      timeScrubber.min = "0";
      timeScrubber.max = "1440";
      timeScrubber.step = "0.5";
      targetOffset = Math.max(0, Math.min(1440, targetOffset));
      renderedOffset = targetOffset;
      timeScrubber.value = String(renderedOffset);
      if (vernierMinLabel) vernierMinLabel.textContent = "12:00 AM";
      if (vernierMaxLabel) vernierMaxLabel.textContent = "11:59 PM";
    }
    syncVernierNeedle(renderedOffset);
  }

  function syncFocusUI(force = false) {
    const ids = atlasStack.length > 0 ? atlasStack : Array.from(engine.focus.selected);
    const sig = ids.length === 0
      ? "empty"
      : `${activeFilter}|${inspectedEntityIndex}|${ids.map((id) => `${id}:${isEntityBelowHorizon(id, currentSkyState, catalogs) ? 1 : 0}`).join(",")}`;

    // Skip 60fps DOM teardown/rebuild during playback when chip state hasn't changed!
    if (!force && sig === lastFocusChipsSig) return;
    lastFocusChipsSig = sig;

    if (ids.length === 0) {
      focusTray.hidden = true;
      focusChips.textContent = "";
      return;
    }
    focusTray.hidden = false;
    focusChips.textContent = "";

    if (activeFilter === "planets") {
      const tok = document.createElement("button");
      tok.type = "button";
      tok.className = "focus-token is-inspected";
      tok.innerHTML = `<span>Planets Only</span><span class="focus-token-x" aria-hidden="true">\u00d7</span>`;
      tok.addEventListener("click", clearAllIsolation);
      focusChips.appendChild(tok);
      return;
    }

    ids.forEach((idx, i) => {
      if (i > 0) {
        const sep = document.createElement("span");
        sep.className = "focus-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "\u00b7";
        focusChips.appendChild(sep);
      }

      const below = isEntityBelowHorizon(idx, currentSkyState, catalogs);
      const tok = document.createElement("button");
      tok.type = "button";
      tok.className = "focus-token";
      if (below) tok.classList.add("focus-token--below");
      if (idx === inspectedEntityIndex) tok.classList.add("is-inspected");

      const numSpan = document.createElement("span");
      numSpan.className = "focus-token-num";
      numSpan.textContent = ROMAN_NUMERALS[i] || String(i + 1);
      tok.appendChild(numSpan);

      const labelSpan = document.createElement("span");
      labelSpan.textContent = entityDisplayName(idx, catalogs);
      tok.appendChild(labelSpan);

      const closeSpan = document.createElement("span");
      closeSpan.className = "focus-token-x";
      closeSpan.setAttribute("aria-hidden", "true");
      closeSpan.textContent = "\u00d7";
      closeSpan.addEventListener("click", (ev) => {
        ev.stopPropagation();
        removeFromAtlasStack(idx);
      });
      tok.appendChild(closeSpan);

      tok.addEventListener("click", () => {
        inspectedEntityIndex = idx;
        syncAllStackViews();
        constellationInspector.openOverlay();
      });
      focusChips.appendChild(tok);
    });
  }

  function applySkyAtContinuousOffset(offsetVal, scrubbing = false, forceTrails = false, { skipTruthBusDispatch = false } = {}) {
    renderedOffset = offsetVal;
    let skyParams;
    let profile;
    let baseTime;
    let showSun = false;
    let readoutText = "";

    if (isMultiDayMode()) {
      profile = activeMode === "birth" ? birthProfile : localProfile;
      baseTime = activeMode === "birth" ? birthBaseTime : localBaseTime;
      // Anchor multi-day playback to the user's real local observation hour (never stuck at 00:00 midnight!),
      // advance ephemeris smoothly across days, drift LST only by true sidereal daily drift (~0.9856°/day,
      // zero wild spinning!), and keep the displayed clock time-of-day locked to that honest fixed hour
      // so the clock NEVER displays "12:00 PM Noon" over a Midnight sky!
      const anchorMin = activeMode === "birth" || isBenchmarkMode
        ? 0
        : Math.max(0, Math.min(1439.5, toFiniteNumberOrNull(lastLocalMinuteOfDay) ?? 1260));
      const anchorJdUtc = baseTime.jdUtc + anchorMin / 1440.0;
      const anchorTs = anchorMin > 0
        ? computeTimeState({ jdUtc: anchorJdUtc, lonDeg: profile.lonDeg })
        : baseTime;
      const jdUtc = anchorJdUtc + offsetVal;
      const lstDegOverride = anchorTs.lstDeg + SIDEREAL_DRIFT_DEG_PER_SOLAR_DAY * offsetVal;
      const dynTz = resolveDynamicTzAtJd(profile, baseTime, jdUtc);
      const parts = jdUtcToLocalParts(jdUtc, dynTz.tzOffsetMin);
      showSun = activeMode === "birth";
      skyParams = {
        latDeg: profile.latDeg,
        lonDeg: profile.lonDeg,
        jdUtc,
        tzOffsetStr: dynTz.tzOffsetStr,
        lstDegOverride,
      };
      readoutText = `${parts.displayDate} \u00b7 ${parts.display12h} ${dynTz.tzLabel}`;
      lastMultiDayOffset = offsetVal;
      skyParams._meta = parts;
      skyParams._tzLabel = dynTz.tzLabel;
    } else if (activeMode === "birth") {
      profile = birthProfile;
      baseTime = birthBaseTime;
      const jdUtc = baseTime.jdUtc + offsetVal / 1440.0;
      const parts = jdUtcToLocalParts(jdUtc, baseTime.tzOffsetMin);
      showSun = true;
      skyParams = {
        latDeg: profile.latDeg,
        lonDeg: profile.lonDeg,
        jdUtc,
        tzOffsetStr: profile.tzOffsetStr,
      };
      let plusLabel = "";
      if (offsetVal >= 1) {
        const totalMin = Math.round(offsetVal);
        const hrs = Math.floor(totalMin / 60);
        const mins = totalMin % 60;
        plusLabel = hrs > 0
          ? (mins > 0 ? ` \u00b7 +${hrs}h ${mins}m` : ` \u00b7 +${hrs}h`)
          : ` \u00b7 +${mins}m`;
      }
      readoutText = `${parts.displayDate} \u00b7 ${parts.displayHm} ${profile.tzLabel}${plusLabel}`;
      skyParams._meta = parts;
      skyParams._tzLabel = profile.tzLabel;
    } else {
      profile = localProfile;
      baseTime = localBaseTime;
      const effMin = timelineSpan === "6h" && local6hAnchorMin != null
        ? (local6hAnchorMin + offsetVal)
        : offsetVal;
      const jdUtc = baseTime.jdUtc + effMin / 1440.0;
      const dynTz = resolveDynamicTzAtJd(profile, baseTime, jdUtc);
      const parts = jdUtcToLocalParts(jdUtc, dynTz.tzOffsetMin);
      skyParams = {
        latDeg: profile.latDeg,
        lonDeg: profile.lonDeg,
        jdUtc,
        tzOffsetStr: dynTz.tzOffsetStr,
      };
      if (activeMode === "local" && timelineSpan !== "6h" && !isGuidedTourOpen) {
        lastLocalMinuteOfDay = offsetVal;
      }
      if (activeMode === "local" && !isBenchmarkMode) {
        readoutText = `${parts.displayDate} \u00b7 ${parts.display12h} ${dynTz.tzLabel}`;
      } else {
        readoutText = `${parts.displayHm} ${dynTz.tzLabel}`;
      }
      skyParams._meta = parts;
      skyParams._tzLabel = dynTz.tzLabel;
    }

    const skyState = computeSkyState(
      {
        ...skyParams,
        skipStarCounts: scrubbing && Boolean(currentSkyState?.starCounts),
        cachedStarCounts: currentSkyState?.starCounts || null,
      },
      catalogs
    );
    const sunBody = (skyState.planets || []).find((b) => b.name === "Sun");
    const sunAboveHorizon = Boolean(sunBody && Number.isFinite(sunBody.altDeg) && sunBody.altDeg > -2.0);
    skyState.locationName = (activeDuneShowing && activePresetId === "DUNE_TAROT" && activeMode !== "birth")
      ? activeDuneShowing.locationLine
      : profile.locationName;
    skyState.titleLocation = profile.titleLocation;
    if (activePresetId === "DUNE_TAROT" && activeMode !== "birth") {
      skyState.customLeftTitle = activeDuneShowing?.plateLeftTitle || "CELESTIAL SKY OVER MY DUNE SHOWING";
      skyState.customRightPrefix = null;
      skyState.isDunePreset = true;
    } else {
      skyState.customLeftTitle = null;
      skyState.customRightPrefix = null;
      skyState.isDunePreset = activePresetId === "DUNE_TAROT";
    }
    skyState.dateStr = skyParams._meta.dateStr;
    skyState.timeStr = skyParams._meta.timeStr;
    skyState.tzLabel = skyParams._tzLabel || profile.tzLabel;
    skyState.showSun = showSun || (activeMode === "local" && !isBenchmarkMode && sunAboveHorizon) || (activeMode === "outlook" && !isMultiDayMode() && sunAboveHorizon);
    // 60fps Guided Tour fast-path: skip hidden print-plate summary, trail, and sidebar DOM rebuilds while tour motion plays!
    if (isGuidedTourOpen && scrubbing) {
      skyState.natalSummary = null;
      engine.setSkyState(skyState, { isScrubbing: true, skipDemoUpdate: false });
      currentSkyState = skyState;
      return;
    }
    skyState.natalSummary = activeMode === "birth"
      ? buildPlateNatalSummary(natalChart, birthProfile, { isGuestIntro: Boolean(isTarotIntro && isSampleBirthProfile && !isBenchmarkMode) })
      : buildPlateTonightSummary(skyState, profile);

    engine.setSkyState(skyState, { isScrubbing: scrubbing, skipDemoUpdate: isPlaying && scrubbing });
    currentSkyState = skyState;
    if (activeMode !== "birth") {
      lastLiveSkyState = skyState;
      lastLiveSkyComputedMs = Date.now();
      lastLiveSkyLocKey = `${toFiniteNumberOrNull(localProfile?.latDeg) ?? ""}|${toFiniteNumberOrNull(localProfile?.lonDeg) ?? ""}`;
      lastLiveObservationLabel = readoutText || "";
    }
    if (appView === "wheel" && !isTarotIntro) {
      syncNatalWheel?.({ force: !scrubbing });
    }
    skySight?.handleSkyStateUpdate?.(skyState);

    updateTransitTrailsForSky(skyState, forceTrails || !scrubbing);

    const curJdUtc = skyState.timeState?.jdUtc ?? NaN;
    const bLat = toFiniteNumberOrNull(birthProfile?.latDeg);
    const bLon = toFiniteNumberOrNull(birthProfile?.lonDeg);
    const lLat = toFiniteNumberOrNull(localProfile?.latDeg);
    const lLon = toFiniteNumberOrNull(localProfile?.lonDeg);
    const briefKey = [
      activeMode,
      birthProfile?.dateStr || "",
      birthProfile?.timeStr || "",
      birthProfile?.tzOffsetStr || "",
      birthProfile?.timeUnknown ? "noon" : "exact",
      bLat !== null ? bLat.toFixed(2) : "na",
      bLon !== null ? bLon.toFixed(2) : "na",
      lLat !== null ? lLat.toFixed(2) : "na",
      lLon !== null ? lLon.toFixed(2) : "na",
    ].join("|");
    const jdDelta = Number.isFinite(curJdUtc) && Number.isFinite(lastBriefJd) ? Math.abs(curJdUtc - lastBriefJd) : Infinity;
    const needBriefRefresh = briefKey !== lastBriefKey || !currentDailyBrief || jdDelta >= (isMultiDayMode() ? 0.02 : 0.04);

    if (needBriefRefresh) {
      lastBriefKey = briefKey;
      lastBriefJd = curJdUtc;
      currentDailyBrief = computeDailyNatalBrief(skyState, natalChart, catalogs);
      if (dailyNatalHeadline) {
        const firstHit = currentDailyBrief.highlights?.[0];
        const explained = firstHit ? describeNatalAspect(firstHit) : null;
        dailyNatalHeadline.textContent = firstHit?.headline || explained?.headline || currentDailyBrief.headline;
      }
      if (showMyAspectsOnSky && !compassState.active && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen) {
        applyAmbientPersonalAspects({ keepElapsed: true });
      }
    } else if (showMyAspectsOnSky && !compassState.active && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen) {
      // Continuously stream live 3D planet positions into ambient transits so Moon/planets NEVER drift or jump!
      applyAmbientPersonalAspects({ keepElapsed: true });
    }

    // Decoupled from `needBriefRefresh` so active transit beams track live moving planets + 3D vectors on EVERY tick!
    // Exact slot convention matching applyCurrentDemoStep:
    //   lonBDeg / vecBJ2000 = Live Transit body (transit_aspect) OR bodyA (global_aspect)
    //   lonADeg / vecAJ2000 = ONLY updated for global_aspect bodyB (NEVER overwrite Natal Gold Anchor!)
    if (
      activeDemo?.kind === "transit_aspect"
      && activeDemo.lastSpec
      && activeMode !== "birth"
      && activeDemo.meta?.hit?.kind !== "natal_aspect"
      && activeDemo.meta?.hit?.isTransit !== false
      && !isGuidedTourOpen
    ) {
      const liveAll = getAllLivePlanets(skyState);
      const stripLivePrefix = (s) => String(s || "").replace(/^live\s+/i, "").trim().toLowerCase();
      const findLive = (name) => {
        const target = stripLivePrefix(name);
        if (!target) return null;
        return liveAll.find((b) => String(b?.name || "").trim().toLowerCase() === target && Number.isFinite(b?.eclLonDeg)) || null;
      };
      const isGlobalAspect = activeDemo.meta?.hit?.kind === "global_aspect";
      const liveBName = isGlobalAspect
        ? (activeDemo.meta?.hit?.bodyA || activeDemo.meta?.hit?.transitBodyName || activeDemo.meta?.hit?.transitPlanet || activeDemo.lastSpec.labelB)
        : (activeDemo.meta?.hit?.transitBodyName || activeDemo.meta?.hit?.transitPlanet || activeDemo.lastSpec.labelB);
      const liveBodyB = findLive(liveBName);
      const liveAName = isGlobalAspect
        ? (activeDemo.meta?.hit?.bodyB || activeDemo.meta?.hit?.natalBodyName || activeDemo.meta?.hit?.natalLabel || activeDemo.lastSpec.labelA)
        : null;
      const liveBodyA = liveAName ? findLive(liveAName) : null;

      const prevLonA = toFiniteNumberOrNull(activeDemo.lastSpec.lonADeg);
      const prevLonB = toFiniteNumberOrNull(activeDemo.lastSpec.lonBDeg);
      const nextLonA = liveBodyA ? liveBodyA.eclLonDeg : prevLonA;
      const nextLonB = liveBodyB ? liveBodyB.eclLonDeg : prevLonB;
      const nextRxA = liveBodyA ? Boolean(liveBodyA.isRetrograde) : Boolean(activeDemo.lastSpec.isRetrogradeA);
      const nextRxB = liveBodyB ? Boolean(liveBodyB.isRetrograde) : Boolean(activeDemo.lastSpec.isRetrograde);
      const rxChanged = (
        Boolean(activeDemo.lastSpec.isRetrogradeA) !== nextRxA
        || Boolean(activeDemo.lastSpec.isRetrograde) !== nextRxB
      );
      const vecChanged = (prevVec, nextVec) => {
        if (!Array.isArray(nextVec) || nextVec.length < 3) return false;
        if (!Array.isArray(prevVec) || prevVec.length < 3) return true;
        return Math.abs(prevVec[0] - nextVec[0]) > 1e-5
          || Math.abs(prevVec[1] - nextVec[1]) > 1e-5
          || Math.abs(prevVec[2] - nextVec[2]) > 1e-5;
      };
      const changedA = Boolean(
        liveBodyA && (
          prevLonA === null
          || Math.abs(nextLonA - prevLonA) > 0.01
          || vecChanged(activeDemo.lastSpec.vecAJ2000, liveBodyA.j2000Vec)
        )
      );
      const changedB = Boolean(
        liveBodyB && (
          prevLonB === null
          || Math.abs(nextLonB - prevLonB) > 0.01
          || vecChanged(activeDemo.lastSpec.vecBJ2000, liveBodyB.j2000Vec)
        )
      );
      if (changedA || changedB || rxChanged) {
        let liveAspectPatch = {};
        if (nextLonA !== null && nextLonB !== null) {
          const liveDelta = computeEclipticDeltaDeg(nextLonA, nextLonB);
          if (liveDelta !== null) {
            const matched = findCompassAspectForDelta(liveDelta);
            liveAspectPatch = {
              angleDeg: matched ? matched.angle : Math.round(liveDelta * 10) / 10,
              aspectName: matched ? matched.name : "",
              orbDeg: matched ? matched.orb : null,
              liveDeltaDeg: liveDelta,
              tone: matched?.tone || activeDemo.lastSpec.tone || "flow",
            };
          }
        }
        activeDemo.lastSpec = {
          ...activeDemo.lastSpec,
          ...(changedA ? { lonADeg: nextLonA, vecAJ2000: liveBodyA.j2000Vec || activeDemo.lastSpec.vecAJ2000 || null } : {}),
          ...(changedB ? { lonBDeg: nextLonB, vecBJ2000: liveBodyB.j2000Vec || activeDemo.lastSpec.vecBJ2000 || null } : {}),
          ...liveAspectPatch,
          isRetrograde: nextRxB,
          isRetrogradeA: nextRxA,
          keepElapsed: true,
        };
        engine.setSkyDemo?.(activeDemo.lastSpec);
      }
    }

    if (timeReadout && readoutText) {
      timeReadout.textContent = readoutText;
    }
    if (compassState.active) {
      syncCompassUi({ refreshGrid: false, clockText: readoutText || "" });
    }

    const nowUiMs = performance.now();
    const allLiveBodiesForTick = getAllLivePlanets(skyState);
    const visMask = allLiveBodiesForTick.map((p) => (p.visible ? "1" : "0")).join("");
    const visChanged = visMask !== lastPlaybackVisMask;
    if (!scrubbing || visChanged || (nowUiMs - lastPlaybackUiSyncMs >= 360)) {
      lastPlaybackVisMask = visMask;
      lastPlaybackUiSyncMs = nowUiMs;
      const anyLiveRetrograde = Boolean(allLiveBodiesForTick.some((p) => p.isRetrograde));
      stearnsMargins.updateSky({
        catalogs,
        skyState,
        natalChart,
        dailyBrief: currentDailyBrief,
        mode: activeMode,
        selectedEntityIndices: Array.from(selectedSkyKeyEntities),
        birthDateStr: birthProfile.dateStr,
        birthTimeStr: birthProfile.timeStr || "",
        birthTimeUnknown: Boolean(birthProfile.timeUnknown),
        birthLocationLabel: birthProfile.label || birthProfile.locationName,
        birthFirstName: birthProfile.firstName || "",
        isSampleBirthProfile: Boolean(isSampleBirthProfile && !isBenchmarkMode),
        isPlaybackTick: Boolean(scrubbing || isPlaying),
        timelineSpan,
        outlookAlerts: lastOutlookAlerts,
        clockText: readoutText || "",
      });
      desktopInstruments?.syncSkyContext?.({
        mode: activeMode === "birth" ? "birth" : "local",
        dateTimeLabel: readoutText || "",
        clockText: readoutText || "",
        locationLabel: localProfile.label || localProfile.locationName || "",
        birthLabel: formatBirthContextLabel(birthProfile, { includeTime: true }),
        timeUnknown: Boolean(birthProfile?.timeUnknown),
        showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
        showNatalGold: showMyAspectsOnSky && showGoldMarkers,
        showAspects: showMyAspectsOnSky && showAspectBeams,
        hasRetrograde: anyLiveRetrograde,
      });
      const liveMoonForMobile = allLiveBodiesForTick.find((p) => p.name === "Moon") || null;
      const liveMoonSignForMobile = liveMoonForMobile ? (signForLonDeg(liveMoonForMobile.eclLonDeg)?.name || "") : "";
      mobileInstruments?.syncSkyContext?.({
        mode: activeMode === "birth" ? "birth" : "local",
        dateTimeLabel: readoutText || "",
        locationLabel: activeMode === "birth"
          ? (birthProfile.label || birthProfile.locationName || "Birth Sky")
          : (localProfile.label || localProfile.locationName || "Local Horizon"),
        birthLabel: formatBirthContextLabel(birthProfile, { includeTime: false }),
        isSampleBirth: Boolean(isSampleBirthProfile),
        timeUnknown: Boolean(birthProfile?.timeUnknown),
        moon: liveMoonForMobile,
        moonSign: liveMoonSignForMobile,
        hasRetrograde: anyLiveRetrograde,
      });
      if (atlasStack.length > 0 && (!(scrubbing || isPlaying) || visChanged)) {
        syncAllStackViews({ preserveReadingContext: true });
      } else {
        syncTargetStatusBanner();
        if (constellationInspector.isOpen() && (!scrubbing || visChanged)) {
          constellationInspector.refresh();
        }
      }
      if (!skipTruthBusDispatch) {
        stateBus.dispatch(ACTION_TYPES.SET_OBSERVATION, {
          observationDate: getCurrentObservationIso(),
          skyState,
          truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
        });
      }
    }

    syncFsFloatingClock(readoutText);
    if (readoutText !== lastReadoutText) {
      lastReadoutText = readoutText;
      timeReadout.textContent = readoutText;
      syncSkyLiveClock(readoutText);
      mobileInstruments?.syncSkyContext?.({
        dateTimeLabel: readoutText || "",
      });
      const mCap = document.getElementById("mobile-sky-caption");
      if (mCap) {
        const rawLoc = activeMode === "birth" ? (birthProfile.label || birthProfile.locationName) : (localProfile.label || localProfile.locationName);
        const shortLoc = String(rawLoc || "Maui").split(",")[0].trim();
        const shortReadout = String(readoutText || "")
          .replace(/,\s*\d{4}/, "")
          .replace(/\s+[A-Z]{2,4}$/, "")
          .replace(/\s*\u00b7\s*/, ", ")
          .replace(/\s*AM/i, "a")
          .replace(/\s*PM/i, "p");
        mCap.textContent = `${shortLoc} \u00b7 ${shortReadout}`;
      }
    }
    syncVernierNeedle(offsetVal);
    if (!isScrubbing && (Number.isNaN(lastScrubberVal) || Math.abs(offsetVal - lastScrubberVal) >= 0.25)) {
      lastScrubberVal = offsetVal;
      timeScrubber.value = String(offsetVal);
    }

    // NEVER run DOM focus chip / margin rebuilds during 60fps playback ticks!
    if (!scrubbing && engine.focus.isActive() && activeFilter !== "planets") {
      syncFocusUI(false);
    }
    return skyState;
  }

  function setMode(nextMode, { immediate = false, autoFocusNatal = false, openZoom = false, bypassGate = false } = {}) {
    if (nextMode === "outlook" && !bypassGate && !requirePaidFeature("full_time_travel")) {
      return false;
    }
    if (nextMode === "birth" && requiresBirthAccountGate({ bypassGate, intent: "birth_mode" })) {
      heavensMembershipVeils?.openBirthGate?.({ intent: "birth_mode" });
      return false;
    }
    const prevMode = activeMode;
    activeMode = nextMode;
    if (nextMode === "birth" && prevMode !== "birth") {
      trackHeavensEvent("heavens_birth_sky_opened", {
        is_sample: Boolean(isSampleBirthProfile),
        bypass_gate: Boolean(bypassGate),
        from_mode: prevMode,
      }, { funnelStep: "heavens_birth_sky_opened" });
      if (
        !bypassGate &&
        !isBenchmarkMode &&
        !isStudioRender &&
        isSampleBirthProfile &&
        loadSavedBirthCharts().length === 0 &&
        onboardingController?.openBirthSetup &&
        !onboardingController?.isOpen?.()
      ) {
        onboardingController.openBirthSetup({
          replayTour: false,
          prefillSaved: false,
          mode: "first",
        });
      }
    }
    for (const [m, btn] of Object.entries(topModeBtns)) {
      const active = m === nextMode;
      btn?.classList.toggle("is-active", active);
      btn?.setAttribute("aria-selected", String(active));
    }
    for (const mBtn of mobileModeBtns) {
      const active = mBtn.dataset.mobileMode === nextMode;
      mBtn.classList.toggle("is-active", active);
      mBtn.setAttribute("aria-selected", String(active));
    }

    if (birthQuickRibbon) birthQuickRibbon.hidden = nextMode !== "birth" || isMobileViewport();
    syncTopLocationLabel();
    calendarJournalController?.syncObserverChange?.();
    if (menuModeTag) {
      menuModeTag.textContent = nextMode === "local"
        ? "Today"
        : (nextMode === "birth" ? UI_LEXICON.modes.birth.short : UI_LEXICON.modes.outlook.short);
    }

    // Clear stale sky demo, focus stack, spin animation & reading context when switching between Tonight & Birth Sky
    // so Tonight's host constellations, retrogrades, or transits NEVER hallucinate onto Birth Sky!
    if (prevMode !== nextMode) {
      skySpinAnim = null;
      engine.setSelectionReticle?.(null);
      engine.setHorizonPull?.(null);
      if (activeDemo && !isGuidedTourOpen) {
        clearSkyDemo({ preservePersonalOverlay: false });
      }
      if (compassState.active) {
        // Keep Brass Compass cleanly dismissed on Tonight <-> Birth mode switch so UI & WebGL stay 1:1!
        setCompassMeasureActive(false, { silent: true });
      }
      selectedSkyKeyEntities.clear();
      stearnsMargins.setSelectedSymbols?.([]);
      atlasStack = [];
      inspectedEntityIndex = null;
      activeFilter = "none";
      preFocusNatalInLocal = false;
      syncPrefocusButton();
      syncQuickFilterButtons();
      engine.focus.clear();
      stearnsMargins.clearReadingContext?.();
    }

    if (nextMode === "birth") {
      stearnsMargins.setTransitsExpanded(false);
      if (!isGuidedTourOpen) engine.clearSkyDemo?.();
      if (!isMobileViewport() && !isFullScreenMode && !isGuidedTourOpen) {
        engine.setStageShiftY(0.012, { immediate: true });
      }
      syncBirthRibbonText();
      if (prevMode !== "birth" || !currentSkyState) {
        timelineSpan = "6h";
        syncTimelineSpanButtons();
        targetOffset = 0;
      }
      syncScrubberBounds();
      applySkyAtContinuousOffset(targetOffset, false, true);
      if (autoFocusNatal) {
        const ids = getBirthBigThreeFocusIds();
        if (ids.length) {
          activeFilter = "natal";
          syncQuickFilterButtons();
          replaceAtlasStack(ids, ids[0]);
        }
      }
    } else if (nextMode === "outlook") {
      renderOutlookAlerts();
      if (timelineSpan !== "7d" && timelineSpan !== "30d") {
        timelineSpan = "7d";
        syncTimelineSpanButtons();
      }
      // Preserve live running time & playback state smoothly — NEVER freeze or slam clock back to 0!
      if (prevMode !== "outlook" || !currentSkyState) {
        const maxDays = OUTLOOK_RANGES[outlookRangeId].days;
        if (isMultiDayMode()) {
          targetOffset = lastMultiDayOffset > 0
            ? Math.max(0, Math.min(maxDays, lastMultiDayOffset))
            : Math.max(0, Math.min(maxDays, Math.max(0, lastLocalMinuteOfDay) / 1440.0));
        } else {
          targetOffset = Math.max(0, Math.min(1440, Math.max(0, lastLocalMinuteOfDay)));
        }
      }
      syncScrubberBounds();
      applySkyAtContinuousOffset(targetOffset, false, true);
      if (openZoom) {
        if (document.body.classList.contains("has-stearns-margins")) {
          // Open Transits & Retrogrades inline in the right gutter — ZERO shrouding blur modal on desktop!
          stearnsMargins.setTransitsExpanded(true);
          rightScrollHost?.scrollTo({ top: 0, behavior: "smooth" });
        } else if (isMobileBroadsheet() && stTransitsPlateEl) {
          setMobileActiveTab("now");
        } else {
          openZoomPlate("outlook");
        }
      }
    } else {
      stearnsMargins.setTransitsExpanded(false);
      if (!isMobileViewport() && !isFullScreenMode && !isGuidedTourOpen) {
        engine.setStageShiftY(0, { immediate: true });
      }
      if (prevMode === "birth" && timelineSpan === "6h") {
        timelineSpan = "24h";
        local6hAnchorMin = null;
        syncTimelineSpanButtons();
      }
      if (!isMultiDayMode()) engine.setTransitTrails([]);
      if (prevMode !== "local" || !currentSkyState) {
        targetOffset = isMultiDayMode() ? lastMultiDayOffset : lastLocalMinuteOfDay;
      }
      syncScrubberBounds();
      applySkyAtContinuousOffset(targetOffset, false, true);
      if ((autoFocusNatal || preFocusNatalInLocal) && !skySight?.isActive?.()) {
        preFocusNatalInLocal = true;
        syncPrefocusButton();
        const ids = getVisibleNatalFocusIds();
        if (ids.length) {
          activeFilter = "natal";
          syncQuickFilterButtons();
          replaceAtlasStack(ids, ids[0]);
        }
      }
      if (showMyAspectsOnSky && !activeDemo && !isGuidedTourOpen && !skySight?.isActive?.()) {
        applyAmbientPersonalAspects();
      }
    }
    document.body.classList.toggle("is-birth-mode", nextMode === "birth");
    if (!isGuidedTourOpen) {
      const liveOn = nextMode === "birth" ? Boolean(showCyanMarkers) : Boolean(showMyAspectsOnSky && showCyanMarkers);
      engine.setPlanetsSuppressed?.(!liveOn);
    }
    // If Focus veil is active and no explicit stack took over, re-focus visible planets of the NEW mode!
    if (skyVeilMode === "focus" && atlasStack.length === 0 && !activeDemo) {
      const visIds = (currentSkyState?.planets || [])
        .filter((p) => p?.visible && (p.name !== "Sun" || currentSkyState.showSun) && Number.isInteger(p.entityIndex))
        .map((p) => p.entityIndex);
      if (visIds.length > 0) engine.focus.selectMany(visIds);
    }
    if (prevMode !== nextMode) {
      syncAllStackViews();
    }
    if (prevMode !== nextMode && activeFsPanel && fsFloatingTitleEl) {
      const titles = {
        reading: nextMode === "birth"
          ? "BIRTH SKY"
          : (stearnsMargins?.getReadingMode?.() === "global" ? "SKY WEATHER" : "DAILY READING"),
        chart: "NATAL CHART",
        ephemeris: "SKY KEY",
        place: "PLACE & VIEW",
      };
      fsFloatingTitleEl.textContent = titles[activeFsPanel] || "FOLIO";
      if (activeFsPanel === "reading") stearnsMargins.renderReadingInsert?.();
      else if (activeFsPanel === "chart") stearnsMargins.renderNatalFolio?.();
      else if (activeFsPanel === "ephemeris") stearnsMargins.renderEphemerisGrid?.();
    }
    if (prevMode !== nextMode && activeMobileSheet) {
      if (activeMobileSheet === "reading" && mobileSheetTitleEl) {
        mobileSheetTitleEl.textContent = nextMode === "birth" ? "BIRTH SKY" : "DAILY READING";
      } else if (activeMobileSheet === "aspects" && mobileAspectsPaneEl) {
        stearnsMargins.renderMobileAspectsPane?.(mobileAspectsPaneEl);
      }
    }
    syncMyAspectsButtons();
    syncAppViewButtons();
    syncFullScreenHud();
    dispatchTarotSurfaceSync();
    stateBus.dispatch(ACTION_TYPES.SET_MODE, {
      activeMode: nextMode,
      truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    });
    if (prevMode !== nextMode) {
      wheelRingMode = nextMode === "birth" ? "natal" : "biwheel";
    }
    syncNatalWheel?.({ force: true });

    if (immediate) engine.snapLabelMotion();
  }

  setMode(activeMode, { immediate: true, bypassGate: true });
  applyTarotIntroChrome();
  if (!isTarotIntro) {
    if (appView === "tarot") {
      engine.setLayoutMode("plate");
      syncFrameButtons("plate");
      engine.setStageShiftY(0);
    } else {
      engine.setLayoutMode("stage");
      syncFrameButtons("stage");
    }
    if (appView === "relief3d") {
      engine.setCameraMode("macro3q", { immediate: true });
      currentView = "macro3q";
    }
    // Default explorer into our clean Full-Screen Instrument UI on desktop & mobile!
    if (!cleanMode && !isBenchmarkMode && params.get("layout") !== "margins") {
      setFullScreenMode(true, { requestBrowserFs: false, silent: true });
      if (appView === "tarot") {
        engine.setFullScreenFraming(false);
      }
    }
  } else {
    engine.setLayoutMode("plate");
    syncFrameButtons("plate");
  }
  syncMarginBounds();

  // Preset & Frame & View Sync
  const topThemeDropdownEl = document.getElementById("top-theme-dropdown");
  const btnTopThemePicker = document.getElementById("btn-top-theme-picker");
  const topThemeMenuEl = document.getElementById("top-theme-menu");
  const topThemeActiveSealEl = document.getElementById("top-theme-active-seal");
  const topThemeActiveNameEl = document.getElementById("top-theme-active-name");
  const btnMobileThemePicker = document.getElementById("btn-mobile-theme-picker");
  const mobileThemeMenuEl = document.getElementById("mobile-theme-menu");
  const mobileThemeSealEl = document.getElementById("mobile-theme-current-seal");
  const mobileThemeLabelEl = document.getElementById("mobile-theme-current-label");

  const THEME_DISPLAY_META = {
    ASA_SMITH_1850: { name: "Archival", fullLabel: "Archival", seal: "theme-seal--archival" },
    AHSOKA_HOLO: { name: "Indigo", fullLabel: "Indigo Holo", seal: "theme-seal--indigo" },
    GILDED_OBSIDIAN: { name: "Gilded", fullLabel: "Gilded Obsidian", seal: "theme-seal--obsidian" },
    ROSE_AMETHYST: { name: "Rose", fullLabel: "Rose Amethyst", seal: "theme-seal--rose" },
    DUNE_TAROT: { name: "Dune", fullLabel: "Dune Tarot", seal: "theme-seal--dune" },
    CELESTIAL_EMERALD: { name: "Emerald", fullLabel: "Celestial Emerald", seal: "theme-seal--emerald" },
    COSMIC_ROSE: { name: "Cosmic Rose", fullLabel: "Cosmic Rose", seal: "theme-seal--cosmic-rose" },
    COSMIC_EMERALD: { name: "Cosmic Em.", fullLabel: "Cosmic Emerald", seal: "theme-seal--cosmic-emerald" },
    CELESTIAL_SKY: { name: "Sky", fullLabel: "Celestial Sky", seal: "theme-seal--sky" },
    ARCHIVAL_SUN: { name: "Sun", fullLabel: "Archival Sun", seal: "theme-seal--sun" },
  };

  function setTopThemeMenuOpen(open) {
    const next = Boolean(open);
    if (next) {
      calendarJournalController?.closeDesktop?.({ silent: true });
    }
    if (topThemeMenuEl && btnTopThemePicker) {
      topThemeMenuEl.hidden = !next;
      btnTopThemePicker.setAttribute("aria-expanded", String(next));
    }
  }

  function setMobileThemeMenuOpen(open) {
    const next = Boolean(open);
    if (mobileThemeMenuEl && btnMobileThemePicker) {
      mobileThemeMenuEl.hidden = !next;
      btnMobileThemePicker.setAttribute("aria-expanded", String(next));
    }
  }

  btnTopThemePicker?.addEventListener("click", (e) => {
    e.stopPropagation();
    setTopThemeMenuOpen(topThemeMenuEl?.hidden);
  });

  btnMobileThemePicker?.addEventListener("click", (e) => {
    e.stopPropagation();
    setMobileThemeMenuOpen(mobileThemeMenuEl?.hidden);
  });

  document.addEventListener("pointerdown", (e) => {
    if (topThemeMenuEl && !topThemeMenuEl.hidden && !e.target?.closest?.("#top-theme-dropdown")) {
      setTopThemeMenuOpen(false);
    }
    if (mobileThemeMenuEl && !mobileThemeMenuEl.hidden && !e.target?.closest?.("#mobile-theme-dropdown")) {
      setMobileThemeMenuOpen(false);
    }
  });

  function applyThemeAtmosphereClasses(presetId) {
    document.body.classList.toggle("is-archival", presetId === "ASA_SMITH_1850");
    document.body.classList.toggle("is-gilded", presetId === "GILDED_OBSIDIAN");
    document.body.classList.toggle("is-ahsoka", presetId === "AHSOKA_HOLO");
    document.body.classList.toggle("is-rose", presetId === "ROSE_AMETHYST" || presetId === "COSMIC_ROSE");
    document.body.classList.toggle("is-cosmic-rose", presetId === "COSMIC_ROSE");
    document.body.classList.toggle("is-dune", presetId === "DUNE_TAROT");
    document.body.classList.toggle("is-emerald", presetId === "CELESTIAL_EMERALD" || presetId === "COSMIC_EMERALD");
    document.body.classList.toggle("is-cosmic-emerald", presetId === "COSMIC_EMERALD");
    document.body.classList.toggle("is-sky", presetId === "CELESTIAL_SKY");
    document.body.classList.toggle("is-sun", presetId === "ARCHIVAL_SUN");
    constellationInspector.setPreset(presetId);
    stearnsMargins.setPreset(presetId);
    dispatchTarotSurfaceSync();
  }

  function syncPresetButtons(presetId) {
    activePresetId = presetId;
    applyThemeAtmosphereClasses(presetId);
    const map = [
      [btnArchival, "ASA_SMITH_1850"],
      [btnGilded, "GILDED_OBSIDIAN"],
      [btnAhsoka, "AHSOKA_HOLO"],
      [btnRose, "ROSE_AMETHYST"],
      [btnDune, "DUNE_TAROT"],
      [btnEmerald, "CELESTIAL_EMERALD"],
      [btnSky, "CELESTIAL_SKY"],
      [btnSun, "ARCHIVAL_SUN"],
      [document.getElementById("btn-cosmic-rose"), "COSMIC_ROSE"],
      [document.getElementById("btn-cosmic-emerald"), "COSMIC_EMERALD"],
    ];
    for (const [btn, id] of map) {
      const on = presetId === id;
      btn?.classList.toggle("is-active", on);
      btn?.setAttribute("aria-pressed", String(on));
    }
    for (const qBtn of quickPresetBtns) {
      const on = qBtn.dataset.quickPreset === presetId;
      qBtn.classList.toggle("is-active", on);
      qBtn.setAttribute("aria-pressed", String(on));
    }
    const meta = THEME_DISPLAY_META[presetId] || THEME_DISPLAY_META.ASA_SMITH_1850;
    if (topThemeActiveNameEl) topThemeActiveNameEl.textContent = meta.name;
    if (topThemeActiveSealEl) topThemeActiveSealEl.className = `theme-seal ${meta.seal}`;
    if (mobileThemeLabelEl) mobileThemeLabelEl.textContent = meta.name;
    if (mobileThemeSealEl) mobileThemeSealEl.className = `theme-seal ${meta.seal}`;
    setTopThemeMenuOpen(false);
    setMobileThemeMenuOpen(false);
    syncPrintStudioUi?.();
  }
  syncPresetButtons(initialPreset);

  function syncFrameButtons(mode) {
    const isPlate = mode === "plate";
    btnFramePlate?.classList.toggle("is-active", isPlate);
    btnFramePlate?.setAttribute("aria-pressed", String(isPlate));
    btnFrameStage?.classList.toggle("is-active", !isPlate);
    btnFrameStage?.setAttribute("aria-pressed", String(!isPlate));
  }
  syncFrameButtons(initialFrame);

  if (initialView === "macro3q") {
    engine.setCameraMode("macro3q", { immediate: true });
    btnZenith?.classList.remove("is-active");
    btnZenith?.setAttribute("aria-pressed", "false");
    btnMacro3q?.classList.add("is-active");
    btnMacro3q?.setAttribute("aria-pressed", "true");
  }
  if (isolateParam) {
    const ids = isolateParam
      .split(",")
      .map((t) => resolveEntityIdToken(t, catalogs))
      .filter((x) => x != null);
    if (ids.length) {
      replaceAtlasStack(ids, ids[0]);
      engine.snapFocus();
      engine.snapLabelMotion();
    }
  }
  syncFocusUI(true);

  if (params.has("zoom")) {
    engine.setZoom(Number(params.get("zoom")));
    clampZenithPanForZoom();
  }
  if (params.has("panX") || params.has("panY")) {
    engine.setPan(Number(params.get("panX") || 0), Number(params.get("panY") || 0));
  }

  // 6. Warm shaders, sync mobile broadsheet & non-overlapping Stearns margins, render first frame, lift veil
  await engine.warmShaders();
  syncMarginBounds();
  engine.resize();
  engine.renderOnce(0);
  const bootMs = Number((performance.now() - tBoot0).toFixed(1));

  // Keep WebGL canvas 1:1 locked to `.poster-viewport-slot` across orientation / crown changes
  if (typeof ResizeObserver === "function" && posterSlotEl) {
    const slotResizeObserver = new ResizeObserver(() => {
      engine.resize();
      if (isMobileBroadsheet()) {
        stearnsMargins.renderClusterInset?.();
      }
    });
    slotResizeObserver.observe(posterSlotEl);
  }

  const isInstantBoot = cleanMode || isBenchmarkMode || isStudioRender ||
    ["1", "true", "yes"].includes(String(params.get("tour") || "").trim().toLowerCase()) ||
    ["1", "true", "yes"].includes(String(params.get("onboarding") || "").trim().toLowerCase());
  const minSplashMs = isInstantBoot ? 0 : 950;
  const splashHoldMs = Math.max(0, minSplashMs - (performance.now() - tBoot0));
  const dismissLoadingVeil = () => {
    if (!loadingVeil) return;
    loadingVeil.classList.add("is-hidden");
    setTimeout(() => loadingVeil.remove(), isInstantBoot ? 0 : 760);
  };
  if (splashHoldMs > 0) {
    setTimeout(dismissLoadingVeil, splashHoldMs);
  } else {
    dismissLoadingVeil();
  }

  if (!isTarotIntro && !cleanMode && !isBenchmarkMode && !isStudioRender) {
    const reportDirectSky = () => {
      trackHeavensEvent("heavens_entered_sky", {
        target_view: appView,
        sky_mode: activeMode,
        preset: activePresetId,
        entry_source: "direct_sky",
        boot_ms: bootMs,
      }, { funnelStep: "heavens_entered_sky" });
    };
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(reportDirectSky, { timeout: 1500 });
    } else {
      setTimeout(reportDirectSky, 600);
    }
  }

  // Start gentle continuous looping playback by default (unless ?clean=1, ?benchmark=1, or ?play=0)
  // Playback stays locked & continuously looping unless user explicitly pauses or presses Space!
  if (!cleanMode && !isBenchmarkMode && params.get("play") !== "0") {
    setPlaying(true);
  }

  // ---------------------------------------------------------------------------
  // Main-Page & Drawer Live Search w/ Keyboard ArrowDown/ArrowUp/Enter Nav!
  // ---------------------------------------------------------------------------
  function attachSkySearch(inputEl, resultsEl) {
    if (!inputEl || !resultsEl) return;
    let matchesList = [];
    let highlightIdx = -1;

    function commitItem(item) {
      if (!item) return;
      selectCanonicalTarget(item.entityIndex, { toggle: false, openDetails: true });
      if (isMobileBroadsheet() && mobileActiveTab !== "now") {
        setMobileActiveTab("now");
      }
      inputEl.value = "";
      resultsEl.hidden = true;
      matchesList = [];
      highlightIdx = -1;
      closeZoomPlate();
      if (isDrawerMode()) setMenuOpen(false);
    }

    function syncHighlight() {
      const rows = resultsEl.querySelectorAll(".loc-result-row");
      rows.forEach((r, idx) => r.classList.toggle("is-highlighted", idx === highlightIdx));
    }

    function renderResults(query) {
      const q = String(query || "").trim().toLowerCase();
      highlightIdx = -1;
      if (!q) {
        matchesList = [];
        resultsEl.hidden = true;
        resultsEl.textContent = "";
        return;
      }

      const matches = [];
      for (const item of searchIndex) {
        const idx = item.searchKey.indexOf(q);
        if (idx === -1) continue;
        const prefixBonus = idx === 0 ? 0 : 10;
        const kindBonus = item.kind === "planet" ? 0 : (item.kind === "constellation" ? 1 : (item.kind === "star" ? 2 : 3));
        matches.push({ item, score: prefixBonus + kindBonus });
      }
      matches.sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label));
      matchesList = matches.slice(0, 10).map((m) => m.item);

      resultsEl.textContent = "";
      if (matchesList.length === 0) {
        resultsEl.hidden = false;
        const empty = document.createElement("div");
        empty.className = "loc-result-empty";
        empty.textContent = "No matching constellations, planets, or stars.";
        resultsEl.appendChild(empty);
        return;
      }

      for (const item of matchesList) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "loc-result-row";
        const mainSpan = document.createElement("span");
        mainSpan.className = "loc-result-main";
        if (item.bodyKey) {
          mainSpan.innerHTML = `${svgBodyGlyph(item.bodyKey, { size: 15, glowing: item.bodyKey === "Sun" || item.bodyKey === "Moon" })} <span>${item.label}</span>`;
        } else {
          mainSpan.textContent = item.label;
        }
        const metaSpan = document.createElement("span");
        metaSpan.className = "loc-result-coords";
        metaSpan.textContent = item.meta;
        btn.appendChild(mainSpan);
        btn.appendChild(metaSpan);
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          commitItem(item);
        });
        resultsEl.appendChild(btn);
      }
      resultsEl.hidden = false;
    }

    inputEl.addEventListener("input", () => renderResults(inputEl.value));
    inputEl.addEventListener("blur", () => setTimeout(() => { resultsEl.hidden = true; }, 160));
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && matchesList.length > 0) {
        e.preventDefault();
        highlightIdx = (highlightIdx + 1) % matchesList.length;
        syncHighlight();
      } else if (e.key === "ArrowUp" && matchesList.length > 0) {
        e.preventDefault();
        highlightIdx = (highlightIdx - 1 + matchesList.length) % matchesList.length;
        syncHighlight();
      } else if (e.key === "Enter" && matchesList.length > 0) {
        e.preventDefault();
        const target = matchesList[highlightIdx >= 0 ? highlightIdx : 0];
        commitItem(target);
      } else if (e.key === "Escape") {
        resultsEl.hidden = true;
        inputEl.blur();
      }
    });
  }

  attachSkySearch(skySearchInput, searchResultsEl);
  attachSkySearch(drawerSkySearchInput, drawerSearchResultsEl);
  attachSkySearch(mobileSkySearchInput, mobileSearchResultsEl);
  mobileSkySearchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setMobileSearchOpen(false);
  });
  mobileSearchResultsEl?.addEventListener("pointerdown", () => {
    setTimeout(() => setMobileSearchOpen(false), 60);
  });

  // ---------------------------------------------------------------------------
  // Quick Focus Filters & Birth / Tonight Action Buttons
  // ---------------------------------------------------------------------------
  function selectPlanetsOnly() {
    if (activeFilter === "planets") {
      clearAllIsolation();
      return;
    }
    preFocusNatalInLocal = false;
    syncPrefocusButton();
    activeFilter = "planets";
    syncQuickFilterButtons();
    if (heavensEntitlements.hasFeature("all_veils")) {
      setSkyVeilMode("planets", { bypassGate: true });
    }
    const visiblePlanets = getAllLivePlanets(currentSkyState)
      .filter((p) => p.visible && (p.name !== "Sun" || currentSkyState.showSun))
      .map((p) => p.entityIndex);
    const ids = visiblePlanets.length > 0
      ? visiblePlanets
      : (activeMode === "birth" ? [ENTITY_SLOTS.PLANET_IDS.Sun, ...ALL_PLANET_IDS] : [...ALL_PLANET_IDS]);
    replaceAtlasStack(ids, ids[0]);
  }

  function selectRetrogradeOnly({ preserveReadingContext = false } = {}) {
    if (activeFilter === "retrograde") {
      clearAllIsolation();
      return;
    }
    const allRx = getAllLivePlanets(currentSkyState).filter((p) => p.isRetrograde);
    const visibleRx = allRx.filter((p) => p.visible);
    const chosen = visibleRx.length > 0 ? visibleRx : allRx;
    if (chosen.length === 0) {
      if (!preserveReadingContext) clearAllIsolation();
      return;
    }
    preFocusNatalInLocal = false;
    syncPrefocusButton();
    activeFilter = "retrograde";
    syncQuickFilterButtons();
    const ids = chosen.map((p) => p.entityIndex);
    replaceAtlasStack(ids, ids[0], { preserveReadingContext });
  }

  function selectTodaysNatal() {
    if (activeFilter === "natal") {
      clearAllIsolation();
      return;
    }
    activeFilter = "natal";
    preFocusNatalInLocal = activeMode === "local";
    syncPrefocusButton();
    syncQuickFilterButtons();
    const ids = activeMode === "birth" ? getBirthBigThreeFocusIds() : getVisibleNatalFocusIds();
    replaceAtlasStack(ids, ids[0]);
  }

  function playSixHoursFromBirth() {
    setPlacePopoverOpen(false);
    closeMobileSheet({ silent: true });
    closeZoomPlate();
    setMode("birth", { immediate: true, autoFocusNatal: true });
    targetOffset = 0;
    renderedOffset = 0;
    syncScrubberBounds();
    applySkyAtContinuousOffset(0, false, true);
    setPlaying(true);
    if (isDrawerMode()) setMenuOpen(false);
  }

  btnPlanetsOnly?.addEventListener("click", () => { selectPlanetsOnly(); setPlacePopoverOpen(false); });
  btnRxOnly?.addEventListener("click", () => { selectRetrogradeOnly(); setPlacePopoverOpen(false); });
  btnNatalToday?.addEventListener("click", () => { selectTodaysNatal(); setPlacePopoverOpen(false); });
  btnShowAll?.addEventListener("click", () => { clearAllIsolation(); setPlacePopoverOpen(false); });
  btnAtlasClear?.addEventListener("click", () => collapseFocusedItem());
  focusClear?.addEventListener("click", clearAllIsolation);

  function togglePrefocusNatal() {
    preFocusNatalInLocal = !preFocusNatalInLocal;
    syncPrefocusButton();
    if (preFocusNatalInLocal) {
      if (activeMode !== "local") setMode("local", { immediate: true, autoFocusNatal: true });
      else {
        const ids = getVisibleNatalFocusIds();
        if (ids.length) {
          activeFilter = "natal";
          syncQuickFilterButtons();
          replaceAtlasStack(ids, ids[0]);
        }
      }
      closeZoomPlate();
      setPlacePopoverOpen(false);
    } else {
      clearAllIsolation();
    }
  }
  btnPrefocusNatal?.addEventListener("click", togglePrefocusNatal);
  btnMiniPrefocusNatal?.addEventListener("click", togglePrefocusNatal);

  // `▶ Birth +6h` actually starts Birth Chart + 6-hour playback cleanly!
  btnSwitchBirthQuick?.addEventListener("click", playSixHoursFromBirth);
  btnPlayBirth6h?.addEventListener("click", playSixHoursFromBirth);
  btnMiniBirth6h?.addEventListener("click", playSixHoursFromBirth);
  btnRibbonPlay6h?.addEventListener("click", playSixHoursFromBirth);
  btnMobileChronoBirth6h?.addEventListener("click", playSixHoursFromBirth);

  btnBirthBig3?.addEventListener("click", () => {
    closeZoomPlate();
    if (activeMode !== "birth") {
      setMode("birth", { immediate: true, autoFocusNatal: true });
    } else {
      const ids = getBirthBigThreeFocusIds();
      if (ids.length) {
        activeFilter = "natal";
        syncQuickFilterButtons();
        replaceAtlasStack(ids, ids[0]);
      }
    }
  });

  function switchBirthToTonightWithNatal() {
    closeZoomPlate();
    // Preserve continuous looping playback seamlessly when switching back to Today's Sky!
    setMode("local", { immediate: true, autoFocusNatal: true });
    if (isDrawerMode()) setMenuOpen(false);
  }
  btnBirthToTonight?.addEventListener("click", switchBirthToTonightWithNatal);
  btnRibbonTonight?.addEventListener("click", switchBirthToTonightWithNatal);

  btnTriadRight?.addEventListener("click", () => {
    const ids = activeMode === "birth" ? getBirthBigThreeFocusIds() : getVisibleNatalFocusIds();
    if (ids.length) {
      activeFilter = "natal";
      syncQuickFilterButtons();
      replaceAtlasStack(ids, ids[0]);
      closeZoomPlate();
      if (isDrawerMode()) setMenuOpen(false);
    }
  });

  for (const [m, btn] of Object.entries(topModeBtns)) {
    btn?.addEventListener("click", () => setMode(m, { openZoom: m === "outlook" }));
  }
  for (const mBtn of mobileModeBtns) {
    mBtn.addEventListener("click", () => {
      const m = mBtn.dataset.mobileMode || "local";
      setMode(m, { openZoom: m === "outlook" });
    });
  }

  for (const rBtn of rangeBtns) {
    rBtn.addEventListener("click", () => {
      const nextRange = rBtn.dataset.range || "weekly";
      if (nextRange !== "daily" && !requirePaidFeature("full_time_travel")) {
        return;
      }
      outlookRangeId = nextRange;
      for (const b of rangeBtns) b.classList.toggle("is-active", b.dataset.range === outlookRangeId);
      const mappedSpan = nextRange === "daily" ? "24h" : (nextRange === "weekly" ? "7d" : "30d");
      setTimelineSpan(mappedSpan);
      if (nextRange === "yearly") {
        // Keep yearly alert scan while timeline runs smoothly
        renderOutlookAlerts();
      }
    });
  }

  function syncDuneShowingRibbon() {
    if (isStudioRender) {
      const duneBar = document.getElementById("dune-showing-bar");
      if (duneBar) duneBar.hidden = true;
      return;
    }
    if (!duneShowingSummaryEl || !btnDuneShowingOpen) return;
    if (activeDuneShowing) {
      const when = formatDuneShowtimePill(
        activeDuneShowing.dateStr,
        activeDuneShowing.timeStr,
        activeDuneShowing.tzLabel
      );
      duneShowingSummaryEl.textContent = "";
      const strong = document.createElement("strong");
      strong.textContent = `${activeDuneShowing.theaterName.toUpperCase()}`;
      duneShowingSummaryEl.appendChild(strong);
      duneShowingSummaryEl.appendChild(document.createTextNode(` \u00b7 ${when} \u00b7 Arrakis orbits Canopus (\u03b1 Carinae)`));
      btnDuneShowingOpen.textContent = "Edit Showing";
    } else {
      duneShowingSummaryEl.textContent = "";
      const strong = document.createElement("strong");
      strong.textContent = "Dune Tarot";
      duneShowingSummaryEl.appendChild(strong);
      duneShowingSummaryEl.appendChild(document.createTextNode(" \u00b7 Set theater & showtime \u00b7 Canopus (\u03b1 Carinae) = Arrakis"));
      btnDuneShowingOpen.textContent = "Set Showing";
    }
  }

  function applyDuneShowing(showing) {
    if (!showing) return;
    activeDuneShowing = showing;
    const tParts = String(showing.timeStr || "19:00:00").split(":").map(Number);
    const hh = Number.isFinite(tParts[0]) ? tParts[0] : 19;
    const mm = Number.isFinite(tParts[1]) ? tParts[1] : 0;
    const minOfDay = hh * 60 + mm;
    const exactTimeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;

    localProfile = {
      ...localProfile,
      label: `${showing.theaterName} (${showing.cityLabel})`,
      locationName: showing.locationLine || `${showing.theaterName.toUpperCase()} \u00b7 ${showing.cityLabel.toUpperCase()}`,
      titleLocation: showing.theaterName.toUpperCase().slice(0, 26),
      latDeg: showing.latDeg,
      lonDeg: showing.lonDeg,
      ianaTz: showing.ianaTz || null,
      dateStr: showing.dateStr,
      timeStr: isBenchmarkMode ? exactTimeStr : "00:00:00",
      tzOffsetStr: showing.tzOffsetStr,
      tzLabel: showing.tzLabel,
    };
    localBaseTime = computeTimeState(
      localProfile.dateStr,
      localProfile.timeStr,
      localProfile.tzOffsetStr,
      localProfile.lonDeg
    );
    const showingOffset = isBenchmarkMode ? 0 : minOfDay;
    lastLocalMinuteOfDay = showingOffset;
    skyLocPicker?.setValue?.(showing.cityLabel);
    syncTopLocationLabel();
    syncDuneShowingRibbon();

    if (activePresetId !== "DUNE_TAROT") {
      selectPreset("DUNE_TAROT");
    }
    if (activeMode === "birth") {
      setMode("local", { immediate: true });
    } else {
      timelineSpan = "24h";
      syncTimelineSpanButtons?.();
      setPlaying(false);
      targetOffset = showingOffset;
      syncScrubberBounds();
      applySkyAtContinuousOffset(targetOffset, false, true);
      engine.snapLabelMotion();
    }
  }

  function clearDuneShowing() {
    activeDuneShowing = null;
    syncDuneShowingRibbon();
    const liveClock = computeLiveLocalClock(localProfile.ianaTz || "Pacific/Honolulu", localProfile.lonDeg);
    localProfile = {
      ...localProfile,
      dateStr: liveClock.dateStr,
      timeStr: "00:00:00",
      tzOffsetStr: liveClock.tzOffsetStr,
      tzLabel: liveClock.tzLabel,
    };
    localBaseTime = computeTimeState(localProfile.dateStr, localProfile.timeStr, localProfile.tzOffsetStr, localProfile.lonDeg);
    lastLocalMinuteOfDay = liveClock.minuteOfDay;
    targetOffset = liveClock.minuteOfDay;
    syncScrubberBounds();
    applySkyAtContinuousOffset(targetOffset, false, true);
    engine.snapLabelMotion();
  }

  const duneShowingController = createDuneShowingController({
    modalEl: document.getElementById("dune-showing-modal"),
    closeBtn: document.getElementById("btn-dune-showing-close"),
    theaterInput: document.getElementById("dune-theater-input"),
    theaterResultsEl: document.getElementById("dune-theater-results"),
    cityInput: document.getElementById("dune-city-input"),
    cityResultsEl: document.getElementById("dune-city-results"),
    dateInput: document.getElementById("dune-date-input"),
    timeInput: document.getElementById("dune-time-input"),
    quickTimesEl: document.getElementById("dune-quick-times"),
    previewBadgeEl: document.getElementById("dune-preview-badge"),
    applyBtn: document.getElementById("btn-dune-showing-apply"),
    shareBtn: document.getElementById("btn-dune-showing-share"),
    clearBtn: document.getElementById("btn-dune-showing-clear"),
    statusEl: document.getElementById("dune-showing-status"),
    getCurrentLocation: () => localProfile,
    onApplyShowing: (showing) => applyDuneShowing(showing),
    onClearShowing: () => clearDuneShowing(),
    onShareShowing: async (showing) => {
      const isCapOrigin = isNativeCapacitor() || window.location?.protocol === "capacitor:";
      const url = isCapOrigin
        ? new URL("https://www.pathfindr.world/heavens/")
        : new URL(window.location.href);
      url.searchParams.set("view", "tarot");
      url.searchParams.set("mode", "local");
      url.searchParams.set("preset", "DUNE_TAROT");
      url.searchParams.set("theater", showing.theaterName);
      url.searchParams.set("city", showing.cityLabel);
      url.searchParams.set("lat", showing.latDeg.toFixed(4));
      url.searchParams.set("lon", showing.lonDeg.toFixed(4));
      url.searchParams.set("date", showing.dateStr);
      url.searchParams.set("time", String(showing.timeStr || "19:00").slice(0, 5));
      if (showing.ianaTz) url.searchParams.set("ianaTz", showing.ianaTz);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url.toString());
          return "Dune Showing link copied to clipboard!";
        }
      } catch {}
      return url.toString();
    },
  });

  btnDuneShowingOpen?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEngine.play("viewSwitch");
    duneShowingController.open();
  });

  if (initialDuneShowing) {
    duneShowingController.setShowing(initialDuneShowing);
    applyDuneShowing(duneShowingController.getShowing());
  } else {
    syncDuneShowingRibbon();
  }

  function isPresetLockedForCurrentUser(presetId) {
    return Boolean(presetId && !FREE_PLATE_PRESETS.has(presetId) && !heavensEntitlements.hasFeature("all_finishes"));
  }

  function resolveThemeSoundKey(presetId) {
    return presetId === "AHSOKA_HOLO"
      ? "ahsoka"
      : (presetId === "GILDED_OBSIDIAN"
        ? "gilded"
        : (presetId === "ROSE_AMETHYST" || presetId === "COSMIC_ROSE"
          ? "rose"
          : (presetId === "DUNE_TAROT"
            ? "dune"
            : (presetId === "CELESTIAL_EMERALD" || presetId === "COSMIC_EMERALD"
              ? "emerald"
              : (presetId === "CELESTIAL_SKY"
                ? "sky"
                : (presetId === "ARCHIVAL_SUN" ? "sun" : "archival"))))));
  }

  function endLockedThemePreview({ onlyIfMode = null, playRevertCue = false } = {}) {
    if (!themePreviewPresetId) return;
    if (onlyIfMode && themePreviewMode !== onlyIfMode) return;
    clearTimeout(themePreviewTimer);
    themePreviewTimer = null;
    themePreviewPresetId = null;
    themePreviewMode = null;
    themePreviewHoverPaused = false;
    engine.setPreset(activePresetId);
    applyThemeAtmosphereClasses(activePresetId);
    syncNatalWheel?.({ force: true });
    heavensMembershipVeils?.hideThemePreviewWhisper?.();
    if (playRevertCue) {
      soundEngine.play("tapSoft");
    }
  }

  function startLockedThemePreview(presetId, { mode = "hover" } = {}) {
    if (!isPresetLockedForCurrentUser(presetId)) return false;
    if (mode === "hover" && themePreviewMode === "tap") return false;
    clearTimeout(themePreviewTimer);
    themePreviewTimer = null;
    themePreviewPresetId = presetId;
    themePreviewMode = mode;
    themePreviewHoverPaused = false;
    engine.setPreset(presetId);
    applyThemeAtmosphereClasses(presetId);
    syncNatalWheel?.({ force: true });
    const meta = THEME_DISPLAY_META[presetId] || { name: presetId, fullLabel: presetId };
    const label = meta.fullLabel || meta.name || presetId;
    heavensMembershipVeils?.showThemePreviewWhisper?.({
      presetId,
      label,
      mode,
      durationMs: THEME_TAP_PREVIEW_MS,
      onUnlock: () => {
        endLockedThemePreview();
        openUpgradeDrawer({ featureKey: "all_finishes", presetId, label });
      },
    });
    if (mode === "tap") {
      setTopThemeMenuOpen(false);
      setMobileThemeMenuOpen(false);
      if (mobileIndexOpen) openMobileIndex(false);
      soundEngine.play("themeShift", { theme: resolveThemeSoundKey(presetId) });
      themePreviewTimer = setTimeout(() => {
        if (!themePreviewHoverPaused) {
          endLockedThemePreview({ playRevertCue: true });
        }
      }, THEME_TAP_PREVIEW_MS);
    }
    return true;
  }

  function selectPreset(presetId, { bypassGate = false } = {}) {
    if (!bypassGate && isPresetLockedForCurrentUser(presetId)) {
      startLockedThemePreview(presetId, { mode: "tap" });
      return false;
    }
    if (themePreviewPresetId) {
      clearTimeout(themePreviewTimer);
      themePreviewTimer = null;
      themePreviewPresetId = null;
      themePreviewMode = null;
      themePreviewHoverPaused = false;
      heavensMembershipVeils?.hideThemePreviewWhisper?.();
    }
    const prevPreset = activePresetId;
    engine.setPreset(presetId);
    syncPresetButtons(presetId);
    syncFullScreenHud();
    stateBus.dispatch(ACTION_TYPES.SET_THEME, { theme: presetId });
    syncNatalWheel?.({ force: true });
    if (prevPreset && prevPreset !== presetId) {
      recordMobileUndoSnapshot();
      trackHeavensEvent("heavens_theme_changed", {
        from_preset: prevPreset,
        to_preset: presetId,
      }, { funnelStep: "heavens_theme_changed" });
    }
    skySight?.handlePresetChange?.(presetId);
    if ((prevPreset === "DUNE_TAROT") !== (presetId === "DUNE_TAROT")) {
      applySkyAtContinuousOffset(renderedOffset, false, false);
      engine.snapLabelMotion();
    }
    const soundTheme = presetId === "AHSOKA_HOLO"
      ? "ahsoka"
      : (presetId === "GILDED_OBSIDIAN"
        ? "gilded"
        : (presetId === "ROSE_AMETHYST" || presetId === "COSMIC_ROSE"
          ? "rose"
          : (presetId === "DUNE_TAROT"
            ? "dune"
            : (presetId === "CELESTIAL_EMERALD" || presetId === "COSMIC_EMERALD"
              ? "emerald"
              : (presetId === "CELESTIAL_SKY"
                ? "sky"
                : (presetId === "ARCHIVAL_SUN" ? "sun" : "archival"))))));
    soundEngine.play("themeShift", { theme: soundTheme });
    return true;
  }

  function attachThemeHoverPreview(el, presetId) {
    if (!el || !presetId) return;
    el.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        startLockedThemePreview(presetId, { mode: "hover" });
      }
    });
    el.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") {
        endLockedThemePreview({ onlyIfMode: "hover" });
      }
    });
  }

  const namedPresetList = [
    [btnArchival, "ASA_SMITH_1850"],
    [btnGilded, "GILDED_OBSIDIAN"],
    [btnAhsoka, "AHSOKA_HOLO"],
    [btnRose, "ROSE_AMETHYST"],
    [btnDune, "DUNE_TAROT"],
    [btnEmerald, "CELESTIAL_EMERALD"],
    [btnSky, "CELESTIAL_SKY"],
    [btnSun, "ARCHIVAL_SUN"],
    [document.getElementById("btn-cosmic-rose"), "COSMIC_ROSE"],
    [document.getElementById("btn-cosmic-emerald"), "COSMIC_EMERALD"],
  ];
  for (const [el, pid] of namedPresetList) {
    el?.addEventListener("click", () => selectPreset(pid));
    attachThemeHoverPreview(el, pid);
  }
  for (const qBtn of quickPresetBtns) {
    const pid = qBtn.dataset.quickPreset;
    attachThemeHoverPreview(qBtn, pid);
    qBtn.addEventListener("click", (e) => {
      if (pid && selectPreset(pid)) {
        spawnTapRipple(e, { variant: "gold" });
      }
    });
  }
  for (const b of fsPresetBtns) {
    attachThemeHoverPreview(b, b.dataset.fsPreset);
  }
  for (const b of printPresetBtns) {
    attachThemeHoverPreview(b, b.dataset.printPreset);
  }

  let skySightLiveTimer = null;

  function snapshotAppForSkySight() {
    return {
      appView,
      activeMode,
      isTarotIntro,
      isFullScreenMode,
      currentView,
      layoutMode: engine.getLayoutMode?.() ?? "stage",
      zoom: zenithZoom,
      panX: zenithPanX,
      panY: zenithPanY,
      atlasStack: [...atlasStack],
      inspectedEntityIndex,
      activeFilter,
      wasPlaying: isPlaying,
    };
  }

  function restoreAppFromSkySight(snap) {
    if (!snap) return;
    if (snap.activeMode && snap.activeMode !== activeMode) {
      setMode(snap.activeMode, { bypassGate: true });
    }
    if (snap.isTarotIntro) {
      isTarotIntro = true;
      appView = "tarot";
      currentView = snap.currentView || "zenith";
      applyTarotIntroChrome();
      engine.setLayoutMode("plate");
      syncFrameButtons("plate");
      canvas?.classList.remove("is-oblique");
      document.body.classList.remove("is-oblique-view");
    } else {
      isTarotIntro = false;
      appView = snap.appView || "sky";
      currentView = snap.currentView || "zenith";
      applyTarotIntroChrome();
      const targetLayout = snap.layoutMode || (appView === "tarot" ? "plate" : "stage");
      engine.setLayoutMode(targetLayout);
      syncFrameButtons(targetLayout);
      const isOblique = currentView !== "zenith";
      canvas?.classList.toggle("is-oblique", isOblique);
      document.body.classList.toggle("is-oblique-view", isOblique);
      btnZenith?.classList.toggle("is-active", !isOblique);
      btnZenith?.setAttribute("aria-pressed", String(!isOblique));
      btnMacro3q?.classList.toggle("is-active", isOblique);
      btnMacro3q?.setAttribute("aria-pressed", String(isOblique));
    }
    zenithZoom = Number.isFinite(snap.zoom) ? snap.zoom : 1.0;
    zenithPanX = Number.isFinite(snap.panX) ? snap.panX : 0.0;
    zenithPanY = Number.isFinite(snap.panY) ? snap.panY : 0.0;
    engine.setCameraMode?.(currentView === "macro3q" ? "macro3q" : "zenith", { immediate: true });
    engine.setZoom?.(zenithZoom);
    engine.setPan?.(zenithPanX, zenithPanY);
    activeFilter = snap.activeFilter || "none";
    syncQuickFilterButtons();
    if (Array.isArray(snap.atlasStack) && snap.atlasStack.length > 0) {
      replaceAtlasStack(snap.atlasStack, snap.inspectedEntityIndex ?? snap.atlasStack[0], { silent: true });
    } else {
      clearAllIsolation();
    }
    clampZenithPanForZoom();
    isFullScreenMode = Boolean(snap.isFullScreenMode) || (isDesktopChalkboardLocked() && !isTarotIntro);
    document.documentElement.classList.toggle("is-fullscreen", isFullScreenMode);
    document.body.classList.toggle("is-fullscreen", isFullScreenMode);
    if (engine.setFullScreenFraming) {
      engine.setFullScreenFraming(isFullScreenMode && appView !== "tarot");
    }
    syncMarginBounds();
    syncAppViewButtons();
    syncFullScreenHud();
    stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: isTarotIntro ? "tarot" : appView });
    stateBus.dispatch(ACTION_TYPES.SET_VIEW_TRANSFORM, {
      zoom: zenithZoom,
      panX: zenithPanX,
      panY: zenithPanY,
      bearingDeg: engine.getCompassBearing?.() ?? 0,
    });
    dispatchTarotSurfaceSync();
    if (snap.wasPlaying && !isPlaying) {
      setPlaying(true);
    }
    if (showMyAspectsOnSky && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen && !atlasStack.length) {
      applyAmbientPersonalAspects();
    }
    requestAnimationFrame(() => {
      engine.resize();
      engine.renderOnce(0);
    });
  }

  skySight = createSkySightController({
    stageEl,
    canvasSlotEl: posterSlotEl,
    engine,
    catalogs,
    getSkyState: () => currentSkyState,
    getCurrentViewState: () => ({
      layoutMode: engine.getLayoutMode?.() ?? "stage",
      cameraMode: engine.getCameraMode?.() ?? currentView ?? "zenith",
      zoom: engine.getZoom?.() ?? zenithZoom ?? 1.0,
      panX: engine.getPan?.()?.x ?? zenithPanX ?? 0.0,
      panY: engine.getPan?.()?.y ?? zenithPanY ?? 0.0,
      skyVeilMode,
      focusIds: Array.from(engine.focus?.selected || []),
      appView,
      isTarotIntro,
      isFullScreenMode,
    }),
    getPreset: () => activePresetId,
    getSkyVeilMode: () => skyVeilMode,
    refreshLiveSky: () => jumpToLiveNow({ silent: true }),
    applyLocationProfile: (gpsLoc) => {
      if (!gpsLoc) return;
      const normalized = (gpsLoc.label && gpsLoc.locationName)
        ? gpsLoc
        : buildLocationProfile(gpsLoc, localProfile.dateStr);
      if (activeMode === "birth") {
        setMode("local", { immediate: true });
      }
      applyLocalLocation(normalized);
    },
    onInspectEntity: (target) => {
      const idx =
        target?.focusEntityIndex ??
        target?.constellationEntityIdx ??
        target?.conEntityIdx ??
        (target?.entityIndex != null && target.entityIndex < 140 ? target.entityIndex : null);
      const validIdx = toFiniteNumberOrNull(idx);
      if (validIdx === null || validIdx <= 0) return;
      selectCanonicalTarget(validIdx, { toggle: false, openDetails: false, silent: true });
      const detail = constellationInspector.showPreview(validIdx, catalogs, currentSkyState, natalChart);
      if (detail) {
        constellationInspector.openOverlay();
        soundEngine.play("panelOpen");
      }
    },
    onModeChange: ({ active }) => {
      if (active) {
        if (!skySightReturnSnapshot) {
          skySightReturnSnapshot = snapshotAppForSkySight();
        }
        if (isPlaying) setPlaying(false);
        if (activeMode === "birth") {
          setMode("local", { bypassGate: true });
        }
        jumpToLiveNow({ silent: true });
        if (skySightLiveTimer) {
          clearInterval(skySightLiveTimer);
          skySightLiveTimer = null;
        }
        skySightLiveTimer = setInterval(() => {
          if (skySight?.isActive?.() && activeMode !== "birth") {
            jumpToLiveNow({ silent: true });
          }
        }, 15000);
        clearSkyDemo({ preservePersonalOverlay: false });
        engine.setSelectionReticle?.(null);
        engine.setHorizonPull?.(null);
        if (engine.setFullScreenFraming) engine.setFullScreenFraming(false);
        if (isTarotIntro) {
          isTarotIntro = false;
          applyTarotIntroChrome();
        }
        appView = "skysight";
        currentView = "zenith";
        canvas?.classList.remove("is-oblique");
        document.body.classList.remove("is-oblique-view");
        syncAppViewButtons();
        syncFullScreenHud();
      } else {
        if (skySightLiveTimer) {
          clearInterval(skySightLiveTimer);
          skySightLiveTimer = null;
        }
        const snap = skySightReturnSnapshot;
        skySightReturnSnapshot = null;
        if (snap) {
          restoreAppFromSkySight(snap);
        } else {
          if (appView === "skysight") {
            appView = isTarotIntro ? "tarot" : (currentView === "macro3q" ? "relief3d" : "sky");
          }
          stateBus.dispatch(ACTION_TYPES.SET_VIEW, { activeView: isTarotIntro ? "tarot" : appView });
          stateBus.dispatch(ACTION_TYPES.SET_VIEW_TRANSFORM, {
            zoom: zenithZoom,
            panX: zenithPanX,
            panY: zenithPanY,
            bearingDeg: engine.getCompassBearing?.() ?? 0,
          });
          syncAppViewButtons();
          syncFullScreenHud();
        }
      }
      syncNatalWheel?.({ force: true });
    },
    onCloseTransientUi: () => {
      if (onboardingController?.isOpen?.()) onboardingController.close();
      if (constellationInspector.isMobileOverlayOpen()) constellationInspector.closeOverlay();
      if (compassState.active) setCompassMeasureActive(false, { silent: true });
      if (activeDemo && !isGuidedTourOpen) clearSkyDemo({ preservePersonalOverlay: false });
      if (placePopoverOpen) setPlacePopoverOpen(false);
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      if (activeFsPanel) closeFsFloatingPanel({ silent: true });
      if (mobileIndexOpen) openMobileIndex(false);
      if (menuOpen) setMenuOpen(false);
      if (searchResultsEl) searchResultsEl.hidden = true;
      if (mobileSearchBar && !mobileSearchBar.hidden) setMobileSearchOpen(false);
    },
    soundEngine,
  });

  // Wire Tarot Intro, Top View Switcher, Mobile Glyph Dock, Mobile Sheet, & Full-Screen Complete Controls
  btnTarotEnter?.addEventListener("click", (e) => {
    e.stopPropagation();
    onboardingController?.primeAudioFromGesture?.();
    spawnTapRipple(e, { variant: "gold" });
    enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
  });
  btnTarotEnter3d?.addEventListener("click", (e) => {
    e.stopPropagation();
    onboardingController?.primeAudioFromGesture?.();
    spawnTapRipple(e, { variant: "gold" });
    enterExplorerFromTarot({ targetView: "relief3d", requestFsOnMobile: false });
  });
  btnTarotShare?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    shareTarotCard();
  });
  btnTarotGuide?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEngine.unlock();
    soundEngine.play("tarotEnter");
    isTarotIntro = false;
    appView = "sky";
    applyTarotIntroChrome();
    engine.setLayoutMode("stage");
    syncFrameButtons("stage");
    openDefaultGuidedExperience();
  });
  btnTarotPrint?.addEventListener("click", (e) => {
    e.stopPropagation();
    soundEngine.play("viewSwitch");
    openCelestialStorefront();
  });
  document.getElementById("btn-tarot-skysight")?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    enterSkySight("a");
  });
  for (const b of introModeBtns) {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = b.dataset.introMode || "local";
      soundEngine.play("tapSoft");
      setMode(m);
    });
  }
  for (const b of topViewBtns) {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const v = b.dataset.appView || "sky";
      spawnTapRipple(e, { variant: "gold" });
      setAppView(v);
    });
  }
  for (const b of mobileViewTileBtns) {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const v = b.dataset.mobileView || "sky";
      spawnTapRipple(e, { variant: "gold" });
      setAppView(v);
    });
  }
  btnMobileTarot?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    returnToTarotCard();
  });

  // Mobile Glyph Dock & Floating Sheet
  for (const b of mobileDockBtns) {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const panelId = b.dataset.dockPanel;
      if (panelId) {
        spawnTapRipple(e, { variant: "gold" });
        mobileInstruments?.closeAllPopovers?.();
        openMobileSheet(panelId);
      }
    });
  }
  mobileSheetBackdropEl?.addEventListener("click", () => closeMobileSheet());
  btnMobileSheetClose?.addEventListener("click", () => closeMobileSheet());
  // Note: #mobile-sheet-handle drag & detent tap are handled by attachMobileSheetGestures()!
  document.getElementById("btn-msheet-share")?.addEventListener("click", () => {
    closeMobileSheet({ silent: true });
    shareTarotCard();
  });
  document.getElementById("btn-msheet-guide")?.addEventListener("click", () => {
    closeMobileSheet({ silent: true });
    openDefaultGuidedExperience();
  });
  document.getElementById("btn-msheet-skysight")?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    closeMobileSheet({ silent: true });
    enterSkySight("a");
  });
  function openMobileLocationSheet() {
    if (!isMobileViewport() || !placeFinishPopover || !mobileSheetEl || !mobileSheetSlotEl) return;
    if (isTarotIntro) {
      enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
    }
    openMobileSheet("reading", { toggle: false, detent: "half" });
    if (mobileSheetEl) mobileSheetEl.dataset.panel = "location";
    while (mobileSheetSlotEl.firstChild) {
      const ch = mobileSheetSlotEl.firstChild;
      if (ch === studioRailEl && stageEl) stageEl.appendChild(ch);
      else if (mobileFoliosEl) mobileFoliosEl.appendChild(ch);
      else break;
    }
    if (mobileViewsPaneEl) mobileViewsPaneEl.hidden = true;
    if (mobileAspectsPaneEl) mobileAspectsPaneEl.hidden = true;
    mobileSheetSlotEl.hidden = false;
    placeFinishPopover.hidden = false;
    const pd = document.getElementById("st-place-details");
    if (pd) pd.open = true;
    mobileSheetSlotEl.appendChild(placeFinishPopover);
    if (mobileSheetTitleEl) mobileSheetTitleEl.textContent = "LOCATION";
    for (const b of mobileDockBtns) {
      b.classList.remove("is-active");
      b.setAttribute("aria-selected", "false");
    }
    if (mobileSheetBodyEl) mobileSheetBodyEl.scrollTop = 0;
    requestAnimationFrame(() => mobileInstruments?.refreshScrollCue?.());
  }

  document.getElementById("btn-msheet-location")?.addEventListener("click", () => {
    openMobileLocationSheet();
  });
  document.getElementById("btn-mobile-search-close")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const searchBar = document.getElementById("mobile-search-bar");
    if (searchBar) searchBar.hidden = true;
    const toggleBtn = document.getElementById("btn-mobile-search-toggle");
    toggleBtn?.setAttribute("aria-expanded", "false");
  });
  document.getElementById("btn-msheet-print")?.addEventListener("click", () => {
    closeMobileSheet({ silent: true });
    openCelestialStorefront();
  });
  document.getElementById("btn-msheet-app")?.addEventListener("click", () => {
    closeMobileSheet({ silent: true });
    heavensPwa.open();
  });
  document.getElementById("btn-msheet-account")?.addEventListener("click", () => {
    closeMobileSheet({ silent: true });
    heavensAccount.open();
  });

  // Full-Screen Complete Controls
  for (const b of fsModeBtns) {
    b.addEventListener("click", (e) => {
      const m = b.dataset.fsMode || "local";
      soundEngine.play("tapSoft");
      spawnTapRipple(e, { variant: "gold" });
      setMode(m);
      syncFullScreenHud();
    });
  }
  for (const b of fsViewBtns) {
    b.addEventListener("click", (e) => {
      const v = b.dataset.fsView || "sky";
      spawnTapRipple(e, { variant: "gold" });
      setAppView(v);
      syncFullScreenHud();
    });
  }
  function toggleRetrogradeHighlight(e = null) {
    if (e) spawnTapRipple(e, { variant: "rx" });
    if (activeDemo?.kind === "retrograde") {
      clearSkyDemo({ preservePersonalOverlay: true });
      stearnsMargins.clearReadingContext?.();
      syncFullScreenHud();
      soundEngine.play("panelClose");
      return;
    }
    soundEngine.play("retrograde");
    const rxBodies = getAllLivePlanets(currentSkyState).filter((p) => p.isRetrograde);
    const lead = rxBodies[0]?.name || "Jupiter";
    stearnsMargins.showRetrogradeReading(lead);
    startSkyDemo({ kind: "retrograde", planetName: lead });
    openFsFloatingPanel("reading", { toggle: false });
    syncFullScreenHud();
  }
  btnFsRx?.addEventListener("click", (e) => toggleRetrogradeHighlight(e));
  for (const b of fsToolBtns) {
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const pid = b.dataset.fsPanel;
      if (pid) {
        spawnTapRipple(e, { variant: "gold" });
        if (pid === "reading" && (stearnsMargins.hasActiveReadingContext?.() || atlasStack.length > 0 || (activeDemo && !compassState.active))) {
          collapseFocusedItem({ forceReading: true });
          return;
        }
        openFsFloatingPanel(pid);
      }
    });
  }
  btnFsPanelClose?.addEventListener("click", () => {
    // Only return to Daily Reading overview when closing a nested focused detail inside Reading.
    // On Chart, Sky Key, or top-level Reading, Collapse cleanly closes the drawer without hijacking panels!
    if (activeFsPanel === "reading" && stearnsMargins.hasActiveReadingContext?.()) {
      collapseFocusedItem({ forceReading: true });
      return;
    }
    closeFsFloatingPanel();
  });

  function selectFrame(mode) {
    const next = mode === "stage" ? "stage" : "plate";
    engine.setLayoutMode(next);
    syncFrameButtons(next);
    syncMarginBounds();
    syncGuidedOrreryBounds();
  }
  btnFramePlate?.addEventListener("click", () => selectFrame("plate"));
  btnFrameStage?.addEventListener("click", () => selectFrame("stage"));

  function selectView(viewMode) {
    currentView = viewMode;
    engine.setCameraMode(viewMode, viewMode === "zenith" ? { resetTarget: true } : {});
    const isZenith = viewMode === "zenith";
    btnZenith?.classList.toggle("is-active", isZenith);
    btnZenith?.setAttribute("aria-pressed", String(isZenith));
    btnMacro3q?.classList.toggle("is-active", !isZenith);
    syncGuidedOrreryBounds();
    btnMacro3q?.setAttribute("aria-pressed", String(!isZenith));
    canvas?.classList.toggle("is-oblique", !isZenith);
    document.body.classList.toggle("is-oblique-view", !isZenith);
    syncMarginBounds();
  }
  btnZenith?.addEventListener("click", () => selectView("zenith"));
  btnMacro3q?.addEventListener("click", () => selectView("macro3q"));

  function syncFullScreenHud() {
    if (fsControlBar) fsControlBar.hidden = !isFullScreenMode || isFsPureSky;
    if (fsToolsDockEl) fsToolsDockEl.hidden = !isFullScreenMode || isFsPureSky;
    if (fsFloatingPanelEl && (!isFullScreenMode || isFsPureSky)) {
      closeFsFloatingPanel({ silent: true });
    }
    if (btnFsRevealUi) btnFsRevealUi.hidden = !isFullScreenMode || !isFsPureSky;
    document.body.classList.toggle("is-fs-pure-sky", isFullScreenMode && isFsPureSky);
    if (btnFsHideUi) {
      btnFsHideUi.setAttribute("aria-pressed", String(isFsPureSky));
      btnFsHideUi.classList.toggle("is-active", isFsPureSky);
    }
    if (btnFsLayerGold) {
      const showGoldBtn = activeMode !== "birth";
      const goldOn = showMyAspectsOnSky && showGoldMarkers;
      btnFsLayerGold.hidden = !showGoldBtn;
      btnFsLayerGold.classList.toggle("is-active", goldOn);
      btnFsLayerGold.setAttribute("aria-pressed", String(goldOn));
    }
    if (btnFsAspects) {
      const showAsp = activeMode !== "birth";
      const arcsOn = showMyAspectsOnSky && showAspectBeams;
      btnFsAspects.hidden = !showAsp;
      btnFsAspects.classList.toggle("is-active", arcsOn);
      btnFsAspects.setAttribute("aria-pressed", String(arcsOn));
    }
    if (btnFsRx) {
      const rxOn = activeDemo?.kind === "retrograde";
      btnFsRx.classList.toggle("is-active", rxOn);
      btnFsRx.setAttribute("aria-pressed", String(rxOn));
    }
    const btnFsEditBirth = document.getElementById("btn-fs-edit-birth");
    const sepFsEditBirth = document.getElementById("fs-birth-edit-sep");
    const showFsBirthEdit = activeMode === "birth";
    if (btnFsEditBirth) btnFsEditBirth.hidden = !showFsBirthEdit;
    if (sepFsEditBirth) sepFsEditBirth.hidden = !showFsBirthEdit;
    syncBirthSaveButtons();
    for (const b of fsModeBtns) {
      const on = b.dataset.fsMode === (activeMode === "birth" ? "birth" : "local");
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of fsViewBtns) {
      const on = b.dataset.fsView === appView;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of fsVeilBtns) {
      const on = b.dataset.fsVeil === skyVeilMode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of fsPresetBtns) {
      const on = b.dataset.fsPreset === activePresetId;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    desktopInstruments?.syncViewState?.({
      presetId: activePresetId,
      skyVeil: skyVeilMode,
      showNatalGold: showMyAspectsOnSky && showGoldMarkers,
      showLivePlanets: isLivePlanetsLayerOn(),
      showAspects: showMyAspectsOnSky && showAspectBeams,
      rxActive: activeDemo?.kind === "retrograde",
      appView,
      mode: activeMode === "birth" ? "birth" : "local",
      themesLocked: !heavensEntitlements.hasFeature("all_finishes"),
    });
    mobileInstruments?.syncViewState?.({
      presetId: activePresetId,
      skyVeil: skyVeilMode,
      showNatalGold: showMyAspectsOnSky && showGoldMarkers,
      showLivePlanets: isLivePlanetsLayerOn(),
      showAspects: showMyAspectsOnSky && showAspectBeams,
      appView,
      mode: activeMode === "birth" ? "birth" : "local",
      soundMuted: soundEngine?.isMuted?.() ?? false,
      themesLocked: !heavensEntitlements.hasFeature("all_finishes"),
    });
    syncTargetStatusBanner();
  }

  function setFsPureSky(next) {
    // Never trap user in hidden UI while Guided Tour is open!
    isFsPureSky = Boolean(next) && isFullScreenMode && !isGuidedTourOpen;
    if (isFsPureSky) {
      calendarJournalController?.closeDesktop?.({ silent: true });
    }
    syncFullScreenHud();
    if (compassState.active) {
      syncCompassUi({ refreshGrid: false });
    } else if (showMyAspectsOnSky && activeMode !== "birth" && !activeDemo && !isGuidedTourOpen) {
      applyAmbientPersonalAspects({ keepElapsed: true });
    }
  }

  function syncFullScreenButtons(on) {
    btnFullscreen?.setAttribute("aria-pressed", String(on));
    if (!on) isFsPureSky = false;
    syncFullScreenHud();
  }

  function setFullScreenMode(next, { requestBrowserFs = true, silent = false } = {}) {
    const entering = Boolean(next);
    const onSmallViewport = isMobileViewport();

    // Desktop (>= 1040px) stays permanently locked in single-source Chalkboard Explorer UI
    if (!entering && isDesktopChalkboardLocked()) {
      if (!isFullScreenMode) {
        setFullScreenMode(true, { requestBrowserFs: false, silent: true });
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      return;
    }

    if (entering && !isFullScreenMode && onSmallViewport) {
      savedMobileScrollY = window.scrollY || window.pageYOffset || 0;
      wasMobileBeforeFullscreen = true;
    }

    isFullScreenMode = entering;
    if (isFullScreenMode) {
      if (isTarotIntro) {
        isTarotIntro = false;
        appView = "sky";
        applyTarotIntroChrome();
        engine.setLayoutMode("stage");
      }
      closeMobileSheet({ silent: true });
      if (mobileIndexOpen) openMobileIndex(false);
      setMobileSearchOpen(false);
      setPlacePopoverOpen(false);
      closeZoomPlate();
      setMenuOpen(false);
    } else {
      closeFsFloatingPanel({ silent: true });
    }
    if (!silent) soundEngine.play("viewSwitch");

    document.documentElement.classList.toggle("is-fullscreen", isFullScreenMode);
    document.body.classList.toggle("is-fullscreen", isFullScreenMode);
    syncFullScreenButtons(isFullScreenMode);

    // Always keep `#studio-rail` docked directly on `#stage` so the esoteric Vernier scrubber stays ALWAYS ON!
    if (onSmallViewport && studioRailEl && stageEl && studioRailEl.parentElement !== stageEl) {
      stageEl.appendChild(studioRailEl);
    }

    document.body.classList.toggle("is-mobile-broadsheet", isMobileBroadsheet());
    engine.setMobileBroadsheet?.(isMobileBroadsheet());
    engine.setFullScreenFraming(isFullScreenMode && appView !== "tarot");
    if (!onSmallViewport) syncMarginBounds();

    // Single clean WebGL resize after CSS layout applies
    requestAnimationFrame(() => {
      engine.resize();
      engine.renderOnce(0);
      if (!isFullScreenMode && wasMobileBeforeFullscreen) {
        window.scrollTo(0, savedMobileScrollY);
        wasMobileBeforeFullscreen = false;
      }
    });

    syncMobileStageShift();
    if (!onSmallViewport && requestBrowserFs && isFullScreenMode && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else if (!isFullScreenMode && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  btnFullscreen.addEventListener("click", () => setFullScreenMode(isDesktopChalkboardLocked() ? true : !isFullScreenMode));
  btnExitFullscreen?.addEventListener("click", () => {
    if (!isDesktopChalkboardLocked()) setFullScreenMode(false);
  });
  btnFsHideUi?.addEventListener("click", () => setFsPureSky(true));
  btnFsRevealUi?.addEventListener("click", () => setFsPureSky(false));
  btnFsLayerGold?.addEventListener("click", () => {
    toggleSkyOverlayLayer("birth");
    soundEngine.play("tapSoft");
  });
  btnFsAspects?.addEventListener("click", () => {
    toggleSkyOverlayLayer("arcs");
    soundEngine.play("tapSoft");
  });
  for (const b of fsVeilBtns) {
    b.addEventListener("click", () => {
      if (b.dataset.fsVeil && setSkyVeilMode(b.dataset.fsVeil)) {
        syncFullScreenHud();
      }
    });
  }
  for (const b of fsPresetBtns) {
    b.addEventListener("click", () => {
      if (b.dataset.fsPreset && selectPreset(b.dataset.fsPreset)) {
        syncFullScreenHud();
      }
    });
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && isFullScreenMode && !isDesktopChalkboardLocked()) {
      setFullScreenMode(false);
    }
  });

  // Play / Pause & Graduated Vernier Scrubber
  function syncPlayButton() {
    btnPlay.setAttribute("aria-pressed", String(isPlaying));
    btnPlay.classList.toggle("is-active", isPlaying);
    btnPlay.title = isPlaying ? UI_LEXICON.chronometer.pause : UI_LEXICON.chronometer.play;
    // SVG elements do NOT support HTML `.hidden` IDL — use explicit display style!
    if (playGlyph) playGlyph.style.display = isPlaying ? "none" : "";
    if (pauseGlyph) pauseGlyph.style.display = isPlaying ? "" : "none";
    syncSpeedUI();
  }

  function setPlaying(next) {
    isPlaying = Boolean(next);
    syncPlayButton();
    mobileInstruments?.syncTimelineState?.({
      span: timelineSpan,
      isPlaying,
      timeLabel: timeReadout?.textContent || "",
    });
    if (!isPlaying) {
      targetOffset = renderedOffset;
      applySkyAtContinuousOffset(renderedOffset, false, true);
    }
  }
  btnPlay.addEventListener("click", () => setPlaying(!isPlaying));

  function endScrub() {
    if (!isScrubbing) return;
    isScrubbing = false;
    targetOffset = Number(timeScrubber.value);
    applySkyAtContinuousOffset(targetOffset, false, true);
    // Resume locked continuous looping automatically if playback was running before manual drag!
    if (wasPlayingBeforeScrub) {
      wasPlayingBeforeScrub = false;
      setPlaying(true);
    }
  }
  timeScrubber.addEventListener("pointerdown", () => {
    wasPlayingBeforeScrub = isPlaying;
    isScrubbing = true;
    if (isPlaying) {
      isPlaying = false;
      syncPlayButton();
    }
  });
  timeScrubber.addEventListener("input", () => {
    isScrubbing = true;
    targetOffset = Number(timeScrubber.value);
    syncVernierNeedle(targetOffset);
  });
  timeScrubber.addEventListener("change", endScrub);
  timeScrubber.addEventListener("pointerup", endScrub);
  timeScrubber.addEventListener("pointercancel", endScrub);
  timeScrubber.addEventListener("blur", endScrub);

  // ---------------------------------------------------------------------------
  // Rock-Solid Map Pointer Picking, Pan, Pinch & True Toggle Collapse!
  // ---------------------------------------------------------------------------
  const activePointers = new Map();
  let primaryPointerId = null;
  let pointerMoved = false;
  let multiTouchUsed = false;
  let dragStartX = 0, dragStartY = 0;
  let lastSightDragX = 0, lastSightDragY = 0;
  let startPanX = 0, startPanY = 0;
  let startMacroAz = 0, startMacroEl = 0;
  let pinchStartDist = 0, pinchStartMidX = 0, pinchStartMidY = 0;
  let pinchStartZoom = 1.0, pinchStartMacroDist = 1.0, pinchStartPanX = 0, pinchStartPanY = 0;
  let pinchStartAngleRad = 0, pinchLastAngleRad = 0, pinchAccumDeg = 0, pinchStartBearingDeg = 0, pinchTwistEngaged = false;
  let lastHoverCheckAt = 0;

  function syncZoomUiState() {
    const zoomed = currentView === "zenith" && zenithZoom > 1.06;
    if (!zoomed) zoomPanelsPinned = false;
    document.body.classList.toggle("is-sky-zoomed", zoomed);
    document.body.classList.toggle("is-zoom-panels-pinned", zoomed && zoomPanelsPinned);
    if (skyZoomPillEl) {
      const showPill = zoomed && !isTarotIntro && !isGuidedTourOpen && !isPrintStudioOpen;
      skyZoomPillEl.hidden = !showPill;
      if (showPill) {
        if (skyZoomReadoutEl) skyZoomReadoutEl.textContent = `${zenithZoom.toFixed(1)}\u00d7`;
        if (btnSkyZoomPanels) {
          btnSkyZoomPanels.setAttribute("aria-pressed", String(zoomPanelsPinned));
          btnSkyZoomPanels.textContent = zoomPanelsPinned ? "Hide Panels" : "Show Panels";
        }
      }
    }
  }

  function resetSkyZoom({ silent = false } = {}) {
    zenithZoom = 1.0;
    zenithPanX = 0.0;
    zenithPanY = 0.0;
    macroAz = 0;
    macroEl = 0;
    macroDist = 1.0;
    zoomPanelsPinned = false;
    engine.setZoom(1.0);
    engine.setPan(0, 0);
    if (!skySight?.isActive?.()) {
      engine.setCompassBearing?.(null);
      syncCompassBearingMirrors();
    }
    engine.setMacroOrbit(0, 0, 1.0);
    clampZenithPanForZoom();
    syncMobileApertureCollar();
    recordMobileUndoSnapshot();
    if (!silent) soundEngine.play("tapSoft");
  }

  btnSkyZoomReset?.addEventListener("click", (e) => {
    e.stopPropagation();
    resetSkyZoom();
  });
  btnSkyZoomPanels?.addEventListener("click", (e) => {
    e.stopPropagation();
    zoomPanelsPinned = !zoomPanelsPinned;
    syncZoomUiState();
    soundEngine.play("tapSoft");
  });

  function clampZenithPanForZoom() {
    canvas?.classList.toggle("is-zoomed", zenithZoom > 1.02);
    if (zenithZoom <= 1.02) {
      zenithPanX = 0;
      zenithPanY = 0;
      engine.setPan(0, 0);
    } else {
      const clampedPan = engine.getPan?.();
      if (clampedPan) {
        zenithPanX = clampedPan.x;
        zenithPanY = clampedPan.y;
      }
      syncMobileApertureCollar();
      if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
    }
    syncZoomUiState();
    syncGuidedOrreryBounds();
    syncMobileApertureCollar();
  }

  function handleTapOutsideAperture(clientX, clientY) {
    const bounds = engine.getPosterScreenBounds?.();
    if (!isClientPointOutsideAperture(clientX, clientY, bounds, 2)) {
      return false;
    }
    if (isGuidedTourOpen) {
      if (guidedState.userManualTapOverride && !guidedState.detailedSkyView) {
        // User tapped an unrelated object mid-lesson: reset focus immediately back to exact active script beat targets
        guidedState.userManualTapOverride = false;
        const lesson = activeGuidedLessons[guidedState.lessonIdx];
        const step = lesson?.steps?.[guidedState.stepIdx];
        const activeBeatIdx = Math.max(0, guidedState.beatIdx);
        const dur = getCurrentStepDuration();
        const frac = dur > 0 ? guidedState.stepElapsedSec / dur : 0.5;
        clearAllIsolation();
        if (lesson && step) {
          applyGuidedBeat(lesson, guidedState.stepIdx, activeBeatIdx, { frac, manualRetrigger: true });
        }
        syncGuidedOrreryBounds();
        soundEngine.play("tapSoft");
      } else {
        toggleGuidedDetailedSky();
      }
      return true;
    }
    if (!isTarotIntro && !isPrintStudioOpen) {
      if (compassState.active) {
        setCompassMeasureActive(false);
        syncGuidedOrreryBounds();
        return true;
      }
      const curZoom = engine.getZoom?.() ?? zenithZoom ?? 1.0;
      const isZoomedOrPanned = curZoom > 1.005 || Math.abs(zenithPanX) > 1e-4 || Math.abs(zenithPanY) > 1e-4;
      const hasActiveContext =
        atlasStack.length > 0 ||
        Boolean(activeDemo) ||
        Boolean(stearnsMargins.hasActiveReadingContext?.()) ||
        isZoomedOrPanned;
      if (hasActiveContext) {
        soundEngine.play("panelClose");
        if (isZoomedOrPanned) {
          resetSkyZoom({ silent: true });
        }
        if (activeDemo) clearSkyDemo({ preservePersonalOverlay: true });
        clearAllIsolation();
        if (stearnsMargins.hasActiveReadingContext?.()) collapseFocusedItem();
        syncGuidedOrreryBounds();
        return true;
      }
    }
    return false;
  }

  function beginSingleDrag(pointerId, x, y) {
    primaryPointerId = pointerId;
    dragStartX = x;
    dragStartY = y;
    lastSightDragX = x;
    lastSightDragY = y;
    startPanX = zenithPanX;
    startPanY = zenithPanY;
    startMacroAz = macroAz;
    startMacroEl = macroEl;
  }

  function beginPinch() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return;
    multiTouchUsed = true;
    pointerMoved = true;
    pinchStartDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
    pinchStartMidX = 0.5 * (pts[0].x + pts[1].x);
    pinchStartMidY = 0.5 * (pts[0].y + pts[1].y);
    pinchStartZoom = zenithZoom;
    pinchStartMacroDist = macroDist;
    pinchStartPanX = zenithPanX;
    pinchStartPanY = zenithPanY;
    pinchStartAngleRad = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
    pinchLastAngleRad = pinchStartAngleRad;
    pinchAccumDeg = 0;
    pinchStartBearingDeg = toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0;
    pinchTwistEngaged = false;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const allowPassiveScroll = isMobileBroadsheet()
      && e.pointerType === "touch"
      && currentView === "zenith"
      && zenithZoom <= 1.02
      && activePointers.size === 1;
    if (!allowPassiveScroll) {
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    }
    if (activePointers.size === 1) {
      pointerMoved = false;
      multiTouchUsed = false;
      beginSingleDrag(e.pointerId, e.clientX, e.clientY);
    } else if (activePointers.size === 2) {
      beginPinch();
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    if (skySight?.isActive?.() && skySight.getMode() === "a") {
      if (activePointers.size === 0 || activePointers.size >= 2 || e.pointerId !== primaryPointerId) {
        return;
      }
      const stepDx = e.clientX - lastSightDragX;
      const stepDy = e.clientY - lastSightDragY;
      lastSightDragX = e.clientX;
      lastSightDragY = e.clientY;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 6) pointerMoved = true;
      if (pointerMoved) skySight.handleCanvasPointerDrag(stepDx, stepDy);
      return;
    }

    if (e.pointerType === "mouse" || activePointers.size <= 1) {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      engine.setRakingLightOffset(nx * 8, -ny * 5);
    }

    if (activePointers.size === 0 && e.pointerType === "mouse") {
      const now = performance.now();
      if (now - lastHoverCheckAt > 60) {
        lastHoverCheckAt = now;
        const hit = engine.pickAtClientPoint(e.clientX, e.clientY);
        canvas.classList.toggle("is-hover-target", Boolean(hit && hit.entityIndex != null));
      }
      return;
    }

    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const metersPerPx = engine.getOrthoFrustumHeight() / Math.max(1, rect.height);

    if (activePointers.size >= 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = 0.5 * (pts[0].x + pts[1].x);
      const midY = 0.5 * (pts[0].y + pts[1].y);
      const scale = dist / Math.max(12, pinchStartDist);

      if (currentView === "zenith") {
        const minZenithZoom = engine.getLayoutMode?.() === "stage" ? 1.0 : 0.88;
        zenithZoom = Math.max(minZenithZoom, Math.min(10.0, pinchStartZoom * scale));
        engine.setZoom(zenithZoom);
        const curMpp = engine.getOrthoFrustumHeight() / Math.max(1, rect.height);
        zenithPanX = pinchStartPanX - (midX - pinchStartMidX) * curMpp;
        zenithPanY = pinchStartPanY + (midY - pinchStartMidY) * curMpp;
        engine.setPan(zenithPanX, zenithPanY);
        clampZenithPanForZoom();
        // Two-finger sky twist: smoothly rotate ONLY the sky inside the locked circular instrument
        // (continuous across ±180° with upright labels and stationary outer chalkboard)!
        if (!skySight?.isActive?.() && !isGuidedTourOpen) {
          const curAngleRad = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
          let stepDeg = ((curAngleRad - pinchLastAngleRad) * 180) / Math.PI;
          while (stepDeg > 180) stepDeg -= 360;
          while (stepDeg < -180) stepDeg += 360;
          pinchLastAngleRad = curAngleRad;
          pinchAccumDeg += stepDeg;
          if (!pinchTwistEngaged && Math.abs(pinchAccumDeg) >= 4.5) {
            pinchTwistEngaged = true;
          }
          if (pinchTwistEngaged) {
            const effDelta = pinchAccumDeg > 0 ? Math.max(0, pinchAccumDeg - 4.5) : Math.min(0, pinchAccumDeg + 4.5);
            const nextBearing = (((pinchStartBearingDeg + effDelta) % 360) + 360) % 360;
            engine.setCompassBearing?.(nextBearing);
            syncMobileApertureCollar();
            syncCompassBearingMirrors();
          }
        }
        if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
      } else {
        macroDist = Math.max(0.55, Math.min(2.0, pinchStartMacroDist / scale));
        engine.setMacroOrbit(macroAz, macroEl, macroDist);
      }
      return;
    }

    if (e.pointerId !== primaryPointerId) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.hypot(dx, dy) > 8) pointerMoved = true;
    if (!pointerMoved) return;

    // On mobile broadsheet at resting 1x zenith, let native vertical page scrolling pass through cleanly!
    if (isMobileBroadsheet() && e.pointerType === "touch" && currentView === "zenith" && zenithZoom <= 1.02) {
      return;
    }

    if (currentView === "zenith") {
      zenithPanX = startPanX - dx * metersPerPx;
      zenithPanY = startPanY + dy * metersPerPx;
      engine.setPan(zenithPanX, zenithPanY);
      const clampedPan = engine.getPan?.();
      if (clampedPan) {
        zenithPanX = clampedPan.x;
        zenithPanY = clampedPan.y;
      }
      syncMobileApertureCollar();
      if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
    } else {
      macroAz = Math.max(-60, Math.min(60, startMacroAz - dx * 0.18));
      macroEl = Math.max(-12, Math.min(34, startMacroEl + dy * 0.14));
      engine.setMacroOrbit(macroAz, macroEl, macroDist);
    }
  });

  function handlePointerRelease(e, cancelled) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch {}

    if (activePointers.size === 1) {
      if (multiTouchUsed) recordMobileUndoSnapshot();
      const [remId, remPt] = activePointers.entries().next().value;
      beginSingleDrag(remId, remPt.x, remPt.y);
      return;
    }
    if (activePointers.size > 0) return;

    if (!cancelled && !pointerMoved && !multiTouchUsed) {
      if (skySight?.isActive?.() && skySight.getMode() === "a") {
        skySight.handleCanvasTap(e.clientX, e.clientY);
        primaryPointerId = null;
        return;
      }
      // First tap/click on the Locked Tarot Poster Intro enters the Sky Explorer smoothly!
      if (isTarotIntro && !isGuidedTourOpen && !isPrintStudioOpen) {
        spawnTapRipple(e, { variant: "gold" });
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
        primaryPointerId = null;
        return;
      }
      if (isGuidedTourOpen) {
        if (handleTapOutsideAperture(e.clientX, e.clientY)) {
          primaryPointerId = null;
          return;
        }
        if (guidedState.detailedSkyView) {
          toggleGuidedDetailedSky(false);
        } else if (!guidedState.orreryOpen) {
          const hit = engine.pickAtClientPoint(e.clientX, e.clientY);
          if (hit && hit.entityIndex != null) {
            toggleAtlasTarget(hit.entityIndex);
            guidedState.userManualTapOverride = true;
          }
        }
        primaryPointerId = null;
        return;
      }

      // Clicking OUTSIDE the sky circle clears & exits Compass mode, or resets zoom/isolation!
      if (handleTapOutsideAperture(e.clientX, e.clientY)) {
        primaryPointerId = null;
        return;
      }

      // Interactive Compass Measurement interception on sky tap (strictly inside the sky circle)
      if (compassState.active) {
        const cPt = resolveMapTapToCompassPoint(e.clientX, e.clientY);
        if (cPt) {
          spawnTapRipple(e, { variant: "gold" });
          assignCompassPoint(cPt);
        }
        primaryPointerId = null;
        return;
      }

      // Clicking/tapping sky picks a target (Gold Birth Diamond, Cyan Live Planet Ring, Planet, or Constellation)!
      const hit = engine.pickAtClientPoint(e.clientX, e.clientY);
      if (hit && hit.type === "natal_anchor" && natalChart) {
        soundEngine.play("tapSoft");
        spawnTapRipple(e, { variant: "gold" });
        const bKey = String(hit.bodyName || hit.label || "").toLowerCase();
        let bodyName = hit.bodyName || "Sun";
        let signName = hit.sign || "";
        let degFormatted = "";
        let eclLonDeg = toFiniteNumberOrNull(hit.lonDeg);
        let houseNum = null;
        let isRetrograde = false;
        if (bKey.includes("sun")) {
          bodyName = "Sun";
          signName = natalChart.sunSign?.name || signName;
          degFormatted = natalChart.sunSign?.degFormatted || "";
          eclLonDeg = natalChart.sunSign?.eclLonDeg ?? eclLonDeg;
          houseNum = birthProfile?.timeUnknown ? null : natalChart.sunSign?.house;
        } else if (bKey.includes("moon")) {
          bodyName = "Moon";
          signName = natalChart.moonSign?.name || signName;
          degFormatted = natalChart.moonSign?.degFormatted || "";
          eclLonDeg = natalChart.moonSign?.eclLonDeg ?? eclLonDeg;
          houseNum = birthProfile?.timeUnknown ? null : natalChart.moonSign?.house;
        } else if (bKey.includes("rising") || bKey.includes("asc")) {
          bodyName = "Ascendant";
          signName = natalChart.risingSign?.name || signName;
          degFormatted = natalChart.risingSign?.degFormatted || "";
          eclLonDeg = natalChart.risingSign?.eclLonDeg ?? eclLonDeg;
          houseNum = birthProfile?.timeUnknown ? null : 1;
        } else if (bKey.includes("mc") || bKey.includes("midheaven")) {
          bodyName = "Midheaven";
          signName = natalChart.mcSign?.name || signName;
          degFormatted = natalChart.mcSign?.degFormatted || "";
          eclLonDeg = natalChart.mcSign?.eclLonDeg ?? eclLonDeg;
          houseNum = birthProfile?.timeUnknown ? null : (natalChart.mcSign?.house ?? 10);
        } else {
          const pl = (natalChart.placements || []).find((p) => String(p.name || "").toLowerCase() === bKey);
          if (pl) {
            bodyName = pl.name;
            signName = pl.sign || signName;
            degFormatted = pl.degFormatted || "";
            eclLonDeg = pl.eclLonDeg ?? eclLonDeg;
            houseNum = birthProfile?.timeUnknown ? null : pl.house;
            isRetrograde = Boolean(pl.isRetrograde);
          }
        }
        // In Live Sky mode, focus the warm amber-gold natal medallion + degree bracket directly
        // without unexpectedly lighting up a precessed constellation with a different name!
        const planetEnt = ENTITY_SLOTS.PLANET_IDS[bodyName] ?? null;
        const entityIds = activeMode === "birth" && planetEnt != null ? [planetEnt] : [];
        stearnsMargins.focusNatalPlacement?.({
          bodyName,
          signName,
          degFormatted,
          eclLonDeg,
          houseNum,
          isRetrograde,
          entityIds,
          primaryEntityId: activeMode === "birth" ? (planetEnt ?? null) : null,
        });
      } else if (hit && hit.entityIndex != null) {
        const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === hit.entityIndex);
        spawnTapRipple(e, { variant: body?.isRetrograde ? "rx" : "cyan" });
        selectCanonicalTarget(hit.entityIndex, { toggle: true, openDetails: true });
      } else if (isMobileViewport() && activeMobileSheet) {
        // Step down detents smoothly (full -> half -> peek -> close) without abruptly nuking your reading!
        if (sheetDetent === "full") setMobileSheetDetent("half");
        else if (sheetDetent === "half") setMobileSheetDetent("peek");
        else closeMobileSheet();
      } else if (!isMobileViewport() && stearnsMargins.hasActiveReadingContext?.()) {
        collapseFocusedItem();
      } else {
        collapseAllOpenUi();
      }
    }
    primaryPointerId = null;
  }

  // Capture taps landing on #stage OUTSIDE CSS-clipped #poster-viewport-slot (both Guided Tour & Explorer Stage Zoom!)
  const OUTSIDE_TAP_IGNORE_SELECTOR =
    ".guided-tour-top, .guided-tour-caption-stage, .guided-personalize-panel, #guided-personalize-bar, #guided-right-wing, #guided-orrery-portal, #natal-wheel-stage, #reading-nested-nav, #mobile-veil-strip, #top-veil-strip, #st-compass-bar, #compass-drawer, #sky-compass-pill, #sky-compass-arc-label, #sky-focus-pin, #sky-zoom-pill, #btn-fs-reveal-ui, #dune-showing-ribbon, #dune-showing-bar, #dune-showing-modal, #stearns-left, #stearns-right, #top-bar, #mobile-crown, #mobile-view-orb, #mobile-chalk-top-readout, #mobile-chalk-stage-bar, #mobile-horizon-collar-hud, #mobile-compass-stage, #mobile-moments-drawer, #mobile-sources-drawer, #mobile-log-popover, #mobile-edge-timeline, #mobile-edge-timeline-panel, #mobile-glyph-dock, #btn-mobile-dock-glyph, #mobile-sheet, #studio-rail, #fs-control-bar, #fs-tools-dock, #fs-floating-panel, #desktop-sky-context-strip, #desktop-veil-toolbar, #desktop-theme-dropdown, #view-orb-instrument, #desktop-compass-orb, #desktop-calendar-trigger, #desktop-calendar-journal-drawer, #saved-moments-trigger, #saved-moments-drawer, #sky-target-status, #birth-quick-ribbon, #stearns-zoom-overlay, #constellation-overlay, .heavens-drawer-backdrop, #heavens-order-drawer, #heavens-pwa-drawer, #heavens-account-drawer, #heavens-upgrade-veil, #heavens-birth-gate-veil, #theme-preview-whisper, #heavens-shop-bridge, #heavens-webgl-recovery-banner, #mobile-index-sheet, #ob-birth-modal, #ob-app-tour, #ob-sample-pill, #print-studio-overlay, #tarot-intro-overlay, #pathfindr-consent-modal, [role='dialog'], button, a, input, select, textarea, summary";
  let stageOutsideTap = null;

  document.addEventListener("pointerdown", (e) => {
    if (isTarotIntro || isPrintStudioOpen || onboardingController?.isOpen?.() || skySight?.isActive?.()) return;
    if (e.target === canvas) return; // Handled on canvas pointerup after drag/pinch disambiguation
    const hitUi = e.target.closest?.(OUTSIDE_TAP_IGNORE_SELECTOR);
    if (hitUi) return;

    const bounds = engine.getPosterScreenBounds?.();
    if (isClientPointOutsideAperture(e.clientX, e.clientY, bounds, 2)) {
      stageOutsideTap = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }

    if (isGuidedTourOpen) return;
    if (!e.target.closest?.("#poster-viewport-slot, #heavens-canvas")) {
      if (stearnsMargins.hasActiveReadingContext?.()) {
        collapseFocusedItem();
      } else {
        collapseAllOpenUi({ preserveFocusIfIdle: true });
      }
    }
  });

  document.addEventListener("pointerup", (e) => {
    if (!stageOutsideTap || e.pointerId !== stageOutsideTap.pointerId) return;
    const dx = e.clientX - stageOutsideTap.x;
    const dy = e.clientY - stageOutsideTap.y;
    stageOutsideTap = null;
    if (Math.hypot(dx, dy) > 8) return;
    if (isTarotIntro || isPrintStudioOpen || onboardingController?.isOpen?.() || skySight?.isActive?.()) return;
    if (e.target === canvas) return;
    if (e.target.closest?.(OUTSIDE_TAP_IGNORE_SELECTOR)) return;

    if (!handleTapOutsideAperture(e.clientX, e.clientY) && !isGuidedTourOpen) {
      if (stearnsMargins.hasActiveReadingContext?.()) {
        collapseFocusedItem();
      } else {
        collapseAllOpenUi({ preserveFocusIfIdle: true });
      }
    }
  });

  document.addEventListener("pointercancel", (e) => {
    if (stageOutsideTap && e.pointerId === stageOutsideTap.pointerId) {
      stageOutsideTap = null;
    }
  });

  canvas.addEventListener("pointerup", (e) => handlePointerRelease(e, false));
  canvas.addEventListener("pointercancel", (e) => handlePointerRelease(e, true));

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (skySight?.isActive?.()) {
        e.preventDefault();
        return;
      }
      if (isMobileBroadsheet() && !e.ctrlKey && zenithZoom <= 1.02 && currentView === "zenith") {
        return;
      }
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0014);
      if (currentView === "zenith") {
        const minZenithZoom = engine.getLayoutMode?.() === "stage" ? 1.0 : 0.88;
        zenithZoom = Math.max(minZenithZoom, Math.min(10.0, zenithZoom * factor));
        engine.setZoom(zenithZoom);
        clampZenithPanForZoom();
        if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
      } else {
        macroDist = Math.max(0.55, Math.min(2.0, macroDist / factor));
        engine.setMacroOrbit(macroAz, macroEl, macroDist);
      }
    },
    { passive: false }
  );

  canvas.addEventListener("dblclick", (e) => {
    if (skySight?.isActive?.()) return;
    if (constellationInspector.isMobileOverlayOpen()) return;
    const hit = engine.pickAtClientPoint(e.clientX, e.clientY);
    if (hit && hit.entityIndex != null) return;
    resetSkyZoom({ silent: true });
  });

  // Keyboard shortcuts (strictly gated behind focused interactive controls & open modals/drawers)
  function isEditableKeyboardTarget(target) {
    if (!target || typeof target !== "object") return false;
    const tag = target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
    if (target.isContentEditable) return true;
    return Boolean(target.closest?.('[contenteditable="true"], [contenteditable=""]'));
  }

  function isInteractiveKeyboardTarget(target) {
    if (!target || typeof target.closest !== "function") return false;
    return Boolean(
      target.closest(
        'button, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="option"], [role="slider"]'
      )
    );
  }

  function isModalOrOverlayBlockingSkyShortcuts() {
    if (
      isTarotIntro ||
      isPrintStudioOpen ||
      heavensAccount?.isOpen?.() ||
      heavensMembershipVeils?.isUpgradeOpen?.() ||
      heavensMembershipVeils?.isBirthGateOpen?.() ||
      heavensCommerceStudio?.isOpen?.() ||
      heavensPwa?.isOpen?.() ||
      onboardingController?.isOpen?.() ||
      duneShowingController?.isOpen?.() ||
      constellationInspector?.isMobileOverlayOpen?.() ||
      calendarJournalController?.isDesktopOpen?.() ||
      Boolean(activeZoomPane) ||
      mobileIndexOpen
    ) {
      return true;
    }
    const consentModal = document.getElementById("pathfindr-consent-modal");
    if (consentModal && !consentModal.hidden && consentModal.offsetParent !== null) {
      return true;
    }
    const openDialog = document.querySelector('[role="dialog"][aria-modal="true"]:not([hidden])');
    if (openDialog && openDialog.offsetParent !== null) {
      return true;
    }
    return false;
  }

  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    if (isEditableKeyboardTarget(e.target)) return;

    if (e.code === "Escape") {
      if (onboardingController?.isOpen?.()) {
        return;
      } else if (duneShowingController?.isOpen?.()) {
        duneShowingController.close();
      } else if (heavensMembershipVeils?.isUpgradeOpen?.()) {
        heavensMembershipVeils.closeUpgrade();
      } else if (heavensMembershipVeils?.isBirthGateOpen?.()) {
        heavensMembershipVeils.closeBirthGate();
      } else if (heavensAccount.isOpen()) {
        heavensAccount.close();
      } else if (heavensCommerceStudio.isOpen()) {
        heavensCommerceStudio.close();
      } else if (heavensPwa.isOpen()) {
        heavensPwa.close();
      } else if (isPrintStudioOpen) {
        closePrintStudio();
      } else if (isGuidedTourOpen) {
        closeGuidedTour();
      } else if (constellationInspector.isMobileOverlayOpen()) {
        constellationInspector.closeOverlay();
      } else if (skySight?.isActive?.()) {
        skySight.exit();
      } else if (isFullScreenMode && isFsPureSky) {
        setFsPureSky(false);
      } else if (compassState.active) {
        setCompassMeasureActive(false);
      } else if (mobileIndexOpen) {
        openMobileIndex(false);
      } else if (sheetNav.level === 2 || stearnsMargins.hasActiveReadingContext?.()) {
        collapseFocusedItem();
      } else if (activeMobileSheet) {
        closeMobileSheet();
      } else if (calendarJournalController?.isDesktopOpen?.()) {
        calendarJournalController.closeDesktop();
      } else if (activeFsPanel) {
        closeFsFloatingPanel();
      } else if (activeDemo) {
        clearSkyDemo();
      } else if (placePopoverOpen) {
        setPlacePopoverOpen(false);
      } else if ((appView === "wheel" || showWheelOverlay) && (() => {
        const wSt = natalWheelController?.getState?.();
        return Boolean(wSt?.selectedBodyId || wSt?.selectedAspectId || wSt?.selectedSignIndex !== null);
      })()) {
        natalWheelController.clearSelection();
        stearnsMargins.clearReadingContext?.();
      } else if (appView === "wheel") {
        setAppView("sky");
      } else if (showWheelOverlay) {
        showWheelOverlay = false;
        refreshMarkerLayerOverlay();
        syncNatalWheel({ force: true });
      } else if (stearnsMargins.isAnyPanelExpanded?.()) {
        stearnsMargins.collapseAllExpanded();
        soundEngine.play("panelClose");
      } else if (activeZoomPane) {
        closeZoomPlate();
      } else if (menuOpen) setMenuOpen(false);
      else if (isFullScreenMode && !isDesktopChalkboardLocked()) setFullScreenMode(false);
      else if (zenithZoom > 1.06) resetSkyZoom();
      else if (engine.focus.isActive() || atlasStack.length > 0) clearAllIsolation();
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isModalOrOverlayBlockingSkyShortcuts()) return;

    if (e.code === "Space") {
      if (isInteractiveKeyboardTarget(e.target) || isInteractiveKeyboardTarget(document.activeElement)) return;
      if (skySight?.isActive?.()) return;
      e.preventDefault();
      if (isGuidedTourOpen) {
        if (guidedState.playing) pauseGuidedTour();
        else resumeGuidedTour();
      } else {
        setPlaying(!isPlaying);
      }
    } else if (e.key === "[") {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      setSpeedIndex(speedIndex - 1);
    } else if (e.key === "]") {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      setSpeedIndex(speedIndex + 1);
    } else if (e.code === "KeyM") {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      if (!isFullScreenMode && isDrawerMode()) setMenuOpen(!menuOpen);
    } else if (e.code === "KeyF") {
      if (skySight?.isActive?.() || isMobileViewport()) return;
      e.preventDefault();
      if (isGuidedTourOpen) toggleGuidedFullscreen();
      else if (isDesktopChalkboardLocked()) {
        if (!isFullScreenMode) setFullScreenMode(true, { requestBrowserFs: true });
        else if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        } else if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      }
      else setFullScreenMode(!isFullScreenMode);
    } else if (e.code === "KeyV") {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      const idx = SKY_VEIL_ORDER.indexOf(skyVeilMode);
      setSkyVeilMode(SKY_VEIL_ORDER[(idx + 1) % SKY_VEIL_ORDER.length]);
    } else if (e.code === "KeyP") {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      selectFrame(engine.getLayoutMode() === "plate" ? "stage" : "plate");
    } else if (e.code === "KeyH" && isFullScreenMode) {
      if (skySight?.isActive?.() || isGuidedTourOpen) return;
      e.preventDefault();
      setFsPureSky(!isFsPureSky);
    } else if (
      skySight?.isActive?.() &&
      !onboardingController?.isOpen?.() &&
      !constellationInspector.isMobileOverlayOpen() &&
      (e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "ArrowUp" || e.code === "ArrowDown")
    ) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 3;
      if (e.code === "ArrowLeft") skySight.nudgeSimulatedAim(-step, 0, 0);
      else if (e.code === "ArrowRight") skySight.nudgeSimulatedAim(step, 0, 0);
      else if (e.code === "ArrowUp") skySight.nudgeSimulatedAim(0, step, 0);
      else skySight.nudgeSimulatedAim(0, -step, 0);
    }
  });

  window.addEventListener("resize", () => {
    cachedVernierTrackW = 0;
    if (isDesktopChalkboardLocked() && !isTarotIntro && !isFullScreenMode) {
      setFullScreenMode(true, { requestBrowserFs: false, silent: true });
    }
    syncMarginBounds();
    engine.resize();
    syncGuidedOrreryBounds();
    syncVernierNeedle(renderedOffset);
    syncMobileStageShift();
    if (constellationInspector.isOpen()) constellationInspector.refresh();
    if (activeZoomPane === "inset") stearnsMargins.renderZoomClusterInset();
    skySight?.handleResize?.();
  });

  // ---------------------------------------------------------------------------
  // First-User Onboarding, Replayable App Tour & Personalized Leda Adapter
  // ---------------------------------------------------------------------------
  const ledaPersonalizer = createPersonalizedLedaAdapter({
    entitlements: heavensEntitlements,
    getBirthProfile: () => birthProfile,
    getObserverLocation: () => localProfile,
    getDisplayName: () => birthProfile?.firstName || "",
    getNatalChart: () => natalChart,
    getDailyBrief: () => currentDailyBrief,
    getSkyState: () => currentSkyState,
    getCatalogs: () => catalogs,
    getMonthlyOutlook: () => {
      const jdNow = currentSkyState?.timeState?.jdUtc ?? localBaseTime.jdUtc;
      const alerts = scanOutlookAlerts(jdNow, 30, catalogs, natalChart);
      return { rangeId: "monthly", rangeDays: 30, days: 30, alerts };
    },
  });

  function openPersonalizedLeda(mode = LEDA_SESSION_MODES.DAILY_LEDA, opts = {}) {
    const compiled = ledaPersonalizer.compileTrack(mode, opts);
    if (!compiled || compiled.access?.locked) {
      // On iOS, never open the Pathfindr Pass IAP sheet for an unshipped daily_ai_oracle tier (Apple 2.1 / 3.1.1)
      if (isNativeIOS()) {
        openGuidedTour(0);
        return { opened: false, locked: true, compiled };
      }
      openUpgradeDrawer({ featureKey: "daily_ai_oracle" });
      return { opened: false, locked: true, compiled };
    }
    if (isTarotIntro) {
      enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
    }
    openGuidedTour(0, { lessonsOverride: [compiled] });
    stateBus.dispatch(ACTION_TYPES.SET_LEDA_STATE, {
      mode,
      beatId: guidedState.activeBeatId,
      caption: guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : "",
      vetoVerdict: compiled?.truthAudit?.verdict || "pass",
      activePersonaId: resolveActivePersonaId(),
      activeMode: "guided",
      truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    });
    return { opened: true, locked: false, compiled };
  }

  let tourSavedTimelineState = null;
  function restoreTourTimelineStateIfNeeded() {
    if (!tourSavedTimelineState) return;
    const snap = tourSavedTimelineState;
    tourSavedTimelineState = null;
    outlookRangeId = snap.outlookRangeId;
    if (timelineSpan !== snap.timelineSpan) {
      setTimelineSpan(snap.timelineSpan, { bypassGate: true });
    }
    if (Number.isFinite(snap.renderedOffset)) {
      targetOffset = snap.renderedOffset;
      applySkyAtContinuousOffset(snap.renderedOffset, false, true);
      engine.snapLabelMotion();
    }
    if (snap.wasPlaying && !isPlaying) {
      setPlaying(true);
    } else if (!snap.wasPlaying && isPlaying) {
      setPlaying(false);
    }
  }

  let tourActivatedDemo = false;
  let tourActivatedCompass = false;
  let tourActivated3dPreview = false;

  function cleanupTourTransientDemos({ keepCompass = false, keepAspectDemo = false, keep3d = false } = {}) {
    if (!keepCompass && tourActivatedCompass) {
      tourActivatedCompass = false;
      if (compassState.active) setCompassMeasureActive(false, { silent: true });
    }
    if (!keepAspectDemo && tourActivatedDemo) {
      tourActivatedDemo = false;
      clearSkyDemo({ preservePersonalOverlay: true });
      const backBtn = document.getElementById("btn-reading-back");
      const nestedNav = document.getElementById("reading-nested-nav");
      if (backBtn && nestedNav && !nestedNav.hidden) {
        backBtn.click();
      }
    }
    if (!keep3d && tourActivated3dPreview) {
      tourActivated3dPreview = false;
      if (appView === "relief3d") setAppView("sky");
    }
  }

  function formatSignDegreeShort(placement) {
    if (!placement) return "\u2014";
    const deg = Number.isFinite(placement.degInSign) ? `${Math.floor(placement.degInSign)}\u00b0 ` : "";
    return `${deg}${placement.name || placement.sign || ""}`.trim() || "\u2014";
  }

  function computeMobileTourSheetHeightPx() {
    const metrics = snapshotMobileSheetMetrics();
    const crownEl = document.getElementById("mobile-crown");
    const crownRect = crownEl ? crownEl.getBoundingClientRect() : null;
    const crownBottom = crownRect && crownRect.bottom > 20 ? Math.ceil(crownRect.bottom) : 48;
    const tourCardEl = document.querySelector("#ob-app-tour .ob-tour-card");
    const cardRect = tourCardEl ? tourCardEl.getBoundingClientRect() : null;
    const estCardH = cardRect && cardRect.height > 80 ? Math.ceil(cardRect.height) : 225;
    const topClearance = crownBottom + 4 + estCardH + 10;
    const availH = Math.floor(metrics.vh - metrics.dockH - topClearance);
    return Math.max(metrics.half, Math.min(metrics.full, availH));
  }

  onboardingController = createOnboardingTourController({
    isUserSignedIn: () => isAuthSignedInNow(),
    onApplyBirthProfile: (profileObj) => {
      const sample = Boolean(profileObj?.isSample);
      if (sample) {
        hasUnsavedGuestBirth = false;
        clearPendingGuestBirthProfile();
        applyBirthProfileUpdate(
          {
            ...DEFAULT_BIRTH_PROFILE,
            firstName: "",
            ianaTz: DEFAULT_BIRTH_PROFILE.ianaTz,
            isSample: true,
            timeUnknown: Boolean(DEFAULT_BIRTH_PROFILE.timeUnknown),
          },
          { isSample: true, persistLocal: false, skipServerSync: true }
        );
      } else if (profileObj?.isUnsavedGuestCast || (!isAuthSignedInNow() && loadSavedBirthCharts().length === 0)) {
        hasUnsavedGuestBirth = true;
        applyBirthProfileUpdate(profileObj, {
          isSample: false,
          persistLocal: false,
          skipServerSync: true,
        });
        stashPendingGuestBirthProfile(birthProfile);
        setTimeout(() => triggerConsentPromptIfNeeded(), 450);
        if (activeMode !== "birth") {
          setMode("birth", { bypassGate: true, autoFocusNatal: true });
        }
        syncBirthSaveButtons();
      } else {
        hasUnsavedGuestBirth = false;
        clearPendingGuestBirthProfile();
        applyBirthProfileUpdate(profileObj, {
          isSample: false,
          persistLocal: true,
          skipServerSync: true,
        });
      }
    },
    getActiveBirthProfile: () => ({
      ...birthProfile,
      isSample: Boolean(isSampleBirthProfile),
    }),
    getSavedCharts: () => loadSavedClientCharts(),
    getMaxSavedCharts: () => getMaxSavedBirthCharts(heavensEntitlements),
    onRequestAddChart: () => {
      const gate = canAddAnotherBirthChart({ showUi: true, closeBirthModalOnUpgrade: true });
      return gate.ok;
    },
    onSaveNewChart: (profileObj) => {
      if (!profileObj || !profileObj.dateStr) return { ok: false, reason: "invalid_chart" };
      const gate = canAddAnotherBirthChart({ showUi: true, closeBirthModalOnUpgrade: true });
      if (!gate.ok) return gate;

      const chartLabel = String(profileObj.firstName || "").trim()
        || String(profileObj.titleLocation || "").trim()
        || `Chart (${profileObj.dateStr})`;
      const entry = {
        ...profileObj,
        chartId: undefined,
        firstName: chartLabel,
        isSample: false,
      };
      const upRes = upsertSavedBirthChart(entry, { maxCharts: gate.maxCharts });
      if (!upRes.ok) {
        if (upRes.reason === "limit_reached") {
          const msg = `${upRes.charts.length} / ${gate.maxCharts} saved \u2014 remove a chart to add another`;
          showShareToast(msg);
          return { ok: false, reason: "limit_reached", message: msg };
        }
        return upRes;
      }
      if (birthFirstNameInput) birthFirstNameInput.value = upRes.chart.firstName || chartLabel;
      applyBirthProfileUpdate(upRes.chart, {
        isSample: false,
        persistLocal: true,
        skipServerSync: true,
      });
      syncShowcaseAndClientPills("");
      soundEngine.play("tapSoft");
      return { ok: true, chart: upRes.chart };
    },
    onSelectSavedChart: (chartObj) => {
      if (!chartObj || !chartObj.dateStr) return;
      if (birthFirstNameInput) birthFirstNameInput.value = chartObj.firstName || "";
      applyBirthProfileUpdate(
        { ...chartObj, isSample: false },
        { isSample: false, persistLocal: true, skipServerSync: true }
      );
      syncShowcaseAndClientPills("");
      soundEngine.play("tapSoft");
    },
    onDeleteSavedChart: (chartObj) => handleDeleteSavedBirthChart(chartObj),
    onModalClosedCleanly: ({ returnToTonight = false } = {}) => {
      if (activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
      mobileInstruments?.closeAllPopovers?.();
      if (returnToTonight && activeMode !== "local") {
        setMode("local");
      }
    },
    onClearLocalBirthProfile: () => {
      hasUnsavedGuestBirth = false;
      clearPendingGuestBirthProfile();
      clearLocalBirthProfile();
      if (guidedPersonalizeNameEl) guidedPersonalizeNameEl.value = "";
      applyBirthProfileUpdate(
        {
          ...DEFAULT_BIRTH_PROFILE,
          firstName: "",
          ianaTz: DEFAULT_BIRTH_PROFILE.ianaTz,
          isSample: true,
          timeUnknown: Boolean(DEFAULT_BIRTH_PROFILE.timeUnknown),
        },
        { isSample: true, persistLocal: false, skipServerSync: true }
      );
    },
    getNatalSummary: () => ({
      sunLabel: formatSignDegreeShort(natalChart?.sunSign),
      moonLabel: formatSignDegreeShort(natalChart?.moonSign),
      risingLabel: birthProfile?.timeUnknown
        ? "Requires birth minute"
        : formatSignDegreeShort(natalChart?.risingSign),
      birthStampText: `${formatBirthPlateDate(birthProfile.dateStr)} \u00b7 ${birthProfile.label || birthProfile.locationName || ""}`,
      timeUnknown: Boolean(birthProfile?.timeUnknown),
      isSample: Boolean(isSampleBirthProfile),
    }),
    getDefaultLocation: () => ({
      label: localProfile.label || "Maui, Hawai\u02BBi",
      locationName: localProfile.locationName || MAUI_BENCHMARK.locationName,
      titleLocation: localProfile.titleLocation || MAUI_BENCHMARK.titleLocation,
      latDeg: localProfile.latDeg,
      lonDeg: localProfile.lonDeg,
      ianaTz: localProfile.ianaTz || "Pacific/Honolulu",
      tzOffsetStr: localProfile.tzOffsetStr,
      tzLabel: localProfile.tzLabel,
    }),
    getHostUiState: () => ({
      activeMode,
      activePresetId,
      skyVeilMode,
      appView,
      isPlaying,
      timelineSpan,
      compassActive: Boolean(compassState.active),
      hasActiveAspectDemo: Boolean(activeDemo && !compassState.active),
      calendarJournalOpen: Boolean(
        isMobileViewport()
          ? activeMobileSheet === "journal"
          : calendarJournalController?.isDesktopOpen?.()
      ),
      calendarJournalView: calendarJournalController?.getState?.()?.view || "calendar",
    }),
    onEnterExplorer: () => {
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
      }
    },
    onSetSkyMode: (mode) => {
      if (mode === "birth" || mode === "local") {
        setMode(mode);
      }
    },
    onSelectPreset: (presetId) => {
      if (presetId) selectPreset(presetId, { bypassGate: true });
    },
    onSetSkyVeil: (veil) => {
      if (veil) setSkyVeilMode(veil, { bypassGate: true });
    },
    onSetAppView: (nextView) => {
      if (nextView === "relief3d" || nextView === "sky") {
        tourActivated3dPreview = nextView === "relief3d";
        setAppView(nextView);
      }
    },
    onTogglePlay: (forcePlaying) => {
      if (!tourSavedTimelineState) {
        tourSavedTimelineState = {
          timelineSpan,
          outlookRangeId,
          renderedOffset,
          wasPlaying: isPlaying,
        };
      }
      const next = typeof forcePlaying === "boolean" ? forcePlaying : !isPlaying;
      setPlaying(next);
    },
    onToggleCompass: () => {
      const next = !compassState.active;
      tourActivatedCompass = next;
      setCompassMeasureActive(next);
    },
    onSnapTourScript: (stepId) => {
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
      }
      if (appView !== "sky" && stepId !== "themes-veils") {
        setAppView("sky");
      }
      const isCompassStep = stepId === "compass-astronomy" || stepId === "compass-explore";
      const isReadingStep = stepId === "daily-reading" || stepId === "reading-aspects";
      const isChartStep = stepId === "birth-chart";
      const isSkyKeyStep = stepId === "sky-key";
      const isCalendarJournalStep = stepId === "calendar-journal";

      if (stepId === "timeline-speed" || isCalendarJournalStep) {
        if (activeMode !== "local") setMode("local");
      }
      if (isMobileViewport()) {
        if (stepId !== "themes-veils") mobileInstruments?.closeOrbitalView?.();
        if (stepId !== "skysight-print" && stepId !== "saved-moments") mobileInstruments?.closeSavedMoments?.();
        mobileInstruments?.closeLogMenu?.();
        if (!isCompassStep && compassState.active) {
          setCompassMeasureActive(false, { silent: true });
        }
        if (!isReadingStep && !isChartStep && !isSkyKeyStep && !isCalendarJournalStep && stepId !== "monthly-outlook" && stepId !== "your-sky" && activeMobileSheet) {
          closeMobileSheet({ silent: true });
        }
        return;
      }
      if (stepId !== "themes-veils") {
        desktopInstruments?.closeViewOrb?.();
      }
      if (stepId !== "skysight-print") {
        desktopInstruments?.closeSavedMoments?.();
      }
      if (!isCalendarJournalStep && calendarJournalController?.isDesktopOpen?.()) {
        calendarJournalController.closeDesktop({ silent: true });
      }
      if (!isCompassStep && compassState.active) {
        setCompassMeasureActive(false, { silent: true });
      }
      if (!isReadingStep && !isChartStep && !isSkyKeyStep && activeFsPanel) {
        closeFsFloatingPanel({ silent: true });
      }
    },
    onOpenDesktopPanel: (panelName) => {
      if (isMobileViewport()) return;
      if (!panelName) {
        if (activeFsPanel) closeFsFloatingPanel({ silent: true });
        return;
      }
      if (panelName === "reading" && activeMode !== "local") setMode("local");
      openFsFloatingPanel(panelName, { toggle: false });
    },
    onSetMobileDockExpanded: () => {
      // Mobile bottom dock stays always-visible (Round 9); never collapse it during/after walkthrough
    },
    onOpenReadingPanel: (open = true) => {
      if (isMobileViewport()) {
        if (open) {
          if (activeMode !== "local") setMode("local");
          openMobileSheet("reading", { toggle: false, detent: "full", customHeightPx: computeMobileTourSheetHeightPx() });
        } else if (activeMobileSheet === "reading") {
          closeMobileSheet({ silent: true });
        }
        return;
      }
      if (open) {
        if (activeMode !== "local") setMode("local");
        openFsFloatingPanel("reading", { toggle: false });
      } else if (activeFsPanel === "reading") {
        closeFsFloatingPanel({ silent: true });
      }
    },
    onDemoCompass: (open = true) => {
      if (!open) {
        if (compassState.active) setCompassMeasureActive(false, { silent: true });
        return;
      }
      tourActivatedCompass = true;
      setCompassMeasureActive(true, { silent: true });
      // Pre-populate a real, verified astronomical/planetary pair from currentSkyState via compass-engine.js
      if (!compassState.pointA || !compassState.pointB) {
        const bodies = (currentSkyState?.planets || []).filter((p) => toFiniteNumberOrNull(p.eclLonDeg) !== null);
        let pairA = bodies.find((p) => p.name === "Venus") || bodies[0];
        let pairB = bodies.find((p) => p.name === "Mars") || bodies.find((p) => p.name === "Jupiter") || bodies[1];
        // Prefer tightest live MAJOR Ptolemaic aspect pair first, falling back to any tight aspect
        const MAJOR_SET = new Set(["Conjunction", "Sextile", "Square", "Trine", "Opposition"]);
        let bestMajorOrb = Infinity;
        let bestAnyOrb = Infinity;
        let anyA = null;
        let anyB = null;
        for (let i = 0; i < bodies.length; i += 1) {
          for (let j = i + 1; j < bodies.length; j += 1) {
            const delta = computeEclipticDeltaDeg(bodies[i].eclLonDeg, bodies[j].eclLonDeg);
            const hit = delta !== null ? findCompassAspectForDelta(delta) : null;
            const matchOrb = toFiniteNumberOrNull(hit?.match?.orb);
            const matchName = hit?.match?.name || "";
            if (matchOrb !== null) {
              if (MAJOR_SET.has(matchName) && matchOrb < bestMajorOrb) {
                bestMajorOrb = matchOrb;
                pairA = bodies[i];
                pairB = bodies[j];
              }
              if (matchOrb < bestAnyOrb) {
                bestAnyOrb = matchOrb;
                anyA = bodies[i];
                anyB = bodies[j];
              }
            }
          }
        }
        if (!Number.isFinite(bestMajorOrb) && anyA && anyB) {
          pairA = anyA;
          pairB = anyB;
        }
        if (pairA && pairB) {
          compassState.armedSlot = "A";
          assignCompassPoint({
            kind: "planet",
            sourceKey: `sky:${pairA.name}`,
            bodyName: pairA.name,
            shortName: pairA.name,
            label: pairA.name,
            entityIndex: pairA.entityIndex,
            vec: pairA.j2000Vec || null,
            eclLonDeg: toFiniteNumberOrNull(pairA.eclLonDeg),
            isNatal: false,
          });
          compassState.armedSlot = "B";
          assignCompassPoint({
            kind: "planet",
            sourceKey: `sky:${pairB.name}`,
            bodyName: pairB.name,
            shortName: pairB.name,
            label: pairB.name,
            entityIndex: pairB.entityIndex,
            vec: pairB.j2000Vec || null,
            eclLonDeg: toFiniteNumberOrNull(pairB.eclLonDeg),
            isNatal: false,
          });
        }
      }
    },
    onOpenOrbitalView: (open = true) => {
      if (isMobileViewport()) {
        if (open) mobileInstruments?.openOrbitalView?.();
        else mobileInstruments?.closeOrbitalView?.();
        return;
      }
      if (open) desktopInstruments?.openViewOrb?.();
      else desktopInstruments?.closeViewOrb?.();
    },
    onOpenSavedMoments: (open = true) => {
      if (isMobileViewport()) {
        if (open) mobileInstruments?.openSavedMoments?.();
        else mobileInstruments?.closeSavedMoments?.();
        return;
      }
      if (open) desktopInstruments?.openSavedMoments?.();
      else desktopInstruments?.closeSavedMoments?.();
    },
    onOpenCalendarJournal: (open = true, { view = null } = {}) => {
      if (isMobileViewport()) {
        if (open) {
          if (activeMobileSheet !== "journal") {
            openMobileSheet("journal", { toggle: false, detent: "full", customHeightPx: computeMobileTourSheetHeightPx() });
          } else {
            setMobileSheetDetent("full", { silent: true, customHeightPx: computeMobileTourSheetHeightPx() });
          }
          calendarJournalController?.renderMobile?.({ view: view || "calendar", resetScroll: true });
        } else if (activeMobileSheet === "journal") {
          closeMobileSheet({ silent: true });
        }
        return;
      }
      if (open) {
        if (activeFsPanel) closeFsFloatingPanel({ silent: true });
        calendarJournalController?.openDesktop?.({ view: view || "calendar" });
      } else {
        calendarJournalController?.closeDesktop?.({ silent: true });
      }
    },
    onCleanupTourDemos: () => {
      desktopInstruments?.closeViewOrb?.();
      desktopInstruments?.closeSavedMoments?.();
      calendarJournalController?.closeDesktop?.({ silent: true });
      mobileInstruments?.closeAllPopovers?.();
      cleanupTourTransientDemos({ keepCompass: false, keepAspectDemo: false, keep3d: false });
      restoreTourTimelineStateIfNeeded();
    },
    onDemoTopAspect: () => {
      if (activeDemo && !compassState.active) {
        tourActivatedDemo = false;
        clearSkyDemo({ preservePersonalOverlay: true });
        if (isMobileViewport() && activeMobileSheet === "reading") {
          setMobileSheetDetent("full", { silent: true, customHeightPx: computeMobileTourSheetHeightPx() });
        }
        return;
      }
      if (activeMode !== "local") setMode("local");
      const allRows = Array.from(
        document.querySelectorAll("#st-reading-body .st-transit-row, #mobile-sheet-body .st-transit-row")
      );
      // Prefer a real planetary aspect row (not a retrograde row) so Step 2 traces a live aspect beam!
      const aspectRow = allRows.find(
        (r) => r.dataset.transitKind !== "retrograde" && !/retrograde/i.test(r.textContent || "")
      );
      const firstRow = aspectRow || allRows[0] || null;
      if (firstRow) {
        tourActivatedDemo = true;
        firstRow.click();
        if (isMobileViewport() && activeMobileSheet === "reading") {
          setMobileSheetDetent("peek", { silent: true });
        }
      }
    },
    onLaunchSkySight: () => {
      enterSkySight("a");
    },
    onOpenPrintStudio: () => {
      openCelestialStorefront();
    },
    onSelectDesktopView: (stepId) => {
      if (isMobileViewport()) return;
      const isCompassStep = stepId === "compass-astronomy" || stepId === "compass-explore";
      const isReadingStep = stepId === "daily-reading" || stepId === "reading-aspects";
      cleanupTourTransientDemos({
        keepCompass: isCompassStep,
        keepAspectDemo: isReadingStep,
        keep3d: stepId === "themes-veils",
      });
      if (isReadingStep && activeMode !== "local") {
        setMode("local");
      }
      if (stepId === "monthly-outlook") {
        if (isDrawerMode()) {
          setMenuOpen(true);
          setDrawerPane("natal");
        }
        stearnsMargins.setTransitsExpanded?.(true);
        if (stTransitsPlateEl) {
          stTransitsPlateEl.hidden = false;
          renderOutlookAlerts();
          stTransitsPlateEl.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        }
      } else {
        if (stepId !== "timeline-speed") {
          restoreTourTimelineStateIfNeeded();
        }
        if (stTransitsPlateEl && !stTransitsPlateEl.hidden) {
          stearnsMargins.setTransitsExpanded?.(false);
          stTransitsPlateEl.hidden = true;
        }
        if (stepId === "your-sky" || stepId === "birth-chart") {
          document.getElementById("st-natal-plate")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        } else if (isReadingStep) {
          document.getElementById("st-reading-plate")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        } else if (stepId === "compass-astronomy" || stepId === "sky-key") {
          document.getElementById("st-ephemeris-plate")?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
        }
      }
    },
    onOpenMobileDock: (panelName) => {
      if (!isMobileViewport()) return;
      cleanupTourTransientDemos({
        keepCompass: false,
        keepAspectDemo: panelName === "reading",
        keep3d: false,
      });
      if (panelName === "reading" && activeMode !== "local") {
        setMode("local");
      }
      if (panelName !== "time") restoreTourTimelineStateIfNeeded();
      if (panelName) {
        openMobileSheet(panelName, {
          toggle: false,
          detent: panelName === "time" ? "half" : "full",
          customHeightPx: panelName === "time" ? null : computeMobileTourSheetHeightPx(),
        });
      }
    },
    onCloseMobileDock: () => {
      if (!isMobileViewport()) return;
      cleanupTourTransientDemos({ keepCompass: false, keepAspectDemo: false, keep3d: false });
      restoreTourTimelineStateIfNeeded();
      if (activeMobileSheet) closeMobileSheet({ silent: true });
    },
    onSelectOutlookRange: (rangeId) => {
      if (!tourSavedTimelineState) {
        tourSavedTimelineState = {
          timelineSpan,
          outlookRangeId,
          renderedOffset,
          wasPlaying: isPlaying,
        };
      }
      if (isPlaying) setPlaying(false);
      outlookRangeId = rangeId === "monthly" ? "monthly" : (rangeId === "yearly" ? "yearly" : (rangeId === "daily" ? "daily" : "weekly"));
      if (rangeId === "monthly") setTimelineSpan("30d", { bypassGate: true });
      else if (rangeId === "weekly") setTimelineSpan("7d", { bypassGate: true });
      else if (rangeId === "daily") setTimelineSpan("24h", { bypassGate: true });
      renderOutlookAlerts();
    },
    onTourClose: () => {
      if (activeFsPanel) closeFsFloatingPanel({ silent: true });
      desktopInstruments?.closeViewOrb?.();
      desktopInstruments?.closeSavedMoments?.();
      mobileInstruments?.closeAllPopovers?.();
      cleanupTourTransientDemos({ keepCompass: false, keepAspectDemo: false, keep3d: false });
      restoreTourTimelineStateIfNeeded();
      if (activeMode === "birth" && !isTarotIntro) {
        setMode("local");
      }
      if (stTransitsPlateEl && !stTransitsPlateEl.hidden) {
        stearnsMargins.setTransitsExpanded?.(false);
        stTransitsPlateEl.hidden = true;
      }
    },
    onLaunchLedaGuide: (profileObj) => {
      if (profileObj?.isSample) {
        const showcase = SHOWCASE_PERSONAS.rowan;
        openPersonalizedTour({
          displayName: showcase.firstName,
          birthProfileOverride: { ...showcase },
          syncAccount: false,
        });
      } else if (profileObj && !profileObj.isSample) {
        openPersonalizedTour({ displayName: profileObj.firstName || "" });
      } else {
        openDefaultGuidedExperience(profileObj || null, { preferVoicedWhenSignedOut: true });
      }
    },
    onLaunchSampleGuide: () => {
      const showcase = SHOWCASE_PERSONAS.rowan;
      openPersonalizedTour({
        displayName: showcase.firstName,
        birthProfileOverride: { ...showcase },
        syncAccount: false,
      });
    },
    onOpenPersonalizedLedaPreview: () => {
      const tracks = ledaPersonalizer.getAvailableTracks();
      const dailyTrack = tracks.find((t) => t.mode === LEDA_SESSION_MODES.DAILY_LEDA);
      if (dailyTrack?.allowed) {
        openPersonalizedLeda(LEDA_SESSION_MODES.DAILY_LEDA);
      } else if (isNativeIOS()) {
        openGuidedTour(0);
      } else {
        openUpgradeDrawer({ featureKey: "daily_ai_oracle" });
      }
    },
    isMobileViewport,
  });

  // ---------------------------------------------------------------------------
  // Desktop-Only Chalkboard Instrument Suite (Orbital View, Brass Compass Flex,
  // Keepsake Saved Moments Drawer & Persistent Foundational Sky Context Strip)
  // ---------------------------------------------------------------------------
  // Shared single-source-of-truth Saved Moment restoration (used by Desktop & Mobile Restore AND Print Keepsake!)
  function restoreSavedSkyMoment(moment, { silent = false } = {}) {
    if (!moment) return;
    if (moment.presetId) selectPreset(moment.presetId);
    if (moment.skyVeil) setSkyVeilMode(moment.skyVeil === "all" ? "figures" : moment.skyVeil);
    if (moment.mode === "birth" || moment.mode === "local") setMode(moment.mode);
    const lat = toFiniteNumberOrNull(moment.latDeg);
    const lon = toFiniteNumberOrNull(moment.lonDeg);
    if (moment.mode !== "birth" && lat !== null && lon !== null) {
      userManuallyPickedLocation = true;
      applyLocalLocation({
        label: moment.locationLabel || "Saved Sky",
        locationName: String(moment.locationLabel || "SAVED SKY").toUpperCase(),
        titleLocation: String(moment.locationLabel || "SAVED SKY").split(",")[0].toUpperCase(),
        latDeg: lat,
        lonDeg: lon,
        ianaTz: moment.ianaTz || null,
      });
    }
    if (moment.timestampIso && moment.mode !== "birth") {
      const dt = new Date(moment.timestampIso);
      if (!Number.isNaN(dt.getTime())) {
        // Ensure 24h minute-based timeline span so minutes are never passed to a days-based 7d/30d scrubber!
        if (isMultiDayMode()) {
          setTimelineSpan("24h");
        }
        const ianaTz = moment.ianaTz || localProfile.ianaTz || null;
        let targetDateStr = dt.toISOString().slice(0, 10);
        let targetTimeStr = dt.toISOString().slice(11, 19);
        let tzInfo = resolveTimezoneForDate(ianaTz, targetDateStr, localProfile.lonDeg, targetTimeStr);
        // Derive exact local calendar date & time in the observer's timezone when Intl supports ianaTz
        if (ianaTz && typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
          try {
            const parts = new Intl.DateTimeFormat("en-CA", {
              timeZone: ianaTz,
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: false,
            }).formatToParts(dt);
            const y = parts.find((p) => p.type === "year")?.value;
            const m = parts.find((p) => p.type === "month")?.value;
            const d = parts.find((p) => p.type === "day")?.value;
            const hhRaw = parts.find((p) => p.type === "hour")?.value;
            const miRaw = parts.find((p) => p.type === "minute")?.value;
            const ssRaw = parts.find((p) => p.type === "second")?.value;
            if (y && m && d) {
              targetDateStr = `${y}-${m}-${d}`;
              const hh = hhRaw != null ? String(Number(hhRaw) % 24).padStart(2, "0") : "00";
              const mi = miRaw != null ? String(Number(miRaw) % 60).padStart(2, "0") : "00";
              const ss = ssRaw != null ? String(Number(ssRaw) % 60).padStart(2, "0") : "00";
              targetTimeStr = `${hh}:${mi}:${ss}`;
              tzInfo = resolveTimezoneForDate(ianaTz, targetDateStr, localProfile.lonDeg, targetTimeStr);
            }
          } catch {
            // Fall back to UTC date string + resolved offset
          }
        }
        localProfile = {
          ...localProfile,
          dateStr: targetDateStr,
          timeStr: "00:00:00",
          tzOffsetStr: tzInfo.tzOffsetStr,
          tzLabel: tzInfo.tzLabel,
        };
        localBaseTime = computeTimeState(
          localProfile.dateStr,
          localProfile.timeStr,
          localProfile.tzOffsetStr,
          localProfile.lonDeg
        );
        const baseUtcMs = Date.parse(`${localProfile.dateStr}T00:00:00${localProfile.tzOffsetStr || "+00:00"}`);
        if (Number.isFinite(baseUtcMs)) {
          const diffMin = Math.max(0, Math.min(1439.9, (dt.getTime() - baseUtcMs) / 60000));
          if (Number.isFinite(diffMin)) {
            lastLocalMinuteOfDay = diffMin;
            targetOffset = diffMin;
            renderedOffset = diffMin;
            syncScrubberBounds();
            applySkyAtContinuousOffset(diffMin, false, true);
          }
        }
      }
    }
    if (typeof moment.isPaused === "boolean") {
      setPlaying(!moment.isPaused);
    }
    if (Array.isArray(moment.focusedConstellations) && moment.focusedConstellations.length && Array.isArray(catalogs?.meta?.constellations)) {
      const entityIds = [];
      for (const code of moment.focusedConstellations) {
        const con = catalogs.meta.constellations.find(
          (c) => String(c.iauCode || "").toLowerCase() === String(code || "").toLowerCase()
        );
        if (con && Number.isInteger(con.entityIndex)) entityIds.push(con.entityIndex);
      }
      if (entityIds.length) {
        replaceAtlasStack(entityIds, entityIds[0]);
      }
    } else if (Array.isArray(moment.focusedConstellations)) {
      replaceAtlasStack([], null);
    }
    if (!silent) soundEngine.play("viewSwitch");
  }

  // Shared Cross-Platform Text-Size Scaling Engine (Desktop >= 1040px & Mobile <= 1039px)
  const fsTextScaleGroupEl = document.getElementById("fs-text-scale");
  const fsTextDownBtn = document.getElementById("btn-fs-text-down");
  const fsTextUpBtn = document.getElementById("btn-fs-text-up");
  const textScaleController = createTextScaleController({
    rootEl: document.documentElement,
    bodyEl: document.body,
  });
  function syncFsTextScale(scale) {
    const safeScale = Number.isFinite(scale) ? scale : textScaleController.getScale();
    const preset = resolveTextScalePreset(safeScale);
    const pct = Math.round(safeScale * 100);
    const minVal = TEXT_SCALE_PRESETS[0].value;
    const maxVal = TEXT_SCALE_PRESETS[TEXT_SCALE_PRESETS.length - 1].value;
    const atMin = safeScale <= minVal + 0.005;
    const atMax = safeScale >= maxVal - 0.005;
    if (fsTextScaleGroupEl) {
      fsTextScaleGroupEl.dataset.textScale = preset.id;
      fsTextScaleGroupEl.title = `Reading text: ${preset.label} (${pct}%)`;
    }
    if (fsTextDownBtn) {
      fsTextDownBtn.disabled = atMin;
      fsTextDownBtn.setAttribute("aria-disabled", atMin ? "true" : "false");
      fsTextDownBtn.title = atMin
        ? `Smallest reading text (${preset.label} · ${pct}%)`
        : `Smaller reading text (currently ${preset.label} · ${pct}%)`;
    }
    if (fsTextUpBtn) {
      fsTextUpBtn.disabled = atMax;
      fsTextUpBtn.setAttribute("aria-disabled", atMax ? "true" : "false");
      fsTextUpBtn.title = atMax
        ? `Largest reading text (${preset.label} · ${pct}%)`
        : `Larger reading text (currently ${preset.label} · ${pct}%)`;
    }
  }
  textScaleController.applyToDom();
  syncFsTextScale(textScaleController.getScale());
  fsTextDownBtn?.addEventListener("click", () => {
    textScaleController.stepDown();
    soundEngine.play("tapSoft");
  });
  fsTextUpBtn?.addEventListener("click", () => {
    textScaleController.stepUp();
    soundEngine.play("tapSoft");
  });
  textScaleController.subscribe((scale, preset) => {
    syncFsTextScale(scale);
    desktopInstruments?.syncTextScale?.(scale);
    mobileInstruments?.syncTextScale?.(scale, preset?.label || null);
    if (isMobileViewport()) {
      requestAnimationFrame(() => {
        mobileInstruments?.refreshScrollCue?.();
        syncMobileStageShift();
      });
    }
  });

  desktopInstruments = createDesktopInstruments({
    stateBus,
    textScaleController,
    onStepTextScale: (dir) => {
      if (dir > 0) textScaleController.stepUp();
      else textScaleController.stepDown();
      soundEngine.play("tapSoft");
    },
    getSnapshot: () => ({
      presetId: activePresetId,
      skyVeil: skyVeilMode,
      showNatalGold: showMyAspectsOnSky && showGoldMarkers,
      showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
      showAspects: showMyAspectsOnSky && showAspectBeams,
      showWheelOverlay: Boolean(showWheelOverlay),
      appView,
      mode: activeMode === "birth" ? "birth" : "local",
      timeUnknown: Boolean(birthProfile?.timeUnknown),
      isPaused: !isPlaying,
      timestampIso: getCurrentObservationIso(),
      dateStr: activeMode === "birth"
        ? (birthProfile?.dateStr || "")
        : (currentSkyState?.dateStr || localProfile?.dateStr || ""),
      timeStr: activeMode === "birth"
        ? String(birthProfile?.timeStr || "").slice(0, 5)
        : String(currentSkyState?.timeStr || localProfile?.timeStr || "").slice(0, 5),
      exactTime: activeMode === "birth" ? !Boolean(birthProfile?.timeUnknown) : true,
      focusedConstellations: getFocusedIauCodes(),
      printTier: resolveCurrentStorePrintTier(),
      hasFullFolio: heavensEntitlements.hasFeature("unlimited_profiles"),
      locationLabel: activeMode === "birth"
        ? (birthProfile.label || birthProfile.locationName || "Birth Sky")
        : (localProfile.label || localProfile.locationName || "Today's Sky"),
      latDeg: activeMode === "birth" ? birthProfile.latDeg : localProfile.latDeg,
      lonDeg: activeMode === "birth" ? birthProfile.lonDeg : localProfile.lonDeg,
      ianaTz: activeMode === "birth" ? birthProfile.ianaTz : localProfile.ianaTz,
      tzOffsetMin: activeMode === "birth" ? birthBaseTime.tzOffsetMin : localBaseTime.tzOffsetMin,
      summary: timeReadout?.textContent || "",
      clockText: timeReadout?.textContent || "",
      bearingDeg: toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0,
      skyMatrix: currentSkyState?.skyMatrix || null,
      skyMeta: catalogs?.meta || null,
      catalogs,
    }),
    onSelectPreset: (presetId) => {
      return presetId ? selectPreset(presetId) : false;
    },
    onPreviewPresetStart: (presetId) => {
      startLockedThemePreview(presetId, { mode: "hover" });
    },
    onPreviewPresetEnd: () => {
      endLockedThemePreview({ onlyIfMode: "hover" });
    },
    onOpenUpgrade: (info) => {
      openUpgradeDrawer(info || { featureKey: "all_finishes" });
    },
    onSelectVeil: (veilId, meta) => {
      return setSkyVeilMode(meta?.canonicalVeil || (veilId === "all" ? "figures" : veilId));
    },
    onToggleLayer: (layerKey) => {
      if (layerKey === "rx") {
        toggleRetrogradeHighlight();
        return;
      }
      toggleSkyOverlayLayer(layerKey);
      soundEngine.play("tapSoft");
    },
    onSelectView: (viewId) => {
      if (viewId === "tarot" || viewId === "relief3d" || viewId === "sky" || viewId === "wheel") {
        setAppView(viewId);
      }
    },
    onToggleCompass: () => {
      setCompassMeasureActive(!compassState.active);
    },
    onRotateBearing: (deg, opts = {}) => {
      if (opts?.reset) {
        engine.setCompassBearing?.(null);
      } else {
        engine.setCompassBearing?.(deg);
      }
      syncMobileApertureCollar?.();
      syncCompassBearingMirrors();
    },
    onTraversalProgress: ({ active, t, constellation }) => {
      if (!compassState.active) return;
      const nextEntity = active && Number.isInteger(constellation?.entityIndex)
        ? constellation.entityIndex
        : null;
      const prevEntity = compassState.traversal?.entityIndex ?? null;
      const prevActive = Boolean(compassState.traversal?.active);
      compassState.traversal = {
        active: Boolean(active),
        t: active ? toFiniteNumberOrNull(t) : null,
        entityIndex: nextEntity,
        name: active ? String(constellation?.name || "") : "",
      };
      engine.setCompassTraversalProgress?.(
        compassState.traversal.active ? compassState.traversal.t : null,
        compassState.traversal.name
      );
      if (prevActive !== compassState.traversal.active || prevEntity !== nextEntity) {
        syncCompassConstellationSpotlight();
      }
    },
    onSelectConstellation: ({ entityIndex }) => {
      if (compassState.active) {
        // In Compass mode, clicking any traversed constellation illuminates it via onTraversalProgress without exiting Compass!
        soundEngine.play("tapSoft");
        return;
      }
      if (Number.isInteger(entityIndex)) {
        resetFilterFlags();
        replaceAtlasStack([entityIndex], entityIndex);
      }
    },
    onOpenSavedMoments: () => {
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
    onOpenThemeMenu: () => {
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
    onOpenViewOrb: () => {
      calendarJournalController?.closeDesktop?.({ silent: true });
    },
    onRestoreMoment: (moment) => {
      restoreSavedSkyMoment(moment);
    },
    onPrintMoment: (moment) => {
      if (moment) {
        restoreSavedSkyMoment(moment, { silent: true });
      }
      desktopInstruments?.closeSavedMoments?.();
      openCelestialStorefront();
    },
    onSwitchMode: (mode) => {
      if (mode === "birth" || mode === "local") {
        setMode(mode);
        recordMobileUndoSnapshot();
      }
    },
    onOpenLocationPicker: () => {
      if (isFullScreenMode) {
        openFsFloatingPanel("place", { toggle: false });
        if (placeFinishPopover) {
          placeFinishPopover.hidden = false;
          placeFinishPopover.style.display = "block";
        }
      } else {
        setPlacePopoverOpen(true);
      }
      skyLocationInput?.focus?.();
    },
    onOpenTimeline: () => {
      studioRailEl?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
      timeScrubber?.focus?.();
    },
    onOpenBirthEditor: () => {
      if (requiresBirthAccountGate({ intent: "edit_birth" })) {
        heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
        return;
      }
      onboardingController?.openBirthSetup?.({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
    },
    onSaveBirthChart: () => {
      promptSignInToSaveGuestBirth();
    },
  });

  desktopInstruments.mountThemeSelector?.(document.getElementById("desktop-theme-dropdown"));
  desktopInstruments.mountViewOrb(document.getElementById("view-orb-instrument"));
  desktopInstruments.mountVeilToolbar(document.getElementById("desktop-veil-toolbar"));
  desktopInstruments.mountCompassInstrument({
    triggerEl: document.getElementById("desktop-compass-orb"),
    stageEl: document.getElementById("compass-dynamic-stage"),
  });
  desktopInstruments.mountSavedMoments({
    triggerEl: document.getElementById("saved-moments-trigger"),
    drawerEl: document.getElementById("saved-moments-drawer"),
  });
  desktopInstruments.syncViewState({
    presetId: activePresetId,
    skyVeil: skyVeilMode,
    showNatalGold: showMyAspectsOnSky && showGoldMarkers,
    showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
    showAspects: showMyAspectsOnSky && showAspectBeams,
    rxActive: activeDemo?.kind === "retrograde",
    appView,
    mode: activeMode === "birth" ? "birth" : "local",
    themesLocked: !heavensEntitlements.hasFeature("all_finishes"),
  });
  desktopInstruments.syncSkyContext({
    mode: activeMode === "birth" ? "birth" : "local",
    dateTimeLabel: timeReadout?.textContent || "",
    locationLabel: localProfile.label || localProfile.locationName || "",
    birthLabel: formatBirthContextLabel(birthProfile, { includeTime: true }),
    timeUnknown: Boolean(birthProfile?.timeUnknown),
    isUnsavedBirth: Boolean(hasUnsavedGuestBirth && !isSampleBirthProfile && !isAuthSignedInNow()),
    showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
    showNatalGold: showMyAspectsOnSky && showGoldMarkers,
    showAspects: showMyAspectsOnSky && showAspectBeams,
    hasRetrograde: Boolean(getAllLivePlanets(currentSkyState).some((p) => p.isRetrograde)),
  });

  // ---------------------------------------------------------------------------
  // Mobile-Only Chalkboard Instrument Suite (<= 1039px: Mini-Globe Orbital View,
  // Synchronized Top/Bottom Chalkboard, Compact Compass Stage, SkySight Trigger,
  // 2-Step+ Undo, Shared Saved Moments Drawer, & Zoomed/Twisted Horizon Collar)
  // ---------------------------------------------------------------------------
  mobileInstruments = createMobileInstruments({
    stateBus,
    getSnapshot: () => ({
      presetId: activePresetId,
      skyVeil: skyVeilMode,
      showNatalGold: showMyAspectsOnSky && showGoldMarkers,
      showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
      showAspects: showMyAspectsOnSky && showAspectBeams,
      showWheelOverlay: Boolean(showWheelOverlay),
      appView,
      mode: activeMode === "birth" ? "birth" : "local",
      timeUnknown: Boolean(birthProfile?.timeUnknown),
      isPaused: !isPlaying,
      timestampIso: getCurrentObservationIso(),
      dateStr: activeMode === "birth"
        ? (birthProfile?.dateStr || "")
        : (currentSkyState?.dateStr || localProfile?.dateStr || ""),
      timeStr: activeMode === "birth"
        ? String(birthProfile?.timeStr || "").slice(0, 5)
        : String(currentSkyState?.timeStr || localProfile?.timeStr || "").slice(0, 5),
      exactTime: activeMode === "birth" ? !Boolean(birthProfile?.timeUnknown) : true,
      focusedConstellations: getFocusedIauCodes(),
      printTier: resolveCurrentStorePrintTier(),
      hasFullFolio: heavensEntitlements.hasFeature("unlimited_profiles"),
      locationLabel: activeMode === "birth"
        ? (birthProfile.label || birthProfile.locationName || "Birth Sky")
        : (localProfile.label || localProfile.locationName || "Today's Sky"),
      latDeg: activeMode === "birth" ? birthProfile.latDeg : localProfile.latDeg,
      lonDeg: activeMode === "birth" ? birthProfile.lonDeg : localProfile.lonDeg,
      ianaTz: activeMode === "birth" ? birthProfile.ianaTz : localProfile.ianaTz,
      tzOffsetMin: activeMode === "birth" ? birthBaseTime.tzOffsetMin : localBaseTime.tzOffsetMin,
      summary: timeReadout?.textContent || "",
      zoom: toFiniteNumberOrNull(zenithZoom) ?? 1.0,
      bearingDeg: toFiniteNumberOrNull(engine.getCompassBearing?.()) ?? 0,
      readingMode: stearnsMargins?.getReadingMode?.() || "personal",
      skyMatrix: currentSkyState?.skyMatrix || null,
      skyMeta: catalogs?.meta || null,
      catalogs,
    }),
    getApertureState: () => engine.getApertureState?.() || null,
    onSelectPreset: (presetId) => {
      return presetId ? selectPreset(presetId) : false;
    },
    onPreviewPresetStart: (presetId) => {
      startLockedThemePreview(presetId, { mode: "hover" });
    },
    onPreviewPresetEnd: () => {
      endLockedThemePreview({ onlyIfMode: "hover" });
    },
    onOpenUpgrade: (info) => {
      openUpgradeDrawer(info || { featureKey: "all_finishes" });
    },
    onSelectVeil: (veilId, meta) => {
      return setSkyVeilMode(meta?.canonicalVeil || (veilId === "all" ? "figures" : veilId));
    },
    onToggleLayer: (layerKey) => {
      toggleSkyOverlayLayer(layerKey);
      recordMobileUndoSnapshot();
      soundEngine.play("tapSoft");
    },
    onSelectView: (viewId) => {
      if (viewId === "tarot") {
        returnToTarotCard({ fromInApp: true });
      } else if (viewId === "relief3d" || viewId === "sky" || viewId === "wheel") {
        setAppView(viewId);
        recordMobileUndoSnapshot();
      }
    },
    onToggleCompass: (forceActive) => {
      mobileInstruments?.closeAllPopovers?.();
      const next = typeof forceActive === "boolean" ? forceActive : !compassState.active;
      if (next && activeMobileSheet && activeMobileSheet !== "skykey" && activeMobileSheet !== "chart") {
        closeMobileSheet({ silent: true });
      }
      setCompassMeasureActive(next);
    },
    onExpandCompassStage: () => {
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      if (!compassState.active) setCompassMeasureActive(true);
      syncCompassUi({ refreshGrid: false });
    },
    onLocateMoon: () => {
      const moonBody = getAllLivePlanets(currentSkyState).find((p) => p?.name === "Moon")
        || (currentSkyState?.planets || []).find((p) => p?.name === "Moon")
        || null;
      const moonId = moonBody?.entityIndex ?? ENTITY_SLOTS.PLANET_IDS.Moon;
      if (!Number.isInteger(moonId)) return;
      mobileInstruments?.closeAllPopovers?.();
      if (compassState.active) {
        const prefix = activeMode === "birth" ? "Birth " : "Live ";
        assignCompassPoint({
          kind: "sky",
          sourceKey: "sky:Moon",
          bodyName: "Moon",
          label: `${prefix}Moon`,
          entityIndex: moonId,
          vec: moonBody?.j2000Vec || null,
          eclLonDeg: toFiniteNumberOrNull(moonBody?.eclLonDeg),
          signName: moonBody?.zodiac?.name || null,
        });
        return;
      }
      const isVis = Boolean(moonBody?.visible);
      soundEngine.play("planetTap", { planetName: "Moon", isBelowHorizon: !isVis });
      if (activeDemo?.kind === "natal_placement" || activeDemo?.kind === "transit_aspect") {
        clearSkyDemo();
        if (showMyAspectsOnSky && activeMode !== "birth" && !isGuidedTourOpen) {
          applyAmbientPersonalAspects({ keepElapsed: true });
        }
      }
      selectedSkyKeyEntities.clear();
      selectedSkyKeyEntities.add(moonId);
      stearnsMargins.setSelectedSymbols?.([moonId]);
      resetFilterFlags();
      const dualIds = resolvePlanetWithHostStack(moonId);
      replaceAtlasStack(dualIds, moonId);
      if (moonBody && !isVis && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
        const targetLon = toFiniteNumberOrNull(moonBody.eclLonDeg);
        if (targetLon !== null) {
          spinSkyToRevealTarget({ lonDeg: targetLon, vec: moonBody.j2000Vec || null, label: "Moon" });
        }
      }
      recordMobileUndoSnapshot();
    },
    onQuerySkyKeySearch: (query) => {
      const q = String(query || "").trim().toLowerCase();
      if (!q) return [];
      const matches = [];
      for (const item of searchIndex) {
        if (!item || item.kind === "feature") continue;
        const idx = item.searchKey.indexOf(q);
        if (idx === -1) continue;
        const prefixBonus = idx === 0 ? 0 : 10;
        const kindBonus = item.kind === "planet" ? 0 : (item.kind === "constellation" ? 1 : 2);
        matches.push({ item, score: prefixBonus + kindBonus });
      }
      matches.sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label));
      return matches.slice(0, 12).map(({ item }) => ({
        ...item,
        glyphHtml: item.bodyKey
          ? svgBodyGlyph(item.bodyKey, { size: 14, glowing: item.bodyKey === "Sun" || item.bodyKey === "Moon" })
          : "",
      }));
    },
    onPickSkyKeySearchResult: (item, { compassActive: inCompass } = {}) => {
      if (!item) return;
      const isComp = Boolean(inCompass || compassState.active);
      if (isComp) {
        if (item.kind === "planet") {
          const liveBody = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === item.entityIndex || p.name === item.bodyKey || p.name === item.label);
          const bodyName = item.bodyKey || liveBody?.name || item.label || "Planet";
          const prefix = activeMode === "birth" ? "Birth " : "Live ";
          assignCompassPoint({
            kind: "sky",
            sourceKey: `sky:${bodyName}`,
            bodyName,
            label: `${prefix}${bodyName}`,
            entityIndex: item.entityIndex ?? liveBody?.entityIndex ?? null,
            vec: liveBody?.j2000Vec || null,
            eclLonDeg: toFiniteNumberOrNull(liveBody?.eclLonDeg),
            signName: liveBody?.zodiac?.name || null,
          });
          return;
        }
        if (item.kind === "constellation" && Number.isInteger(item.entityIndex)) {
          const conMeta = catalogs?.constellationByEntity?.get(item.entityIndex) || null;
          assignCompassPoint({
            kind: "constellation",
            sourceKey: `con:${item.entityIndex}`,
            bodyName: item.label || conMeta?.name || "Constellation",
            label: item.label || conMeta?.name || "Constellation",
            entityIndex: item.entityIndex,
            vec: conMeta?.centroidJ2000 || null,
            eclLonDeg: null,
            signName: null,
            isNatal: false,
          });
          return;
        }
        if (item.kind === "star" && Number.isInteger(item.starIndex)) {
          const pos = catalogs?.stars?.positions;
          const i3 = item.starIndex * 3;
          const vec = (pos && i3 + 2 < pos.length) ? [pos[i3], pos[i3 + 1], pos[i3 + 2]] : null;
          assignCompassPoint({
            kind: "fixed_star",
            sourceKey: `star:${item.label}`,
            bodyName: item.label,
            label: item.label,
            entityIndex: null,
            starIndex: item.starIndex,
            vec,
            eclLonDeg: null,
            signName: null,
            isNatal: false,
          });
          return;
        }
      }

      // Standard Sky Key locate / focus
      if (activeDemo?.kind === "natal_placement" || activeDemo?.kind === "transit_aspect" || activeDemo?.kind === "retrograde") {
        clearSkyDemo({ preservePersonalOverlay: true });
      }
      if (item.kind === "planet" && Number.isInteger(item.entityIndex)) {
        const body = getAllLivePlanets(currentSkyState).find((p) => p.entityIndex === item.entityIndex || p.name === item.bodyKey);
        const isVis = body ? (body.name === "Sun" ? Boolean(body.visible && currentSkyState?.showSun) : Boolean(body.visible)) : true;
        soundEngine.play("planetTap", { planetName: item.bodyKey || item.label, isBelowHorizon: !isVis });
        selectedSkyKeyEntities.clear();
        selectedSkyKeyEntities.add(item.entityIndex);
        stearnsMargins.setSelectedSymbols?.([item.entityIndex]);
        resetFilterFlags();
        replaceAtlasStack(resolvePlanetWithHostStack(item.entityIndex), item.entityIndex);
        if (body && !isVis && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
          const targetLon = toFiniteNumberOrNull(body.eclLonDeg);
          if (targetLon !== null) spinSkyToRevealTarget({ lonDeg: targetLon, vec: body.j2000Vec || null, label: body.name });
        }
      } else if (item.kind === "constellation" && Number.isInteger(item.entityIndex)) {
        const conMeta = catalogs?.constellationByEntity?.get(item.entityIndex) || null;
        soundEngine.play("tapSoft");
        selectedSkyKeyEntities.clear();
        stearnsMargins.setSelectedSymbols?.([]);
        resetFilterFlags();
        replaceAtlasStack([item.entityIndex], item.entityIndex);
        if (Array.isArray(conMeta?.centroidJ2000) && activeMode === "local" && !isMultiDayMode() && !isGuidedTourOpen) {
          const M = currentSkyState?.skyMatrix || null;
          const ez = M ? (M[2] * conMeta.centroidJ2000[0] + M[5] * conMeta.centroidJ2000[1] + M[8] * conMeta.centroidJ2000[2]) : 1;
          if (ez <= 0) spinSkyToRevealTarget({ vec: conMeta.centroidJ2000, label: conMeta.name || item.label });
        }
      } else if (Number.isInteger(item.entityIndex)) {
        soundEngine.play("tapSoft");
        resetFilterFlags();
        addToAtlasStack(item.entityIndex);
      }
      recordMobileUndoSnapshot();
    },
    onSwapCompass: () => {
      if (!compassState.active || !compassState.pointA || !compassState.pointB) return;
      const tmp = compassState.pointA;
      compassState.pointA = compassState.pointB;
      compassState.pointB = tmp;
      projectCompassDemo({ animateOpen: false });
      syncCompassUi();
      soundEngine.play("tapSoft");
    },
    onClearCompass: () => {
      if (!compassState.active) return;
      compassState.pointA = null;
      compassState.pointB = null;
      compassState.armedSlot = "A";
      compassState.traversal = { active: false, t: null, entityIndex: null, name: "" };
      engine.setCompassTraversalProgress?.(null, "");
      engine.setHorizonPull?.(null);
      if (!isGuidedTourOpen) engine.setGuidedConstellationVeil?.("off");
      projectCompassDemo({ animateOpen: false });
      syncCompassUi();
      soundEngine.play("tapSoft");
    },
    onLaunchSkySight: () => {
      mobileInstruments?.closeAllPopovers?.();
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      enterSkySight("a");
    },
    onUndoSnapshot: (snap) => {
      if (!snap) return;
      isApplyingMobileUndo = true;
      try {
        if (snap.presetId && snap.presetId !== activePresetId) selectPreset(snap.presetId, { bypassGate: true });
        if (snap.mode && snap.mode !== activeMode) setMode(snap.mode, { bypassGate: true });
        if (snap.skyVeil && snap.skyVeil !== skyVeilMode) {
          setSkyVeilMode(snap.skyVeil === "all" ? "figures" : snap.skyVeil, { bypassGate: true });
        }
        if (typeof snap.showLivePlanets === "boolean" || typeof snap.showNatalGold === "boolean" || typeof snap.showAspects === "boolean") {
          showCyanMarkers = Boolean(snap.showLivePlanets);
          showGoldMarkers = Boolean(snap.showNatalGold);
          showAspectBeams = Boolean(snap.showAspects);
          showMyAspectsOnSky = showCyanMarkers || showGoldMarkers || showAspectBeams;
          refreshMarkerLayerOverlay();
        }
        if (typeof snap.showWheelOverlay === "boolean") {
          showWheelOverlay = snap.showWheelOverlay;
          syncNatalWheel?.({ force: true });
        }
        if (snap.appView && snap.appView !== "tarot" && snap.appView !== appView) setAppView(snap.appView);
        const targetZ = toFiniteNumberOrNull(snap.zoom);
        if (targetZ !== null) {
          zenithZoom = Math.max(0.88, Math.min(10.0, targetZ));
          engine.setZoom(zenithZoom);
          clampZenithPanForZoom();
        }
        const targetB = toFiniteNumberOrNull(snap.bearingDeg);
        if (targetB !== null && !skySight?.isActive?.()) {
          const normB = ((targetB % 360) + 360) % 360;
          const isNearNorth = normB < 0.25 || normB > 359.75;
          engine.setCompassBearing?.(isNearNorth ? null : normB);
          syncCompassBearingMirrors();
        }
        if (snap.readingMode) stearnsMargins?.setReadingMode?.(snap.readingMode);
        const targetOff = toFiniteNumberOrNull(snap.offsetMin);
        if (targetOff !== null && Math.abs(targetOff - renderedOffset) > 0.5) {
          targetOffset = targetOff;
          renderedOffset = targetOff;
          applySkyAtContinuousOffset(targetOff, false, true);
        }
        syncFullScreenHud();
        syncMobileApertureCollar();
        soundEngine.play("tapSoft");
      } finally {
        isApplyingMobileUndo = false;
      }
    },
    onRestoreMoment: (moment) => {
      if (!moment) return;
      recordMobileUndoSnapshot();
      restoreSavedSkyMoment(moment);
      if (typeof moment.showLivePlanets === "boolean" || typeof moment.showNatalGold === "boolean" || typeof moment.showAspects === "boolean") {
        if (typeof moment.showLivePlanets === "boolean") showCyanMarkers = moment.showLivePlanets;
        if (typeof moment.showNatalGold === "boolean") showGoldMarkers = moment.showNatalGold;
        if (typeof moment.showAspects === "boolean") showAspectBeams = moment.showAspects;
        showMyAspectsOnSky = showCyanMarkers || showGoldMarkers || showAspectBeams;
        refreshMarkerLayerOverlay();
      }
      const savedZoom = toFiniteNumberOrNull(moment.zoom);
      if (savedZoom !== null) {
        zenithZoom = Math.max(0.88, Math.min(10.0, savedZoom));
        engine.setZoom(zenithZoom);
        clampZenithPanForZoom();
      }
      const savedBearing = toFiniteNumberOrNull(moment.bearingDeg);
      if (savedBearing !== null && !skySight?.isActive?.()) {
        const normB = ((savedBearing % 360) + 360) % 360;
        const isNearNorth = normB < 0.25 || normB > 359.75;
        engine.setCompassBearing?.(isNearNorth ? null : normB);
        if (compassState.active) syncCompassUi({ refreshGrid: false });
      }
      mobileInstruments?.closeSavedMoments?.();
      syncFullScreenHud();
      syncMobileApertureCollar();
    },
    onPrintMoment: (moment) => {
      if (moment) {
        restoreSavedSkyMoment(moment, { silent: true });
      }
      mobileInstruments?.closeSavedMoments?.();
      openCelestialStorefront();
    },
    onSwitchMode: (mode) => {
      if (mode === "birth" || mode === "local") {
        setMode(mode);
        recordMobileUndoSnapshot();
      }
    },
    onSelectConstellation: ({ entityIndex }) => {
      if (Number.isInteger(entityIndex)) {
        resetFilterFlags();
        replaceAtlasStack([entityIndex], entityIndex);
      }
    },
    onReturnToDailyReading: () => {
      collapseFocusedItem({ forceReading: true });
    },
    onClearFocus: () => {
      collapseFocusedItem();
    },
    onResetBearing: () => {
      if (!skySight?.isActive?.()) {
        engine.setCompassBearing?.(null);
        syncMobileApertureCollar();
        syncCompassBearingMirrors();
        recordMobileUndoSnapshot();
        soundEngine.play("tapSoft");
      }
    },
    onOpenLocationPicker: () => {
      mobileInstruments?.closeAllPopovers?.();
      openMobileLocationSheet();
    },
    onOpenTimeline: () => {
      mobileInstruments?.closeAllPopovers?.();
      openMobileSheet("time", { toggle: true });
    },
    onOpenBirthEditor: () => {
      mobileInstruments?.closeAllPopovers?.();
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      if (requiresBirthAccountGate({ intent: "edit_birth" })) {
        heavensMembershipVeils?.openBirthGate?.({ intent: "edit_birth" });
        return;
      }
      onboardingController?.openBirthSetup?.({
        replayTour: false,
        prefillSaved: !isSampleBirthProfile,
        mode: isSampleBirthProfile ? "first" : "edit",
      });
    },
    onSaveBirthChart: () => {
      mobileInstruments?.closeAllPopovers?.();
      promptSignInToSaveGuestBirth();
    },
    onOpenAccount: () => {
      mobileInstruments?.closeAllPopovers?.();
      document.getElementById("btn-mobile-account")?.click?.();
    },
    onOpenManageCharts: () => {
      mobileInstruments?.closeAllPopovers?.();
      heavensAccountRef?.open?.();
      requestAnimationFrame(() => {
        document.getElementById("account-saved-charts-row")?.scrollIntoView?.({ behavior: "smooth", block: "center" });
      });
    },
    onLaunchGuide: () => {
      mobileInstruments?.closeAllPopovers?.();
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      openDefaultGuidedExperience();
    },
    onReplayTour: () => {
      mobileInstruments?.closeAllPopovers?.();
      if (activeMobileSheet) closeMobileSheet({ silent: true });
      onboardingController?.primeAudioFromGesture?.();
      onboardingController?.startAppTour?.();
    },
    onToggleSound: () => {
      document.getElementById("btn-mobile-sound")?.click?.();
      mobileInstruments?.syncViewState?.({ soundMuted: soundEngine?.isMuted?.() ?? false });
    },
    onToggleSearch: () => {
      mobileInstruments?.closeAllPopovers?.();
      document.getElementById("btn-mobile-search-toggle")?.click?.();
    },
    onOpenPrivacy: () => {
      mobileInstruments?.closeAllPopovers?.();
      if (typeof window.PathfindrConsent?.showPreferences === "function") {
        window.PathfindrConsent.showPreferences({ mode: "settings" });
      } else {
        showShareToast("Privacy settings are available in Account settings.");
      }
    },
    onOpenPrintStudio: () => {
      mobileInstruments?.closeAllPopovers?.();
      openCelestialStorefront();
    },
    onShareCard: () => {
      mobileInstruments?.closeAllPopovers?.();
      shareTarotCard();
    },
    onStepTextScale: (dir) => {
      if (dir > 0) textScaleController.stepUp();
      else textScaleController.stepDown();
      soundEngine.play("tapSoft");
    },
    onChangeTextScale: (scale) => {
      textScaleController.setScale(scale);
    },
    onCloseSheet: () => {
      closeMobileSheet();
    },
    onTogglePlay: () => {
      setPlaying(!isPlaying);
      soundEngine.play("tapSoft");
    },
    onJumpNow: () => {
      jumpToLiveNow();
      syncVernierNeedle(renderedOffset);
    },
    onSelectTimelineSpan: (span) => {
      if (!setTimelineSpan(span)) return;
      syncVernierNeedle(renderedOffset);
      soundEngine.play("tapSoft");
    },
    onScrubStart: () => {
      mobileInstruments._isEdgeScrubbing = true;
      mobileInstruments._wasPlayingBeforeScrub = Boolean(isPlaying);
      if (isPlaying) setPlaying(false);
    },
    onScrubEnd: () => {
      mobileInstruments._isEdgeScrubbing = false;
      applySkyAtContinuousOffset(targetOffset, false, true);
      if (mobileInstruments._wasPlayingBeforeScrub) {
        mobileInstruments._wasPlayingBeforeScrub = false;
        setPlaying(true);
      }
    },
    onScrubFraction: (frac) => {
      const f = toFiniteNumberOrNull(frac);
      if (f === null || !timeScrubber) return;
      const mn = toFiniteNumberOrNull(timeScrubber.min) ?? 0;
      const mx = toFiniteNumberOrNull(timeScrubber.max) ?? 1440;
      const clampedF = Math.max(0, Math.min(1, f));
      const nextVal = mn + clampedF * (mx - mn);
      if (isPlaying && !mobileInstruments._wasPlayingBeforeScrub) setPlaying(false);
      // Set targetOffset ONLY and let the 60fps exponential damping loop smoothly interpolate renderedOffset!
      targetOffset = nextVal;
      timeScrubber.value = String(nextVal);
      syncVernierNeedle(nextVal);
    },
    onDrawerStateChange: ({ open }) => {
      if (open && compassState.active) {
        setCompassMeasureActive(false, { silent: true });
      }
      if (open && activeMobileSheet) {
        closeMobileSheet({ silent: true });
      }
      syncMobileStageShift();
    },
    onRequestGeolocation: () => {
      return new Promise(async (resolve) => {
        const handleCoords = async (pos) => {
          const lat = toFiniteNumberOrNull(pos?.coords?.latitude);
          const lon = toFiniteNumberOrNull(pos?.coords?.longitude);
          if (lat === null || lon === null) {
            resolve(false);
            return;
          }
          userManuallyPickedLocation = true;
          const todayIso = formatLocalDateIso(new Date());
          let resolvedProfile = null;
          if (isNativeIOS()) {
            // Keep live GPS 100% on-device on iOS using bundled worldwide cities gazetteer (zero GPS coordinate upload)
            resolvedProfile = findOfflineNearestCityProfile(lat, lon, { dateStr: todayIso });
          } else {
            try {
              resolvedProfile = await reverseGeocodeLocation(lat, lon, { dateStr: todayIso });
            } catch {}
          }
          const fallbackLabel = `${Math.abs(lat).toFixed(2)}\u00B0${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}\u00B0${lon >= 0 ? "E" : "W"}`;
          const label = resolvedProfile?.label || fallbackLabel;
          const ianaTz = resolvedProfile?.ianaTz || Intl.DateTimeFormat().resolvedOptions().timeZone || null;
          applyLocalLocation({
            label,
            locationName: label.toUpperCase(),
            titleLocation: label.split(",")[0].trim().toUpperCase().slice(0, 26),
            latDeg: lat,
            lonDeg: lon,
            ianaTz,
          });
          soundEngine.play("tapSoft");
          resolve(true);
        };

        // On native iOS, use @capacitor/geolocation so the native iOS prompt ("Pathfindr") appears without WKWebView's "capacitor://localhost" alert
        const nativeGeo = isNativeIOS() ? window.Capacitor?.Plugins?.Geolocation : null;
        if (nativeGeo && typeof nativeGeo.getCurrentPosition === "function") {
          try {
            if (typeof nativeGeo.requestPermissions === "function") {
              await nativeGeo.requestPermissions().catch(() => {});
            }
            const pos = await nativeGeo.getCurrentPosition({
              enableHighAccuracy: false,
              timeout: 9000,
              maximumAge: 300000,
            });
            await handleCoords(pos);
          } catch {
            resolve(false);
          }
          return;
        }

        if (typeof navigator === "undefined" || !navigator.geolocation) {
          resolve(false);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          handleCoords,
          () => resolve(false),
          { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 }
        );
      });
    },
  });

  mobileInstruments.mountViewOrb(document.getElementById("mobile-view-orb"));
  mobileInstruments.mountTopChalkboardReadout(document.getElementById("mobile-chalk-top-readout"));
  mobileInstruments.mountFocusWhisper(document.getElementById("mobile-focus-whisper"));
  mobileInstruments.mountGeoPrompt(document.getElementById("mobile-geo-prompt"));
  mobileInstruments.mountStageBar(document.getElementById("mobile-chalk-stage-bar"));
  mobileInstruments.mountCompassStage(document.getElementById("mobile-compass-stage"));
  mobileInstruments.mountHorizonCollarHud(document.getElementById("mobile-horizon-collar-hud"));
  mobileInstruments.mountSavedMoments({
    triggerEl: document.getElementById("btn-mobile-moments-orb"),
    drawerEl: document.getElementById("mobile-moments-drawer"),
  });
  mobileInstruments.mountLogMenu({
    triggerEl: document.getElementById("btn-mobile-log-menu"),
    popoverEl: document.getElementById("mobile-log-popover"),
  });
  heavensAccount?.sync?.();
  mobileInstruments.mountSheetEnhancements({
    sheetBodyEl: document.getElementById("mobile-sheet-body"),
    sheetHeadEl: document.getElementById("mobile-sheet-head"),
    copyBtnEl: document.getElementById("btn-mobile-sheet-copy"),
    scrollCueEl: document.getElementById("mobile-sheet-scroll-cue"),
    textDecEl: document.getElementById("btn-mobile-text-dec"),
    textIncEl: document.getElementById("btn-mobile-text-inc"),
    sourcesBtnEl: document.getElementById("btn-mobile-sources"),
  });
  mobileInstruments.mountCollapsibleDock({
    dockEl: document.getElementById("mobile-glyph-dock"),
    glyphBtnEl: document.getElementById("btn-mobile-dock-glyph"),
  });
  mobileInstruments.mountEdgeTimeline({
    railEl: document.getElementById("mobile-edge-timeline"),
    panelEl: document.getElementById("mobile-edge-timeline-panel"),
  });
  mobileInstruments.mountSourcesDrawer({
    triggerEl: document.getElementById("btn-mobile-sources"),
    drawerEl: document.getElementById("mobile-sources-drawer"),
  });

  // Minimal Astronomical Calendar & Personal Journal (Desktop Right-Side Panel + Mobile Bottom-Bar View)
  calendarJournalController = createCalendarJournalController({
    getObserverContext: () => ({
      latDeg: localProfile?.latDeg,
      lonDeg: localProfile?.lonDeg,
      ianaTz: localProfile?.ianaTz || null,
      tzOffsetStr: localProfile?.tzOffsetStr || null,
      locationLabel: localProfile?.label || localProfile?.locationName || "Local Horizon",
      activeSkyDateStr: activeMode === "local" ? (currentSkyState?.dateStr || localProfile?.dateStr || null) : null,
      activeSkyUtcMs: activeMode === "local" && Number.isFinite(currentSkyState?.timeState?.jdUtc)
        ? Math.round((currentSkyState.timeState.jdUtc - 2440587.5) * 86400000)
        : null,
      activeMode,
    }),
    onSelectSkyDate: (dateStr, opts) => {
      jumpSkyToCalendarDate(dateStr, opts);
    },
    onReturnToLiveSky: () => {
      jumpToLiveNow();
    },
    onDesktopOpenChange: (isOpenNow) => {
      if (isOpenNow) {
        desktopInstruments?.closeSavedMoments?.();
        desktopInstruments?.closeThemeMenu?.();
        desktopInstruments?.closeViewOrb?.();
        if (menuOpen) setMenuOpen(false);
        setTopThemeMenuOpen(false);
        if (placePopoverOpen) setPlacePopoverOpen(false);
        if (typeof window !== "undefined" && window.innerWidth < 1360 && activeFsPanel) {
          closeFsFloatingPanel({ silent: true });
        }
        if (compassState.active) {
          setCompassMeasureActive(false, { silent: true });
        }
      }
      soundEngine.play(isOpenNow ? "panelOpen" : "panelClose");
    },
    onMobileLayoutChange: ({ resetScroll = false } = {}) => {
      if (resetScroll && mobileSheetBodyEl) {
        mobileSheetBodyEl.scrollTop = 0;
      }
      requestAnimationFrame(() => mobileInstruments?.refreshScrollCue?.());
    },
  });
  calendarJournalController.mountDesktop({
    triggerEl: document.getElementById("desktop-calendar-trigger"),
    drawerEl: document.getElementById("desktop-calendar-journal-drawer"),
  });
  calendarJournalController.mountMobile(mobileCalendarJournalPaneEl);
  stateBus.subscribe?.((nextState, prevState, action) => {
    if (action?.type === ACTION_TYPES.SET_OBSERVER || nextState?.mode !== prevState?.mode) {
      calendarJournalController?.syncObserverChange?.();
    }
  });
  mobileInstruments.syncTextScale?.(textScaleController.getScale(), textScaleController.getPreset()?.label || null);
  desktopInstruments.syncTextScale?.(textScaleController.getScale());

  // ---------------------------------------------------------------------------
  // Engraved Esoteric Natal Wheel & Bi-Wheel Controller (Standalone View + Sky Overlay)
  // Tied 1:1 to StateBus, Ephemeris, Astrology, Brass Compass & 10-Theme Engine
  // ---------------------------------------------------------------------------
  function isWheelOverlayEffectivelyVisible() {
    // Dedicated standalone Wheel View only — never overlays on top of the sky map!
    return false;
  }

  function resolveTrueLiveSkyStateForWheel() {
    if (activeMode !== "birth" && currentSkyState) return currentSkyState;
    const locLat = toFiniteNumberOrNull(localProfile?.latDeg) ?? MAUI_BENCHMARK.latDeg;
    const locLon = toFiniteNumberOrNull(localProfile?.lonDeg) ?? MAUI_BENCHMARK.lonDeg;
    const locKey = `${locLat}|${locLon}`;
    const nowMs = Date.now();
    if (lastLiveSkyState && lastLiveSkyLocKey === locKey && (nowMs - lastLiveSkyComputedMs) < 60000) {
      return lastLiveSkyState;
    }
    // Compute genuine current live sky at localProfile when booted/running in BIRTH mode (never stale, never birth sky!)
    const nowJdUtc = nowMs / 86400000 + 2440587.5;
    const computedLive = computeSkyState(
      {
        latDeg: locLat,
        lonDeg: locLon,
        jdUtc: nowJdUtc,
        tzOffsetStr: localProfile?.tzOffsetStr || "+00:00",
        skipStarCounts: true,
      },
      catalogs
    );
    lastLiveSkyState = computedLive;
    lastLiveSkyComputedMs = nowMs;
    lastLiveSkyLocKey = locKey;
    return computedLive;
  }

  function syncNatalWheel({ force = false } = {}) {
    if (!natalWheelController) return;
    const isWheelView = appView === "wheel" && !isTarotIntro;
    const canShowOverlay = isWheelOverlayEffectivelyVisible();
    const visible = (isWheelView || canShowOverlay)
      && !isGuidedTourOpen
      && !isPrintStudioOpen
      && !skySight?.isActive?.();
    const overlayMode = !isWheelView && canShowOverlay;

    document.body.classList.toggle("is-wheel-view", isWheelView);
    document.body.classList.toggle("is-wheel-overlay", visible && overlayMode);
    engine.setWheelViewPaperOnly?.(Boolean(visible && isWheelView));

    const visualPresetId = themePreviewPresetId || activePresetId;
    const wheelLiveSky = resolveTrueLiveSkyStateForWheel();
    const wheelObsLabel = activeMode === "birth"
      ? (lastLiveObservationLabel || "Live Sky Now")
      : (timeReadout?.textContent || "");

    natalWheelController.updateData({
      natalChart,
      skyState: wheelLiveSky,
      presetId: visualPresetId,
      latDeg: toFiniteNumberOrNull(localProfile?.latDeg) ?? MAUI_BENCHMARK.latDeg,
      isBirthSkyState: false,
      profileLabel: formatBirthContextLabel(birthProfile, { includeTime: false }),
      observationLabel: wheelObsLabel,
      activeMode,
      ringMode: wheelRingMode,
    }, { force });

    natalWheelController.setVisibility({
      visible,
      overlayMode,
      ringMode: wheelRingMode,
    });

    if (visible) {
      if (isMobileViewport() && activeMobileSheet && mobileSheetEl && !mobileSheetEl.hidden) {
        syncMobileDynamicMapScale();
      } else {
        const b = engine.getPosterScreenBounds?.();
        if (b) natalWheelController.syncBounds(b);
      }
    }

    const snap = {
      showWheelOverlay: Boolean(canShowOverlay),
      appView,
    };
    desktopInstruments?.syncViewState?.(snap);
    mobileInstruments?.syncViewState?.(snap);
    stearnsMargins?.renderNatalFolio?.();
  }

  natalWheelController = createNatalWheelController({
    stageEl: natalWheelStageEl,
    stateBus,
    onSelectNatalBody: (body) => {
      if (!body) return;
      if (onboardingController?.isOpen?.()) onboardingController.close();
      if (compassState.active) {
        const canonicalBodyName = normalizeCanonicalNatalKey(body.name);
        const vec = resolveNatalJ2000Vec(canonicalBodyName, body.eclLonDeg);
        assignCompassPoint({
          kind: "natal",
          sourceKey: `natal:${canonicalBodyName}`,
          bodyName: canonicalBodyName,
          label: `Natal ${body.displayName || canonicalBodyName}`,
          entityIndex: null,
          vec,
          eclLonDeg: body.eclLonDeg,
          signName: body.signName || null,
          degFormatted: body.degFormatted || "",
          isNatal: true,
        });
        soundEngine.play("tapSoft");
        return;
      }
      soundEngine.play("planetTap", { planetName: body.name || "Sun", isBelowHorizon: false });
      const focusIds = activeMode === "birth" && Number.isInteger(body.entityIndex) ? [body.entityIndex] : [];
      stearnsMargins.focusNatalPlacement?.({
        bodyName: body.name,
        signName: body.signName,
        degFormatted: body.degFormatted,
        eclLonDeg: body.eclLonDeg,
        houseNum: body.house,
        isRetrograde: Boolean(body.isRetrograde),
        entityIds: focusIds,
        primaryEntityId: focusIds[0] ?? null,
        forceOpen: true,
        skipSkyDemo: appView === "wheel",
      });
      if (isFullScreenMode && !isMobileViewport() && activeFsPanel !== "reading") {
        openFsFloatingPanel("reading", { toggle: false });
      }
    },
    onSelectLiveBody: (body) => {
      if (!body) return;
      if (onboardingController?.isOpen?.()) onboardingController.close();
      const liveSky = resolveTrueLiveSkyStateForWheel();
      const livePl = getAllLivePlanets(liveSky).find((p) => p.name === body.name || p.entityIndex === body.entityIndex) || null;
      const jdUtcLive = toFiniteNumberOrNull(liveSky?.timeState?.jdUtc) ?? 2451545.0;
      const jdTtLive = toFiniteNumberOrNull(liveSky?.timeState?.jdTt) ?? jdUtcLive;
      const oblLive = toFiniteNumberOrNull(liveSky?.timeState?.obliquityDeg) ?? trueObliquityDeg(jdTtLive);
      const resolvedVec = livePl?.j2000Vec
        || (toFiniteNumberOrNull(body.eclLonDeg) !== null
            ? eclipticLonLatToJ2000Vec(body.eclLonDeg, 0.0, jdUtcLive, oblLive)
            : null);
      if (compassState.active) {
        assignCompassPoint({
          kind: body.isAngle ? "angle" : (body.kind === "node" ? "node" : "sky"),
          sourceKey: `sky:${body.name}`,
          bodyName: body.name,
          label: `Live ${body.displayName || body.name}`,
          entityIndex: livePl?.entityIndex ?? body.entityIndex ?? null,
          vec: resolvedVec,
          eclLonDeg: body.eclLonDeg,
          signName: body.signName || null,
          isNatal: false,
        });
        soundEngine.play("tapSoft");
        return;
      }
      soundEngine.play("planetTap", { planetName: body.name || "Sun", isBelowHorizon: Boolean(livePl && !livePl.visible) });
      if (livePl && Number.isInteger(livePl.entityIndex) && activeMode !== "birth") {
        selectedSkyKeyEntities.clear();
        selectedSkyKeyEntities.add(livePl.entityIndex);
        stearnsMargins.setSelectedSymbols?.([livePl.entityIndex]);
        resetFilterFlags();
        replaceAtlasStack(resolvePlanetWithHostStack(livePl.entityIndex), livePl.entityIndex);
        if (isFullScreenMode && !isMobileViewport()) {
          if (activeFsPanel !== "reading") openFsFloatingPanel("reading", { toggle: false });
          if (fsFloatingTitleEl) {
            fsFloatingTitleEl.textContent = `LIVE ${body.displayName || body.name} \u00b7 ${body.signName || ""} ${body.degFormatted || ""}`.trim().toUpperCase();
          }
        } else if (isMobileViewport()) {
          openMobileSheet("reading", { toggle: false, detent: "half" });
        }
      } else {
        // Live Lunar Nodes, Live Local Angles (ASC/DSC/MC/IC), or Live Transits viewed while in BIRTH mode: open honest LIVE sky placement reading!
        stearnsMargins.focusNatalPlacement?.({
          bodyName: body.name,
          signName: body.signName,
          degFormatted: body.degFormatted,
          eclLonDeg: body.eclLonDeg,
          houseNum: null,
          isRetrograde: Boolean(body.isRetrograde),
          entityIds: [],
          primaryEntityId: null,
          isLive: true,
          observationLabel: activeMode === "birth" ? (lastLiveObservationLabel || "Live Sky Now") : (timeReadout?.textContent || ""),
          forceOpen: true,
          skipSkyDemo: appView === "wheel",
        });
        if (isFullScreenMode && !isMobileViewport() && activeFsPanel !== "reading") {
          openFsFloatingPanel("reading", { toggle: false });
        } else if (isMobileViewport()) {
          openMobileSheet("reading", { toggle: false, detent: "half" });
        }
      }
    },
    onSelectAspect: (asp, model) => {
      if (!asp) return;
      if (onboardingController?.isOpen?.()) onboardingController.close();
      soundEngine.play("tapSoft");
      const liveSky = resolveTrueLiveSkyStateForWheel();
      if (compassState.active) {
        const jdUtcLive = toFiniteNumberOrNull(liveSky?.timeState?.jdUtc) ?? 2451545.0;
        const jdTtLive = toFiniteNumberOrNull(liveSky?.timeState?.jdTt) ?? jdUtcLive;
        const oblLive = toFiniteNumberOrNull(liveSky?.timeState?.obliquityDeg) ?? trueObliquityDeg(jdTtLive);
        const toCompassPt = (b) => {
          if (b.isNatal) {
            const k = normalizeCanonicalNatalKey(b.name);
            return {
              kind: "natal",
              sourceKey: `natal:${k}`,
              bodyName: k,
              label: `Natal ${b.displayName || k}`,
              entityIndex: null,
              vec: resolveNatalJ2000Vec(k, b.eclLonDeg),
              eclLonDeg: b.eclLonDeg,
              signName: b.signName || null,
              isNatal: true,
            };
          }
          const lp = getAllLivePlanets(liveSky).find((p) => p.name === b.name) || null;
          return {
            kind: b.isAngle ? "angle" : (b.kind === "node" ? "node" : "sky"),
            sourceKey: `sky:${b.name}`,
            bodyName: b.name,
            label: `Live ${b.displayName || b.name}`,
            entityIndex: lp?.entityIndex ?? null,
            vec: lp?.j2000Vec || (toFiniteNumberOrNull(b.eclLonDeg) !== null ? eclipticLonLatToJ2000Vec(b.eclLonDeg, 0.0, jdUtcLive, oblLive) : null),
            eclLonDeg: b.eclLonDeg,
            signName: b.signName || null,
            isNatal: false,
          };
        };
        compassState.pointA = toCompassPt(asp.a);
        compassState.pointB = toCompassPt(asp.b);
        compassState.armedSlot = "B";
        projectCompassDemo({ animateOpen: false });
        syncCompassUi({ refreshGrid: true });
        return;
      }
      const isGlobal = model?.ringMode === "live";
      const isNatalOnly = model?.ringMode === "natal";
      const hit = isGlobal
        ? {
            kind: "global_aspect",
            bodyA: asp.a.name,
            bodyB: asp.b.name,
            transitBodyName: asp.a.name,
            natalBodyName: asp.b.name,
            transitLonDeg: asp.a.eclLonDeg,
            natalLonDeg: asp.b.eclLonDeg,
            transitSign: asp.a.signName,
            natalSign: asp.b.signName,
            transitDegFormatted: asp.a.degFormatted,
            natalDegFormatted: asp.b.degFormatted,
            aspectName: asp.aspectName,
            angleDeg: asp.angleDeg,
            orbDeg: asp.orbDeg,
            eclDeltaDeg: asp.sepDeg,
            bodyARx: Boolean(asp.a.isRetrograde),
            bodyBRx: Boolean(asp.b.isRetrograde),
            headline: `${asp.a.displayName} ${asp.symbol} ${asp.aspectName} ${asp.b.displayName}`,
            _liveSkyState: liveSky,
          }
        : {
            kind: isNatalOnly ? "natal_aspect" : "transit_aspect",
            isTransit: !isNatalOnly,
            transitBodyName: asp.a.name,
            transitPlanet: asp.a.name,
            natalBodyName: asp.b.name,
            natalLabel: `Natal ${asp.b.displayName}`,
            transitLonDeg: asp.a.eclLonDeg,
            natalLonDeg: asp.b.eclLonDeg,
            transitSign: asp.a.signName,
            natalSign: asp.b.signName,
            transitDegFormatted: asp.a.degFormatted,
            natalDegFormatted: asp.b.degFormatted,
            aspectName: asp.aspectName,
            angleDeg: asp.angleDeg,
            orbDeg: asp.orbDeg,
            isRetrograde: Boolean(asp.a.isRetrograde),
            natalIsRetrograde: Boolean(asp.b.isRetrograde),
            headline: `${isNatalOnly ? "Natal " : ""}${asp.a.displayName} ${asp.symbol} ${asp.aspectName} Natal ${asp.b.displayName}`,
            _liveSkyState: isNatalOnly ? null : liveSky,
          };
      stearnsMargins.focusNatalAspect?.(hit, [], null, {
        isGlobalAspect: isGlobal,
        forceOpen: true,
        skipSkyDemo: appView === "wheel",
      });
      if (isFullScreenMode && !isMobileViewport() && activeFsPanel !== "reading") {
        openFsFloatingPanel("reading", { toggle: false });
      }
    },
    onClearSelection: () => {
      stearnsMargins.clearReadingContext?.();
      stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_WEDGES, { activeWedges: [] });
      if (fsFloatingTitleEl && activeFsPanel === "reading") {
        fsFloatingTitleEl.textContent = activeMode === "birth" ? "BIRTH SKY" : "DAILY READING";
      }
      soundEngine.play("tapSoft");
    },
    onSelectSign: (sign) => {
      if (!sign) return;
      soundEngine.play("tapSoft");
      stateBus.dispatch(ACTION_TYPES.SET_ACTIVE_WEDGES, {
        activeWedges: [{
          signIndex: sign.index,
          signName: sign.name,
          startLonDeg: sign.startDeg,
          endLonDeg: sign.startDeg + 30,
          tone: "gold",
          label: `${sign.name} (${sign.element})`,
        }],
      });
    },
    onRingModeChange: (nextRingMode) => {
      wheelRingMode = nextRingMode;
      soundEngine.play("tapSoft");
      const effOverlay = isWheelOverlayEffectivelyVisible();
      stateBus.dispatch(ACTION_TYPES.SET_NATAL_WHEEL, {
        visible: Boolean((appView === "wheel" && !isTarotIntro) || effOverlay),
        overlayMode: effOverlay,
        ringMode: wheelRingMode,
      });
    },
    onAspectFilterChange: () => {
      soundEngine.play("tapSoft");
    },
    onToggleModeView: (wantOverlay) => {
      if (wantOverlay) {
        showWheelOverlay = true;
        if (appView === "wheel") setAppView("sky");
        else syncNatalWheel({ force: true });
      } else {
        setAppView("wheel");
      }
      soundEngine.play("viewSwitch");
    },
    onClose: () => {
      if (appView === "wheel") {
        showWheelOverlay = false;
        setAppView("sky");
      } else {
        showWheelOverlay = false;
        refreshMarkerLayerOverlay();
        syncNatalWheel({ force: true });
      }
      soundEngine.play("panelClose");
    },
  });
  syncNatalWheel({ force: true });
  syncVernierNeedle(renderedOffset);
  document.getElementById("btn-mobile-compass-orb")?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    mobileInstruments?.closeAllPopovers?.();
    if (activeMobileSheet && activeMobileSheet !== "skykey" && activeMobileSheet !== "chart") {
      closeMobileSheet({ silent: true });
    }
    setCompassMeasureActive(!compassState.active);
  });
  document.getElementById("btn-mobile-skysight-orb")?.addEventListener("click", (e) => {
    e.stopPropagation();
    spawnTapRipple(e, { variant: "gold" });
    mobileInstruments?.closeAllPopovers?.();
    if (activeMobileSheet) closeMobileSheet({ silent: true });
    enterSkySight("a");
  });
  mobileInstruments.syncViewState({
    presetId: activePresetId,
    skyVeil: skyVeilMode,
    showNatalGold: showMyAspectsOnSky && showGoldMarkers,
    showLivePlanets: showMyAspectsOnSky && showCyanMarkers,
    showAspects: showMyAspectsOnSky && showAspectBeams,
    appView,
    mode: activeMode === "birth" ? "birth" : "local",
    soundMuted: soundEngine?.isMuted?.() ?? false,
    themesLocked: !heavensEntitlements.hasFeature("all_finishes"),
  });
  {
    const initAllLive = getAllLivePlanets(currentSkyState);
    const initMoon = initAllLive.find((p) => p?.name === "Moon") || null;
    const initMoonSign = initMoon ? (signForLonDeg(initMoon.eclLonDeg)?.name || "") : "";
    mobileInstruments.syncSkyContext({
      mode: activeMode === "birth" ? "birth" : "local",
      locationLabel: localProfile.label || localProfile.locationName || "Local Horizon",
      dateTimeLabel: timeReadout?.textContent?.trim() || "Live Sky",
      birthLabel: formatBirthContextLabel(birthProfile, { includeTime: false }),
      isSampleBirth: Boolean(isSampleBirthProfile),
      timeUnknown: Boolean(birthProfile?.timeUnknown),
      moon: initMoon,
      moonSign: initMoonSign,
      hasRetrograde: Boolean(initAllLive.some((p) => p.isRetrograde)),
    });
  }
  // Intercept external legal & storefront links inside Capacitor WKWebView so they open cleanly in native SFSafariViewController popover (never trapping the WebView!)
  if (isNativeCapacitor() && typeof document !== "undefined") {
    document.addEventListener("click", (ev) => {
      const a = ev.target?.closest?.("a[href]");
      if (!a) return;
      const rawHref = String(a.getAttribute("href") || "").trim();
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:") || rawHref.startsWith("mailto:")) return;
      const isLegal = /(?:website\/)?(privacy|terms|data-retention|support)(?:\.html)?(?:$|[?#])/i.test(rawHref);
      const isExternal = /^https?:/i.test(rawHref) || a.getAttribute("target") === "_blank" || /^(\.\.\/)?prints(\/|$|\?)/i.test(rawHref);
      if (!isLegal && !isExternal) return;
      ev.preventDefault();
      let cleanPath = rawHref.replace(/^\.\.\//, "/").replace(/^\/+/, "/");
      cleanPath = cleanPath
        .replace(/^\/website\/privacy\.html/i, "/privacy")
        .replace(/^\/website\/terms\.html/i, "/terms")
        .replace(/^\/website\/data-retention\.html/i, "/data-retention")
        .replace(/^\/website\/support\.html/i, "/support");
      let url = /^https?:/i.test(rawHref) ? rawHref : `https://www.pathfindr.world${cleanPath}`;
      if (isNativeIOS() && /pathfindr\.world/i.test(url) && !/[?&]platform=ios\b/i.test(url)) {
        url += (url.includes("?") ? "&" : "?") + "platform=ios";
      }
      if (window.Capacitor?.Plugins?.Browser?.open) {
        window.Capacitor.Plugins.Browser.open({ url, presentationStyle: "popover" }).catch(() => {
          window.open(url, "_blank", "noopener,noreferrer");
        });
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    });
  }
  mobileInstruments.recordUndoSnapshot(captureMobileUndoSnapshot());
  const handleMobileViewportResize = () => {
    if (mobileSheetDragging || mobileSheetAnimRaf !== null) return;
    cachedMobileRestingHalfH = null;
    mobileSheetActiveMetrics = null;
    reclampExpandedMobileSheet();
    syncMobileApertureCollar();
  };
  window.addEventListener("resize", handleMobileViewportResize, { passive: true });
  window.visualViewport?.addEventListener("resize", handleMobileViewportResize, { passive: true });
  mobileSheetEl?.addEventListener("focusout", () => {
    setTimeout(() => reclampExpandedMobileSheet(), 80);
  });

  // Prompt first-time mobile visitors / newly signed-in users once to align the sky to their real GPS location
  if (!isBenchmarkMode && !cleanMode && !params.has("lat") && !params.has("lon")) {
    const scheduleMobileGeoPrompt = () => {
      if (!isMobileViewport() || userManuallyPickedLocation) return;
      if (isTarotIntro || isGuidedTourOpen || isPrintStudioOpen) return;
      if (document.body.classList.contains("is-onboarding-modal-open") || document.body.classList.contains("is-onboarding-tour-open")) return;
      mobileInstruments?.maybeShowGeoPrompt?.();
    };
    setTimeout(scheduleMobileGeoPrompt, 2200);
    // Also trigger reliably right after a brand-new visitor exits the Tarot Intro or Onboarding modal/tour!
    if (typeof MutationObserver !== "undefined" && document.body) {
      let prevBlocked = document.body.classList.contains("is-tarot-intro") || document.body.classList.contains("is-onboarding-modal-open") || document.body.classList.contains("is-onboarding-tour-open");
      const geoEntryObs = new MutationObserver(() => {
        const nowBlocked = document.body.classList.contains("is-tarot-intro") || document.body.classList.contains("is-onboarding-modal-open") || document.body.classList.contains("is-onboarding-tour-open");
        if (prevBlocked && !nowBlocked) {
          setTimeout(scheduleMobileGeoPrompt, 950);
        }
        prevBlocked = nowBlocked;
      });
      geoEntryObs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
    window.addEventListener("pathfindr:account-changed", () => {
      setTimeout(scheduleMobileGeoPrompt, 900);
    });
  }

  // Non-blocking IP geolocation upgrade on first load (works on BOTH web and Capacitor iOS/Android!)
  const nativeShell = isNativeCapacitor();
  if (typeof document !== "undefined" && document.body) {
    document.body.classList.toggle("is-native-app", nativeShell);
    document.body.classList.toggle("is-ios-native", isNativeIOS());
  }
  const isLocalStaticHost = !nativeShell && typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/i.test(window.location?.hostname || "");
  if (!isBenchmarkMode && !isLocalStaticHost && !params.has("lat") && !params.has("lon") && typeof fetch === "function") {
    fetch(resolveHeavensApiUrl("/api/heavens-geo"), { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((geo) => {
        if (!geo?.ok || userManuallyPickedLocation) return;
        const lat = toFiniteNumberOrNull(geo.latDeg);
        const lon = toFiniteNumberOrNull(geo.lonDeg);
        if (lat === null || lon === null) return;
        const city = String(geo.city || "").trim();
        const region = String(geo.region || "").trim();
        const country = String(geo.country || "").trim();
        const regionLabel = region && region !== city ? region : country;
        const label = city ? (regionLabel ? `${city}, ${regionLabel}` : city) : (regionLabel || localProfile.label);
        applyLocalLocation({
          label,
          locationName: label.toUpperCase(),
          titleLocation: (city || label).toUpperCase().slice(0, 26),
          latDeg: lat,
          lonDeg: lon,
          ianaTz: geo.ianaTz || null,
        });
      })
      .catch(() => {});
  }

  // Wire replay triggers across Desktop, Mobile Views, Mobile Index & Account Drawer
  document.getElementById("btn-replay-app-tour")?.addEventListener("click", () => {
    exitSkySightIfActive({ restore: false });
    onboardingController?.primeAudioFromGesture?.();
    onboardingController.replayFullOnboarding();
  });
  document.getElementById("btn-msheet-tour")?.addEventListener("click", () => {
    exitSkySightIfActive({ restore: false });
    if (activeMobileSheet) closeMobileSheet({ silent: true });
    onboardingController?.primeAudioFromGesture?.();
    onboardingController.replayFullOnboarding();
  });
  document.getElementById("btn-mobile-index-tour")?.addEventListener("click", () => {
    exitSkySightIfActive({ restore: false });
    if (mobileIndexOpen) openMobileIndex(false);
    onboardingController?.primeAudioFromGesture?.();
    onboardingController.replayFullOnboarding();
  });
  document.getElementById("btn-account-replay-tour")?.addEventListener("click", () => {
    exitSkySightIfActive({ restore: false });
    heavensAccount.close();
    onboardingController?.primeAudioFromGesture?.();
    onboardingController.replayFullOnboarding();
  });

  // Local-data erase callback is handled deterministically via `createHeavensAccountDrawer({ onEraseLocalData })`.

  // Non-blocking Consent + Box-Free Voiced Leda First-Time User Guide (Desktop, Mobile Web & iOS)
  // Launches cleanly right after the splash veil clears on first visit; easy 1-tap Skip at every step.
  const isTruthyUrlFlag = (v) => {
    const s = String(v || "").trim().toLowerCase();
    return s === "1" || s === "true" || s === "yes";
  };
  const hasDuneDeepLink = Boolean(activeDuneShowing) || params.has("theater") || params.has("dune");
  const explicitOnboardingParam = isTruthyUrlFlag(params.get("onboarding")) || isTruthyUrlFlag(params.get("tour"));
  const shouldAutoOnboard = !cleanMode && !isStudioRender && !isShopMode && !hasDuneDeepLink &&
    shouldAutoLaunchOnboarding({ searchParams: params, isBenchmarkMode });
  if (shouldAutoOnboard) {
    const forceTourOnly = isTruthyUrlFlag(params.get("tour")) && !isTruthyUrlFlag(params.get("onboarding"));
    let onboardingAutoLaunched = false;
    const triggerAutoOnboarding = () => {
      if (onboardingAutoLaunched || isGuidedTourOpen || isPrintStudioOpen || skySight?.isActive?.()) return;
      onboardingAutoLaunched = true;
      if (isTarotIntro) {
        enterExplorerFromTarot({ targetView: "sky", requestFsOnMobile: false });
      }
      if (forceTourOnly) {
        onboardingController.startAppTour({ startStep: 0 });
      } else {
        onboardingController.openWelcome({ prefillSaved: false });
      }
    };

    // Keep Tarot poster single-layer when ?intro=1 is active; otherwise wait until splash clears
    if (isTarotIntro && !explicitOnboardingParam) {
      const unsubTarotExit = stateBus.subscribe((fullState) => {
        if (onboardingAutoLaunched) {
          unsubTarotExit();
          return;
        }
        if (isTarotIntro) return;
        const view = fullState?.activeView;
        if (view === "sky" || view === "relief3d") {
          unsubTarotExit();
          setTimeout(() => triggerAutoOnboarding(), 260);
        }
      });
    } else {
      const revealDelayMs = explicitOnboardingParam
        ? 180
        : Math.max(760, Math.round(splashHoldMs) + 740);
      setTimeout(() => triggerAutoOnboarding(), revealDelayMs);
    }
  } else {
    if (!isStudioRender) {
      onboardingController.syncSampleBanner();
    }
  }
  window.addEventListener("pathfindr:account-changed", () => {
    if (window.PathfindrAuth?.isLoggedIn?.()) {
      setTimeout(() => triggerConsentPromptIfNeeded(), 650);
    }
  });

  // ---------------------------------------------------------------------------
  // Mobile Tarot Intro Blurred Bokeh Starfield Backdrop (`#mobile-tarot-bokeh-bg`):
  // Live-rotating super-scaled projection of real catalog stars ONLY in the outer margins outside the Tarot card!
  // The outer wrapper clips out the exact 3D card rectangle AFTER CSS blur so ZERO dimness or blur can touch the card.
  const mobileTarotBokehWrap = document.getElementById("mobile-tarot-bokeh-wrap");
  const mobileTarotBokehCanvas = document.getElementById("mobile-tarot-bokeh-bg");
  let lastTarotBokehDrawMs = 0;

  function renderMobileTarotBokehBackdrop(nowMs) {
    if (!mobileTarotBokehWrap || !mobileTarotBokehCanvas) return;
    const shouldShow = Boolean(isTarotIntro && isMobileViewport() && currentSkyState?.skyMatrix && catalogs?.stars);
    if (!shouldShow) {
      if (!mobileTarotBokehWrap.hidden) mobileTarotBokehWrap.hidden = true;
      return;
    }
    const pb = engine.getPosterScreenBounds?.();
    const pbLeft = toFiniteNumberOrNull(pb?.left);
    const pbRight = toFiniteNumberOrNull(pb?.right);
    const pbTop = toFiniteNumberOrNull(pb?.top);
    const pbBottom = toFiniteNumberOrNull(pb?.bottom);
    if (pbLeft === null || pbRight === null || pbTop === null || pbBottom === null || (pbRight - pbLeft) <= 40 || (pbBottom - pbTop) <= 40) {
      if (!mobileTarotBokehWrap.hidden) mobileTarotBokehWrap.hidden = true;
      return;
    }
    mobileTarotBokehWrap.hidden = false;

    const vw = Math.max(320, window.innerWidth || 390);
    const vh = Math.max(480, window.innerHeight || 844);
    const l = Math.max(0, Math.floor(pbLeft) - 1);
    const t = Math.max(0, Math.floor(pbTop) - 1);
    const r = Math.min(vw, Math.ceil(pbRight) + 1);
    const b = Math.min(vh, Math.ceil(pbBottom) + 1);
    const clipPoly = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${l}px ${t}px, ${l}px ${b}px, ${r}px ${b}px, ${r}px ${t}px, ${l}px ${t}px)`;
    if (mobileTarotBokehWrap.dataset.lastClip !== clipPoly) {
      mobileTarotBokehWrap.dataset.lastClip = clipPoly;
      mobileTarotBokehWrap.style.clipPath = clipPoly;
      mobileTarotBokehWrap.style.webkitClipPath = clipPoly;
    }

    if (nowMs - lastTarotBokehDrawMs < 80) return;
    lastTarotBokehDrawMs = nowMs;

    const scaleDown = 0.5; // Half-res canvas + CSS blur = creamy 60fps optical bokeh!
    const cw = Math.round(vw * scaleDown);
    const ch = Math.round(vh * scaleDown);
    if (mobileTarotBokehCanvas.width !== cw || mobileTarotBokehCanvas.height !== ch) {
      mobileTarotBokehCanvas.width = cw;
      mobileTarotBokehCanvas.height = ch;
    }
    const ctx = mobileTarotBokehCanvas.getContext("2d");
    if (!ctx) return;

    const isSun = document.body.classList.contains("is-sun");
    const isAhsoka = document.body.classList.contains("is-ahsoka");
    // Transparent canvas ONLY (zero dark scrim over the WebGL sky) — draw pure luminous bokeh star orbs!
    ctx.clearRect(0, 0, cw, ch);

    const M = currentSkyState.skyMatrix;
    const stars = catalogs.stars;
    const pos = stars.positions;
    const mags = stars.mags;
    const count = stars.count || 0;
    const cx = cw * 0.5;
    const cy = ch * 0.5;
    const bokehR = Math.max(cw, ch) * 1.18; // Super-scaled 2.35x bokeh field!

    for (let i = 0; i < count; i += 1) {
      const mag = mags[i];
      if (mag > 4.6) continue;
      const idx = i * 3;
      const sx = pos[idx], sy = pos[idx + 1], sz = pos[idx + 2];
      const ex = M[0] * sx + M[3] * sy + M[6] * sz;
      const ey = M[1] * sx + M[4] * sy + M[7] * sz;
      const ez = M[2] * sx + M[5] * sy + M[8] * sz;
      if (ez <= 0.02) continue;
      const inv = 1.0 / (1.0 + ez);
      const px = cx + (-ex * inv) * bokehR;
      const py = cy - (ey * inv) * bokehR;
      if (px < -30 || px > cw + 30 || py < -30 || py > ch + 30) continue;

      const bright = Math.max(0.22, Math.min(1.0, (4.8 - mag) / 4.0));
      const rad = 3.6 + bright * 12.0;
      const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
      if (isSun) {
        g.addColorStop(0, `rgba(146, 102, 28, ${(0.46 * bright).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(22, 93, 122, ${(0.22 * bright).toFixed(3)})`);
        g.addColorStop(1, "rgba(232, 220, 178, 0)");
      } else if (isAhsoka) {
        g.addColorStop(0, `rgba(124, 238, 255, ${(0.72 * bright).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(248, 212, 116, ${(0.32 * bright).toFixed(3)})`);
        g.addColorStop(1, "rgba(4, 15, 24, 0)");
      } else {
        g.addColorStop(0, `rgba(248, 226, 168, ${(0.72 * bright).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(168, 214, 232, ${(0.28 * bright).toFixed(3)})`);
        g.addColorStop(1, "rgba(18, 17, 14, 0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Continuous 60fps Loop
  // ---------------------------------------------------------------------------
  const PLAY_RATE_MIN_PER_SEC = 16.0;

  function syncLiveReadingInstruments(nowSec) {
    const demoState = engine.getSkyDemoState?.() ?? null;

    // Lock retrograde Sky Diagram chips & narration 1:1 to Greater Map's live `skyDemoLayer` phase (zero timer drift!)
    if (
      activeDemo?.kind === "retrograde"
      && activeDemo.tourPlaying
      && demoState?.active
      && demoState.mode === "retrograde"
      && !demoState.paused
    ) {
      const ph = demoState.phase;
      const targetIdx = ph === "station_rx"
        ? 1
        : (ph === "retrograde" ? 2 : (ph === "station_dir" || ph === "forward_out" ? 3 : 0));
      if (activeDemo.stepIdx !== targetIdx) {
        activeDemo.stepIdx = targetIdx;
        const phaseObj = RETROGRADE_PHASE_STEPS[targetIdx];
        const pName = activeDemo.meta?.planetName || "Jupiter";
        const isSchematic = Boolean(activeDemo.meta?.loopData?.isEclipticSchematic);
        const skyEraWord = activeMode === "birth" ? "your birth sky\u2019s" : "today\u2019s";
        const horizonReason = activeDemo.meta?.loopData?.isBelowHorizon === false
          ? `while ${pName} sits low near your horizon`
          : `while ${pName} is below your horizon`;
        const baseNar = phaseObj.narration(pName);
        if (skyDemoTitleEl) skyDemoTitleEl.textContent = phaseObj.title;
        if (skyDemoNarrationEl) {
          skyDemoNarrationEl.textContent = isSchematic
            ? `${baseNar} (Schematic along ${skyEraWord} visible Ecliptic ${horizonReason}.)`
            : baseNar;
        }
        if (skyDemoChipsEl) {
          const chips = skyDemoChipsEl.querySelectorAll(".sky-demo-chip");
          for (let ci = 0; ci < chips.length; ci += 1) {
            chips[ci].classList.toggle("is-active", ci === targetIdx);
          }
        }
      }
    }

    stearnsMargins.syncLiveDiagrams?.({
      demoState,
      skyState: currentSkyState,
      mode: activeMode,
      latDeg: activeMode === "birth" ? birthProfile.latDeg : localProfile.latDeg,
      nowSec,
    });
    if (natalWheelController && ((appView === "wheel" && !isTarotIntro) || isWheelOverlayEffectivelyVisible())) {
      const wheelLiveSky = resolveTrueLiveSkyStateForWheel();
      const wheelObsLabel = activeMode === "birth"
        ? (lastLiveObservationLabel || "Live Sky Now")
        : (timeReadout?.textContent || "");
      natalWheelController.updateData({
        natalChart,
        skyState: wheelLiveSky,
        presetId: themePreviewPresetId || activePresetId,
        latDeg: toFiniteNumberOrNull(localProfile?.latDeg) ?? MAUI_BENCHMARK.latDeg,
        isBirthSkyState: false,
        profileLabel: formatBirthContextLabel(birthProfile, { includeTime: false }),
        observationLabel: wheelObsLabel,
        activeMode,
      });
    }
  }

  engine.start((dtSec) => {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    const speedMult = SPEED_STEPS[speedIndex]?.mult ?? 1.0;

    if (isGuidedTourOpen) {
      stepGuidedChoreography(dt);
      // Guided Tour owns sky rotation & freezes cleanly when paused!
      return;
    }

    syncSkyFocusPin();
    syncCompassArcLabel();
    syncMobileArcTags();
    renderMobileTarotBokehBackdrop(performance.now());

    // Smooth ease-in-out auto-spin to reveal below-horizon Chart / Ephemeris targets!
    if (skySpinAnim) {
      skySpinAnim.elapsedSec += dt;
      const t = Math.min(1.0, skySpinAnim.elapsedSec / Math.max(0.1, skySpinAnim.durationSec));
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const nextSpinOff = skySpinAnim.startOffset + (skySpinAnim.endOffset - skySpinAnim.startOffset) * eased;
      targetOffset = nextSpinOff;
      applySkyAtContinuousOffset(nextSpinOff, t < 1.0, t >= 1.0);
      if (t >= 1.0) {
        skySpinAnim = null;
        syncTargetStatusBanner();
      }
      syncLiveReadingInstruments(performance.now() * 0.001);
      return;
    }

    if (isPlaying && !isScrubbing) {
      let didWrap = false;
      if (isMultiDayMode()) {
        const maxDays = timelineSpan === "30d" ? 30 : (timelineSpan === "7d" ? 7 : (OUTLOOK_RANGES[outlookRangeId]?.days || 7));
        const playDaysPerSec = timelineSpan === "30d" ? 3.8 : (timelineSpan === "7d" ? 1.0 : (OUTLOOK_RANGES[outlookRangeId]?.playDaysPerSec || 1.0));
        targetOffset += dt * playDaysPerSec * speedMult;
        if (targetOffset >= maxDays) {
          targetOffset = targetOffset % maxDays;
          renderedOffset = targetOffset;
          didWrap = true;
        }
      } else if (timelineSpan === "6h") {
        // Seamless auto-loop across the 6-hour passage (0..360 min)
        targetOffset += dt * PLAY_RATE_MIN_PER_SEC * speedMult;
        if (targetOffset >= 360) {
          targetOffset = targetOffset % 360;
          renderedOffset = targetOffset;
          didWrap = true;
        }
      } else {
        const minLimit = (activeMode === "outlook" || activeMode === "birth" || !isBenchmarkMode) ? 0 : -180;
        const maxLimit = (activeMode === "outlook" || activeMode === "birth" || !isBenchmarkMode) ? 1440 : 360;
        const span = maxLimit - minLimit;
        targetOffset += dt * PLAY_RATE_MIN_PER_SEC * speedMult;
        if (targetOffset >= maxLimit) {
          targetOffset = minLimit + ((targetOffset - minLimit) % span);
          renderedOffset = targetOffset;
          didWrap = true;
        }
      }
      applySkyAtContinuousOffset(targetOffset, true, false);
      if (didWrap) {
        engine.snapLabelMotion();
      }
      syncLiveReadingInstruments(performance.now() * 0.001);
      return;
    }

    const diff = targetOffset - renderedOffset;
    const eps = isMultiDayMode() ? 0.002 : 0.02;
    if (diff !== 0) {
      if (Math.abs(diff) <= eps * 2) {
        applySkyAtContinuousOffset(targetOffset, false, true);
      } else {
        const dampRate = mobileInstruments?._isEdgeScrubbing ? 9.5 : 8.5;
        const alpha = 1.0 - Math.exp(-dampRate * dt);
        const rawStep = diff * alpha;
        // Clamp per-frame step cleanly during rapid jumps so sky motion stays silky smooth with zero wild spinning
        const maxStep = isMultiDayMode() ? Math.max(0.25, dt * 18.0) : Math.max(12.0, dt * 720.0);
        const clampedStep = Math.sign(rawStep) * Math.min(Math.abs(rawStep), maxStep);
        const nextVal = renderedOffset + clampedStep;
        if (Math.abs(targetOffset - nextVal) <= eps * 2) {
          applySkyAtContinuousOffset(targetOffset, false, true);
        } else {
          applySkyAtContinuousOffset(nextVal, true, false);
        }
      }
    }

    syncLiveReadingInstruments(performance.now() * 0.001);
  });

  const TRANSIENT_BODY_CLASSES = [
    "is-guided-reading-expanded",
    "is-printing",
    "has-print-snapshot",
    "is-tarot-transitioning",
    "is-mobile-orb-open",
    "is-mobile-compass-open",
    "is-compass-measuring",
    "is-compass-open",
    "is-zoom-open",
    "is-index-open",
    "has-mobile-sheet",
    "is-menu-open",
    "is-fs-pure-sky",
    "has-sky-demo",
    "has-sky-target-status",
    "is-sky-sight",
    "is-print-studio",
    "is-guided-tour",
    "is-guided-fullscreen",
  ];

  function resetTransientUiState({ silent = true } = {}) {
    if (isGuidedTourOpen) closeGuidedTour();
    if (isPrintStudioOpen) closePrintStudio();
    exitSkySightIfActive?.({ restore: false });
    if (compassState.active) setCompassMeasureActive(false, { silent });
    if (activeMobileSheet) closeMobileSheet({ silent });
    if (activeFsPanel) closeFsFloatingPanel?.();
    if (activeZoomPane) closeZoomPlate();
    if (mobileIndexOpen) openMobileIndex(false);
    if (placePopoverOpen) setPlacePopoverOpen(false);
    if (menuOpen) setMenuOpen(false);
    if (isFsPureSky) setFsPureSky(false);
    if (activeDemo) clearSkyDemo({ preservePersonalOverlay: false });
    if (constellationInspector?.isMobileOverlayOpen?.()) constellationInspector.closeOverlay();
    duneShowingController?.close?.();
    heavensAccount?.close?.();
    heavensMembershipVeils?.closeUpgrade?.();
    heavensMembershipVeils?.closeBirthGate?.();
    endLockedThemePreview();
    heavensCommerceStudio?.close?.();
    heavensPwa?.close?.();
    mobileInstruments?.closeAllPopovers?.();
    desktopInstruments?.closeAllPopovers?.();
    setGuidedReadingExpanded(false);
    cleanupPrintSnapshot();
    document.body.classList.remove(...TRANSIENT_BODY_CLASSES);
  }

  // Deterministic QA & inspection handle
  window.__heavens = {
    resetTransientUiState,
    isStudioRender,
    setStudioSafeTop: (px) => window.__applyStudioRenderStyle?.(px),
    bootMs,
    fontStatus,
    engine,
    catalogs,
    getSkyState: () => currentSkyState,
    getNatalChart: () => natalChart,
    getDailyNatalBrief: () => currentDailyBrief,
    getMetrics: () => engine.getMetrics(),
    getPosterScreenBounds: () => engine.getPosterScreenBounds(),
    getFocusedOrbitPlan: () => engine.getFocusedOrbitPlan(),
    getAtlasStack: () => [...atlasStack],
    setMenuOpen,
    setDrawerPane,
    selectPlanetsOnly,
    selectRetrogradeOnly,
    selectTodaysNatal,
    playSixHoursFromBirth,
    searchWorldwideLocations,
    applyLocalLocation,
    applyBirthProfileUpdate,
    setSpeedIndex,
    getSpeedMultiplier: () => SPEED_STEPS[speedIndex]?.mult ?? 1.0,
    setSkyVeilMode,
    getSkyVeilMode: () => skyVeilMode,
    isMobileBroadsheet,
    setPlacePopoverOpen,
    triggerPrintPoster: openPrintStudio,
    openPrintStudio,
    closePrintStudio,
    startSkyDemo,
    clearSkyDemo,
    openGuidedTour,
    closeGuidedTour,
    jumpToGuidedStep: (lessonIdx, stepIdx = 0) => {
      const prevLessonIdx = guidedState.lessonIdx;
      if (!isGuidedTourOpen) openGuidedTour(lessonIdx, { bypassGate: true });
      const nextLessonIdx = Math.max(0, Math.min(Math.max(0, activeGuidedLessons.length - 1), Number(lessonIdx) || 0));
      guidedState.lessonIdx = nextLessonIdx;
      const maxS = (activeGuidedLessons[guidedState.lessonIdx]?.steps?.length || 1) - 1;
      guidedState.stepIdx = Math.max(0, Math.min(maxS, Number(stepIdx) || 0));
      guidedState.completed = false;
      renderGuidedStep({ immediateSky: true, checkpointReason: nextLessonIdx !== prevLessonIdx ? "chapter" : "step" });
    },
    getGuidedCheckpointState,
    enforceGuidedViewportCheckpoint,
    seekGuidedStep,
    pauseGuidedTour,
    resumeGuidedTour,
    toggleGuidedDetailedSky,
    renderGuidedFinale,
    getGuidedState: () => {
      const camSt = guidedCamera.getState();
      return {
        open: isGuidedTourOpen,
        lessonIdx: guidedState.lessonIdx,
        stepIdx: guidedState.stepIdx,
        beatIdx: guidedState.beatIdx,
        playing: guidedState.playing,
        paceRate: guidedState.paceRate,
        voiceEnabled: guidedState.voiceEnabled,
        musicEnabled: guidedState.musicEnabled,
        detailedSkyView: guidedState.detailedSkyView,
        precessionActive: guidedState.precessionActive,
        precessionYear: guidedState.precessionYear,
        stepElapsedSec: guidedState.stepElapsedSec,
        stepDurationSec: guidedState.stepDurationSec,
        completed: guidedState.completed,
        loadedClipUrl: guidedLoadedClipUrl,
        orreryOpen: guidedState.orreryOpen,
        portalKind: guidedState.portalKind,
        collarOpen: guidedState.collarOpen,
        collarMode: guidedState.lastCollarMode,
        apertureZoom: Number(camSt.zoom.toFixed(3)),
        apertureTargetZoom: Number(camSt.targetZoom.toFixed(3)),
        prevDisabled: Boolean(btnGuidedPrev?.disabled),
        moonTimelapseActive: guidedState.moonTimelapseActive,
        renderedOffset,
        activePresetId,
      };
    },
    setTimelineSpan,
    getTimelineSpan: () => timelineSpan,
    setMobileActiveTab,
    getMobileActiveTab: () => mobileActiveTab,
    setMyAspectsOnSky,
    isMyAspectsOnSky: () => showMyAspectsOnSky,
    getSkyDemoState: () => ({
      activeDemo: activeDemo ? { kind: activeDemo.kind, stepIdx: activeDemo.stepIdx, tourPlaying: activeDemo.tourPlaying } : null,
      engineDemo: engine.getSkyDemoState?.() ?? null,
    }),
    isPlaying: () => isPlaying,
    stearnsMargins,
    selectClusterInset: (code) => stearnsMargins.selectClusterInset(code),
    getActiveClusterInset: () => stearnsMargins.getActiveClusterInset(),
    setPreset: (id, immediate = true) => {
      const norm = parsePresetParam(id);
      engine.setPreset(norm, { immediate });
      syncPresetButtons(norm);
      skySight?.handlePresetChange?.(norm);
      stateBus.dispatch(ACTION_TYPES.SET_THEME, { theme: norm });
      engine.renderOnce(0);
    },
    setCameraMode: (mode, immediate = true) => {
      selectView(mode);
      if (immediate) engine.setCameraMode(mode, { immediate: true });
      engine.renderOnce(0);
    },
    setLayoutMode: (mode) => {
      selectFrame(mode);
      engine.renderOnce(0);
    },
    setFullScreen: (on) => {
      setFullScreenMode(on);
      engine.renderOnce(0);
    },
    isFullScreen: () => isFullScreenMode,
    openMobileIndex,
    jumpToMobileFolio,
    setMode: (mode, opts = {}) => {
      setMode(mode, { immediate: true, ...opts });
      engine.renderOnce(0);
    },
    setOffsetMinutes: (min, scrubbing = false) => {
      targetOffset = min;
      applySkyAtContinuousOffset(min, scrubbing, !scrubbing);
      engine.renderOnce(0);
    },
    setObservationDateTime: (isoOrDate) => {
      const ms = isoOrDate instanceof Date ? isoOrDate.getTime() : Date.parse(String(isoOrDate || ""));
      if (!Number.isFinite(ms)) return false;
      if (isPlaying) setPlaying(false);
      if (activeMode !== "local") setMode("local", { immediate: true, bypassGate: true });
      if (timelineSpan !== "24h") setTimelineSpan("24h");
      const tzMin = localProfile?.ianaTz
        ? getIanaOffsetMinAtUtc(localProfile.ianaTz, ms)
        : (toFiniteNumberOrNull(localBaseTime?.tzOffsetMin) ?? 0);
      const effTzMin = toFiniteNumberOrNull(tzMin) ?? 0;
      const sign = effTzMin < 0 ? "-" : "+";
      const absM = Math.abs(Math.round(effTzMin));
      const tzOffsetStr = `${sign}${String(Math.floor(absM / 60)).padStart(2, "0")}:${String(absM % 60).padStart(2, "0")}`;
      const localDate = new Date(ms + effTzMin * 60000);
      const dateStr = `${localDate.getUTCFullYear()}-${String(localDate.getUTCMonth() + 1).padStart(2, "0")}-${String(localDate.getUTCDate()).padStart(2, "0")}`;
      const minuteOfDay = localDate.getUTCHours() * 60 + localDate.getUTCMinutes() + localDate.getUTCSeconds() / 60;
      localProfile = {
        ...localProfile,
        dateStr,
        timeStr: "00:00:00",
        tzOffsetStr,
      };
      localBaseTime = computeTimeState(localProfile.dateStr, localProfile.timeStr, localProfile.tzOffsetStr, localProfile.lonDeg);
      lastLocalMinuteOfDay = minuteOfDay;
      targetOffset = minuteOfDay;
      lastBriefKey = "";
      applySkyAtContinuousOffset(minuteOfDay, false, true);
      engine.snapLabelMotion();
      engine.renderOnce(0);
      stateBus.dispatch(ACTION_TYPES.SET_SKY_STATE, {
        skyState: currentSkyState,
        observationDate: getCurrentObservationIso(),
        truthSnapshot: getOrComputeVerifiedTruthSnapshot({ force: true }),
      });
      return true;
    },
    openDossier: () => constellationInspector.openOverlay(),
    closeDossier: () => constellationInspector.closeOverlay(),
    openZoomPlate,
    closeZoomPlate,
    getActiveZoomPane: () => activeZoomPane,
    isolate: (tokens, snap = true) => {
      resetFilterFlags();
      const ids = (Array.isArray(tokens) ? tokens : [tokens])
        .map((t) => resolveEntityIdToken(t, catalogs))
        .filter((x) => x != null);
      replaceAtlasStack(ids, ids[0] ?? null);
      if (snap) {
        engine.snapFocus();
        engine.snapLabelMotion();
        engine.renderOnce(0);
      }
      return ids;
    },
    clearIsolation: () => {
      clearAllIsolation();
      engine.snapFocus();
      engine.renderOnce(0);
    },
    setPlaying,
    setZoom: (z) => {
      zenithZoom = z;
      engine.setZoom(z);
      clampZenithPanForZoom();
      if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
      engine.renderOnce(0);
    },
    setPan: (x, y) => {
      zenithPanX = x;
      zenithPanY = y;
      engine.setPan(x, y);
      if (isGuidedTourOpen) guidedState.userManualTapOverride = true;
      engine.renderOnce(0);
    },
    enterExplorerFromTarot,
    returnToTarotCard,
    setAppView,
    getAppView: () => appView,
    isTarotIntro: () => isTarotIntro,
    openMobileSheet,
    closeMobileSheet,
    getActiveMobileSheet: () => activeMobileSheet,
    mobileInstruments,
    getCurrentSkyState: () => currentSkyState,
    assignCompassPoint,
    setBearing: (deg) => {
      engine.setCompassBearing?.(deg);
      syncMobileApertureCollar();
      syncCompassBearingMirrors();
      engine.renderOnce(0);
    },
    openFsFloatingPanel,
    closeFsFloatingPanel,
    collapseAllOpenUi,
    selectPreset,
    openDuneShowing: () => duneShowingController.open(),
    closeDuneShowing: () => duneShowingController.close(),
    applyDuneShowing,
    getDuneShowing: () => activeDuneShowing,
    openOnboarding: (opts) => onboardingController?.openBirthSetup(opts),
    startAppTour: (opts) => onboardingController?.startAppTour(opts),
    replayFullOnboarding: () => onboardingController?.replayFullOnboarding(),
    closeOnboarding: () => onboardingController?.close(),
    isOnboardingOpen: () => Boolean(onboardingController?.isOpen?.()),
    skySight,
    enterSkySight,
    isUsingSampleProfile: () => Boolean(isSampleBirthProfile),
    getLedaTracks: () => ledaPersonalizer.getAvailableTracks(),
    compilePersonalizedLeda: (mode, opts) => ledaPersonalizer.compileTrack(mode, opts),
    openPersonalizedLeda,
    openPersonalizedTour,
    openDefaultGuidedExperience,
    getActivePersonalTour: () => guidedState.activePersonalTour,
    personalGuideClient,
    ledaPersonalizer,
    soundEngine,
    stateBus,
  };

  // Synchronous 6-Surface Push-Down StateBus Subscriptions (1: Side Panel, 2: Outer Collar,
  // 3: Map Legend, 4: Focus Pin & Wedges, 5: Brass Compass, 6: Daily Leda)
  let isBusFanoutActive = false;
  stateBus.subscribeSurface("sidePanel", (surfState, fullState) => {
    if (isBusFanoutActive) return;
    isBusFanoutActive = true;
    try {
      if (leftMarginEl) {
        leftMarginEl.dataset.syncedRevision = String(fullState.revision);
        leftMarginEl.dataset.targetKey = String(surfState.targetKey || "");
        leftMarginEl.dataset.timeUnknown = String(Boolean(surfState.timeUnknown));
      }
      const liveSummary = stearnsMargins.getSurfaceSummary?.();
      if (liveSummary) {
        stateBus.markSurfaceSynced("sidePanel", {
          headline: liveSummary.headline || surfState.headline,
          birthStamp: liveSummary.birthStamp || surfState.birthStamp,
          targetKey: liveSummary.targetKey || surfState.targetKey,
          timeUnknown: Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown),
        });
      }
    } finally {
      isBusFanoutActive = false;
    }
  });

  stateBus.subscribeSurface("outerCollar", (surfState, fullState) => {
    const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown);
    const activeHouse = isNoon ? null : toFiniteNumberOrNull(surfState.activeHouse);
    if (guidedCollarHostEl) {
      guidedCollarHostEl.dataset.syncedRevision = String(fullState.revision);
      guidedCollarHostEl.dataset.activeSign = String(surfState.activeSign || "");
      guidedCollarHostEl.dataset.activeHouse = activeHouse !== null ? String(activeHouse) : "";
    }
    stateBus.markSurfaceSynced("outerCollar", {
      mode: guidedState.lastCollarMode || surfState.mode || activeMode,
      activeSign: surfState.activeSign,
      activeBody: surfState.activeBody,
      activeHouse,
    });
  });

  stateBus.subscribeSurface("mapLegend", (surfState, fullState) => {
    if (skyMapLegendEl) {
      skyMapLegendEl.dataset.syncedRevision = String(fullState.revision);
      skyMapLegendEl.dataset.activeLayer = String(surfState.activeLayer || "both");
      skyMapLegendEl.dataset.activeEntityKey = String(surfState.activeEntityKey || "");
      skyMapLegendEl.dataset.highlightedBody = String(surfState.highlightedBody || "");
      skyMapLegendEl.dataset.theme = String(fullState.theme || "");
      skyMapLegendEl.dataset.veil = String(fullState.veil || "figures");
    }
    stateBus.markSurfaceSynced("mapLegend", {
      activeLayer: surfState.activeLayer,
      activeEntityKey: surfState.activeEntityKey,
      highlightedBody: surfState.highlightedBody,
    });
  });

  stateBus.subscribeSurface("focusPin", (surfState, fullState) => {
    if (!surfState.visible && !activeDemo && inspectedEntityIndex == null && skyFocusPinEl) {
      skyFocusPinEl.hidden = true;
      if (skyFocusPinLabelEl) skyFocusPinLabelEl.textContent = "";
    }
    const liveWedges = extractActiveWedgesForBus();
    const domVisible = Boolean(skyFocusPinEl && !skyFocusPinEl.hidden);
    const domLabel = domVisible && skyFocusPinLabelEl
      ? String(skyFocusPinLabelEl.textContent || "").trim()
      : "";
    if (skyFocusPinEl) {
      skyFocusPinEl.dataset.syncedRevision = String(fullState.revision);
    }
    stateBus.markSurfaceSynced("focusPin", {
      visible: domVisible,
      label: domVisible ? domLabel : "",
      wedgeCount: liveWedges.length || surfState.wedgeCount,
      wedgeSigns: liveWedges.length
        ? liveWedges.map((w) => w.signName).filter(Boolean)
        : surfState.wedgeSigns,
    });
  });

  stateBus.subscribeSurface("brassCompass", (surfState, fullState) => {
    const isActive = Boolean(compassState.active);
    if (!isActive && skyCompassArcLabelEl) {
      skyCompassArcLabelEl.hidden = true;
      skyCompassArcLabelEl.textContent = "";
    }
    const domReadout = isActive
      ? [compassSepDegEl?.textContent, compassAspectValEl?.textContent]
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .join(" \u00b7 ")
      : "";
    if (compassDrawerEl) {
      compassDrawerEl.dataset.syncedRevision = String(fullState.revision);
    }
    stateBus.markSurfaceSynced("brassCompass", {
      active: isActive,
      domain: isActive ? surfState.domain : null,
      readout: isActive ? (surfState.readout || domReadout) : "",
    });
  });

  stateBus.subscribeSurface("dailyLeda", (surfState, fullState) => {
    const domCaption = guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : "";
    if (guidedCaptionTextEl) {
      guidedCaptionTextEl.dataset.syncedRevision = String(fullState.revision);
      guidedCaptionTextEl.dataset.beatId = String(guidedState.activeBeatId || surfState.beatId || "");
      guidedCaptionTextEl.dataset.personaId = String(resolveActivePersonaId() || "");
    }
    stateBus.markSurfaceSynced("dailyLeda", {
      beatId: guidedState.activeBeatId || surfState.beatId,
      caption: domCaption || surfState.caption,
      personaId: resolveActivePersonaId(),
    });
  });

  // Keep both #natal-showcase-strip and .guided-showcase-switcher pills strictly in sync with stateBus.activePersonaId
  stateBus.subscribe((fullState) => {
    const pid = fullState.activePersonaId && fullState.activePersonaId !== "custom"
      ? fullState.activePersonaId
      : "";
    for (const btn of document.querySelectorAll("[data-showcase-persona]")) {
      const on = btn.dataset.showcasePersona === pid;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
    for (const btn of document.querySelectorAll("[data-guided-showcase]")) {
      const on = btn.dataset.guidedShowcase === pid;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    }
  });

  // Initial synchronized boot snapshot across all 6 surfaces & canonical push-down slices
  stateBus.dispatch(ACTION_TYPES.SYNC_ALL, {
    activeProfile: birthProfile,
    activePersonaId: resolveActivePersonaId(birthProfile),
    observationDate: getCurrentObservationIso(),
    truthSnapshot: getOrComputeVerifiedTruthSnapshot(),
    skyState: currentSkyState,
    natalChart,
    theme: activePresetId,
    veil: skyVeilMode,
    layers: {
      showGoldMarkers: Boolean(showGoldMarkers),
      showCyanMarkers: Boolean(showCyanMarkers),
      showAspectBeams: Boolean(showAspectBeams),
      showMyAspectsOnSky: Boolean(showMyAspectsOnSky),
    },
    observer: localProfile,
    atlasStack: [...atlasStack],
    activeMode,
    activeView: appView,
  });

  function getSyncedState() {
    const snap = stateBus.getSyncedStateSnapshot();
    const activeShowcaseBtn = document.querySelector("#natal-showcase-strip [data-showcase-persona].is-active");
    const activeGuidedBtn = document.querySelector(".guided-showcase-switcher [data-guided-showcase].is-active");
    return {
      ...snap,
      domParity: {
        sidePanelStamp: stMiniNatalStamp ? String(stMiniNatalStamp.textContent || "").trim() : "",
        sidePanelHeadline: stearnsMargins.getSurfaceSummary?.().headline || "",
        activeShowcasePill: activeShowcaseBtn?.dataset?.showcasePersona || null,
        activeGuidedShowcasePill: activeGuidedBtn?.dataset?.guidedShowcase || null,
        showcasePersonaCount: document.querySelectorAll("#natal-showcase-strip [data-showcase-persona]").length,
        guidedShowcaseCount: document.querySelectorAll(".guided-showcase-switcher [data-guided-showcase]").length,
        collarVisible: Boolean(guidedCollarPortalEl && !guidedCollarPortalEl.hidden),
        collarMode: guidedState.lastCollarMode || null,
        focusPinVisible: Boolean(skyFocusPinEl && !skyFocusPinEl.hidden),
        focusPinLabel: skyFocusPinLabelEl ? String(skyFocusPinLabelEl.textContent || "").trim() : "",
        compassActive: Boolean(compassState.active),
        compassReadout: [compassSepDegEl?.textContent, compassAspectValEl?.textContent]
          .map((s) => String(s || "").trim())
          .filter(Boolean)
          .join(" \u00b7 "),
        ledaBeatId: guidedState.activeBeatId || null,
        ledaCaption: guidedCaptionTextEl ? String(guidedCaptionTextEl.textContent || "").trim() : "",
        tarotSurface: tarotIntroOverlayEl?.dataset?.tarotSurface || tarotSurface,
        tarotVisible: Boolean(tarotIntroOverlayEl && !tarotIntroOverlayEl.hidden),
        appView,
        presetId: activePresetId,
        skyMode: activeMode,
        isFullScreenMode: Boolean(isFullScreenMode),
        timeUnknown: Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown),
      },
    };
  }

  // Lightweight Print Shop Mode Bridge (`/heavens/?mode=shop`)
  if (isShopMode) {
    const buildShopBridgeUrl = () => {
      const prof = activeMode === "birth" ? birthProfile : localProfile;
      const out = new URL("/prints/", window.location.origin);
      const dateStr = currentSkyState?.dateStr || prof?.dateStr || "";
      if (dateStr) out.searchParams.set("date", dateStr);
      const timeRaw = currentSkyState?.timeStr || prof?.timeStr || "";
      const timeKnown = activeMode === "birth" ? !Boolean(birthProfile?.timeUnknown) : true;
      if (timeRaw && timeKnown) {
        out.searchParams.set("time", String(timeRaw).slice(0, 5));
        out.searchParams.set("exact", "1");
      } else {
        out.searchParams.set("exact", "0");
      }
      const latNum = toFiniteNumberOrNull(prof?.latDeg);
      const lonNum = toFiniteNumberOrNull(prof?.lonDeg);
      if (latNum !== null && lonNum !== null) {
        out.searchParams.set("lat", latNum.toFixed(4));
        out.searchParams.set("lon", lonNum.toFixed(4));
      }
      const label = prof?.label || currentSkyState?.locationName || "";
      if (label) out.searchParams.set("label", label);
      if (prof?.ianaTz) out.searchParams.set("ianaTz", prof.ianaTz);
      if (activePresetId) out.searchParams.set("preset", activePresetId);
      if (skyVeilMode) out.searchParams.set("veil", skyVeilMode);
      const focusedCodes = [];
      if (engine?.focus?.selected?.size > 0 && Array.isArray(catalogs?.meta?.constellations)) {
        for (const idx of engine.focus.selected) {
          const con = catalogs.constellationByEntity?.get?.(idx)
            || catalogs.meta.constellations.find((c) => c.entityIndex === idx);
          if (con?.iauCode) focusedCodes.push(con.iauCode);
        }
      }
      if (focusedCodes.length > 0) {
        out.searchParams.set("focus", focusedCodes.join(","));
      }
      const attr = window.PathfindrTelemetry?.getAttribution?.() || {};
      for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
        const v = attr[k] || params.get(k);
        if (v && !out.searchParams.has(k)) out.searchParams.set(k, String(v).slice(0, 128));
      }
      return `${out.pathname}${out.search}`;
    };

    const bridge = document.createElement("aside");
    bridge.id = "heavens-shop-bridge";
    bridge.className = "heavens-shop-bridge";
    bridge.setAttribute("aria-label", "Print Shop Mode");
    bridge.innerHTML = `<span class="heavens-shop-bridge__label">Print Shop Mode</span><span aria-hidden="true">&middot;</span><a class="heavens-shop-bridge__link" href="/prints/">Order This Sky &rarr;</a>`;
    const linkEl = bridge.querySelector(".heavens-shop-bridge__link");
    const syncHref = () => {
      if (linkEl) linkEl.href = buildShopBridgeUrl();
    };
    linkEl?.addEventListener("pointerenter", syncHref);
    linkEl?.addEventListener("focus", syncHref);
    linkEl?.addEventListener("click", () => {
      syncHref();
      trackHeavensEvent("heavens_shop_clicked", {
        product: "all",
        sky_mode: activeMode,
        preset: activePresetId,
        surface: "shop_bridge",
      }, { funnelStep: "heavens_shop_clicked", urgent: true, beacon: true });
    });
    syncHref();
    document.body.appendChild(bridge);
  }

  window.__heavensDebug = Object.freeze({
    ...(window.__heavensDebug && typeof window.__heavensDebug === "object" ? window.__heavensDebug : {}),
    getGuidedCheckpointState,
    getSyncedState,
  });
}

main().catch((err) => {
  console.error("[Map of the Heavens] Boot error:", err);
  const veil = document.getElementById("loading-veil");
  if (veil) {
    veil.classList.remove("is-hidden");
    veil.classList.add("is-boot-error");
    veil.hidden = false;
    veil.textContent = "";
    const span = document.createElement("span");
    span.className = "loading-title";
    span.style.letterSpacing = "0.06em";
    span.style.color = "#e89b8e";
    span.textContent = `Render Error: ${String(err?.message || err)}`;
    veil.appendChild(span);

    const retryBtn = document.createElement("button");
    retryBtn.id = "btn-boot-retry";
    retryBtn.type = "button";
    retryBtn.className = "loading-retry-btn";
    retryBtn.textContent = "Retry";
    retryBtn.addEventListener("click", () => {
      window.location.reload();
    });
    veil.appendChild(retryBtn);
  }
});
