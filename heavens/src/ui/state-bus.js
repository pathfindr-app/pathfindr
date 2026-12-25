/**
 * Map of the Heavens — Universal Reactive Single-Source-of-Truth State Bus
 * =========================================================================
 * Zero-dependency reactive state bus (identical in Node and Browser) that
 * routes every Explorer click, Showcase Persona / Birth Profile switch,
 * Observation Date/Offset scrub, Brass Compass measurement, Guided Tour beat,
 * and Daily Leda script update through ONE canonical state & ONE verified
 * truth snapshot, fanning out synchronously to all 6 UI surfaces:
 *
 *   1. sidePanel    — Side Reading Panel / Inspector (`stearnsMargins`)
 *   2. outerCollar  — Outer Instrument Border / Margin / Collar
 *   3. mapLegend    — Map Legend & Celestial Keys
 *   4. focusPin     — Projected On-Map Focus Pin & Active 30° Tropical Wedges
 *   5. brassCompass — Brass Compass Readout (strictly Law 3 via compass-engine.js)
 *   6. dailyLeda    — Daily Leda Reading Script / Active Guided Beat
 *
 * Strictly enforces:
 *   - Law 2: `toFiniteNumberOrNull` on all numeric fields (zero null-to-0 coercion).
 *   - Law 3: Astronomy (IAU constellations / stars / sky arcs) never bleeds into
 *            Astrology (tropical 30° signs / planetary aspects).
 *   - Noon-Chart Honesty: `activeProfile?.timeUnknown === true` => `activeHouse === null`
 *            on every surface and snapshot, never fabricated.
 */

import {
  classifyCompassTarget,
  isAstrologicalTarget,
  isConstellationTarget,
  normalizeCanonicalBodyName,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  dateToJdUtc,
  jdToGmstDeg,
  jdUtcToIsoTimestamp,
  jdUtcToLocalParts,
  parseTzOffsetMin,
} from "../ephemeris/ephemeris.js";

export const STATE_BUS_VERSION = "heavens.state-bus.v1";

export const SURFACE_NAMES = Object.freeze([
  "sidePanel",
  "outerCollar",
  "mapLegend",
  "focusPin",
  "brassCompass",
  "dailyLeda",
]);

export const ACTION_TYPES = Object.freeze({
  SET_PROFILE: "SET_PROFILE",
  SELECT_PERSONA: "SELECT_PERSONA",
  SET_OBSERVATION: "SET_OBSERVATION",
  SET_TRUTH_SNAPSHOT: "SET_TRUTH_SNAPSHOT",
  SELECT_TARGET: "SELECT_TARGET",
  CLEAR_SELECTION: "CLEAR_SELECTION",
  SET_ACTIVE_ASPECT: "SET_ACTIVE_ASPECT",
  SET_MODE: "SET_MODE",
  SET_VIEW: "SET_VIEW",
  SET_THEME: "SET_THEME",
  SET_VEIL: "SET_VEIL",
  SET_LAYERS: "SET_LAYERS",
  SET_OBSERVER: "SET_OBSERVER",
  SET_SKY_STATE: "SET_SKY_STATE",
  SET_ACTIVE_DEMO: "SET_ACTIVE_DEMO",
  SET_ATLAS_STACK: "SET_ATLAS_STACK",
  SET_ACTIVE_WEDGES: "SET_ACTIVE_WEDGES",
  UPDATE_COMPASS: "UPDATE_COMPASS",
  SET_GUIDED_BEAT: "SET_GUIDED_BEAT",
  SET_LEDA_STATE: "SET_LEDA_STATE",
  SET_CHRONOMETER: "SET_CHRONOMETER",
  SET_VIEW_TRANSFORM: "SET_VIEW_TRANSFORM",
  SET_NATAL_WHEEL: "SET_NATAL_WHEEL",
  RESET_VIEW: "RESET_VIEW",
  SYNC_ALL: "SYNC_ALL",
});

const VALID_MODES = new Set(["local", "birth", "outlook", "guided", "compass"]);
const VALID_VIEWS = new Set(["tarot", "sky", "wheel", "relief3d", "skysight"]);
const VALID_VEILS = new Set(["figures", "veiled", "stars", "planets", "focus"]);
const VALID_TARGET_KINDS = new Set(["planet", "star", "constellation", "natal", "aspect"]);

const MONTHS_SHORT = Object.freeze([
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]);

const ZODIAC_SIGN_NAMES = Object.freeze([
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
]);

function resolveZodiacSignIndex(signName, eclLonDeg = null) {
  if (typeof signName === "string" && signName.trim()) {
    const low = signName.trim().toLowerCase();
    const idx = ZODIAC_SIGN_NAMES.findIndex((s) => s.toLowerCase() === low);
    if (idx >= 0) return idx;
  }
  const lon = toFiniteNumberOrNull(eclLonDeg);
  if (lon !== null) {
    return Math.floor((((lon % 360) + 360) % 360) / 30) % 12;
  }
  return null;
}

function cleanString(val, fallback = "") {
  if (val === null || val === undefined) return fallback;
  return String(val).trim();
}

function cleanNullableString(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function formatCleanBirthStamp(profile) {
  if (!profile || typeof profile !== "object") return "Birth Sky";
  const city = cleanString(profile.label || profile.locationName || "").split(",")[0].trim();
  const rawDate = cleanString(profile.dateStr || "");
  const m = rawDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const namePrefix = cleanString(profile.firstName || "");
  const noonSuffix = profile.timeUnknown ? " \u00b7 Noon Chart" : "";

  if (m) {
    const y = toFiniteNumberOrNull(m[1]);
    const mo = toFiniteNumberOrNull(m[2]);
    const d = toFiniteNumberOrNull(m[3]);
    if (y !== null && mo !== null && d !== null && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      const mon = MONTHS_SHORT[mo - 1];
      const baseDate = `${mon} ${d}, ${y}`;
      const parts = [namePrefix, baseDate, city].filter(Boolean);
      return `${parts.join(" \u00b7 ")}${noonSuffix}`;
    }
  }
  const fallbackParts = [namePrefix, "Birth Sky", city].filter(Boolean);
  return `${fallbackParts.join(" \u00b7 ")}${noonSuffix}`;
}

function sanitizeProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: cleanNullableString(raw.id),
    firstName: cleanString(raw.firstName || ""),
    label: cleanString(raw.label || raw.locationName || ""),
    locationName: cleanString(raw.locationName || raw.label || ""),
    titleLocation: cleanString(raw.titleLocation || ""),
    dateStr: cleanString(raw.dateStr || ""),
    timeStr: cleanString(raw.timeStr || ""),
    tzOffsetStr: cleanString(raw.tzOffsetStr || ""),
    tzLabel: cleanString(raw.tzLabel || ""),
    ianaTz: cleanNullableString(raw.ianaTz),
    latDeg: toFiniteNumberOrNull(raw.latDeg),
    lonDeg: toFiniteNumberOrNull(raw.lonDeg),
    timeUnknown: Boolean(raw.timeUnknown),
    isSample: Boolean(raw.isSample),
  };
}

function sanitizeObservationDate(raw) {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) {
    return Number.isFinite(raw.getTime()) ? raw.toISOString() : null;
  }
  if (typeof raw === "number") {
    const num = toFiniteNumberOrNull(raw);
    if (num === null) return null;
    const d = new Date(num);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function sanitizeSelectedTarget(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawKind = cleanNullableString(raw.kind);
  const kind = rawKind && VALID_TARGET_KINDS.has(rawKind) ? rawKind : null;
  const isConst = kind === "constellation" || isConstellationTarget(raw);
  const isStar = kind === "star";
  const isAstro = isConst || isStar
    ? false
    : (typeof raw.isAstrological === "boolean"
        ? raw.isAstrological
        : (kind === "planet" || kind === "natal" || kind === "aspect" || isAstrologicalTarget(raw)));

  const entityNum = toFiniteNumberOrNull(raw.entityIndex);
  const entityIndex = entityNum !== null && Number.isInteger(entityNum) ? entityNum : null;

  const rawName = cleanString(raw.name || raw.label || "");
  const canonicalName = isAstro ? (normalizeCanonicalBodyName(rawName) || rawName) : rawName;

  return {
    kind,
    id: cleanNullableString(raw.id ?? raw.sourceKey ?? canonicalName ?? (entityIndex !== null ? String(entityIndex) : null)),
    name: canonicalName,
    entityIndex,
    // Law 3: Constellations & stars NEVER inherit tropical zodiac sign/longitude as astrology metadata
    signName: isAstro ? cleanNullableString(raw.signName) : null,
    degInSign: isAstro ? toFiniteNumberOrNull(raw.degInSign) : null,
    eclLonDeg: isConst ? null : toFiniteNumberOrNull(raw.eclLonDeg),
    iauCode: cleanNullableString(raw.iauCode ?? raw.hostConIauCode),
    altDeg: toFiniteNumberOrNull(raw.altDeg),
    isRetrograde: Boolean(raw.isRetrograde),
    isAstrological: isAstro,
    houseNum: isAstro ? toFiniteNumberOrNull(raw.houseNum ?? raw.house) : null,
  };
}

function sanitizeActiveAspect(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawTransit = cleanNullableString(raw.transitBody ?? raw.liveBody ?? raw.transitBodyName ?? raw.transitPlanet);
  const rawNatal = cleanNullableString(raw.natalBody ?? raw.natalBodyName ?? raw.natalLabel);
  return {
    transitBody: rawTransit ? (normalizeCanonicalBodyName(rawTransit) || rawTransit) : null,
    natalBody: rawNatal ? (normalizeCanonicalBodyName(rawNatal) || rawNatal) : null,
    aspectName: cleanNullableString(raw.aspectName),
    exactAngleDeg: toFiniteNumberOrNull(raw.exactAngleDeg ?? raw.angleDeg),
    orbDeg: toFiniteNumberOrNull(raw.orbDeg),
    summary: cleanString(raw.summary ?? raw.headline ?? ""),
  };
}

function sanitizeWedges(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const w of rawList) {
    if (!w || typeof w !== "object") continue;
    const startLonDeg = toFiniteNumberOrNull(w.startLonDeg);
    const endLonDeg = toFiniteNumberOrNull(w.endLonDeg);
    const signIndex = toFiniteNumberOrNull(w.signIndex);
    const markerLonDeg = toFiniteNumberOrNull(w.markerLonDeg);
    if (startLonDeg === null && endLonDeg === null && signIndex === null) continue;
    const resolvedIdx = signIndex !== null && Number.isInteger(signIndex) && signIndex >= 0 && signIndex <= 11
      ? signIndex
      : (startLonDeg !== null ? (Math.floor((((startLonDeg % 360) + 360) % 360) / 30) % 12) : null);
    out.push({
      signIndex: resolvedIdx,
      signName: cleanNullableString(w.signName),
      startLonDeg: startLonDeg !== null ? startLonDeg : (resolvedIdx !== null ? resolvedIdx * 30 : null),
      endLonDeg: endLonDeg !== null ? endLonDeg : (resolvedIdx !== null ? resolvedIdx * 30 + 30 : null),
      markerLonDeg,
      tone: cleanString(w.tone || "gold"),
      label: cleanString(w.label || ""),
    });
  }
  return out;
}

function sanitizeCompassPoint(pt) {
  if (!pt || typeof pt !== "object") return null;
  const taxonomy = classifyCompassTarget(pt);
  const isConst = taxonomy === "constellation";
  const entityNum = toFiniteNumberOrNull(pt.entityIndex);
  const isAstro = isAstrologicalTarget(pt);
  const rawBody = cleanNullableString(pt.bodyName ?? pt.name);
  const canonBody = isAstro && rawBody ? (normalizeCanonicalBodyName(rawBody) || rawBody) : rawBody;
  return {
    kind: cleanNullableString(pt.kind) || taxonomy,
    taxonomy,
    sourceKey: cleanNullableString(pt.sourceKey ?? pt.id),
    label: cleanString(pt.label || canonBody || pt.name || ""),
    bodyName: canonBody,
    entityIndex: entityNum !== null && Number.isInteger(entityNum) ? entityNum : null,
    eclLonDeg: isConst ? null : toFiniteNumberOrNull(pt.eclLonDeg),
    hostConIauCode: cleanNullableString(pt.hostConIauCode ?? pt.iauCode),
    hostConName: cleanNullableString(pt.hostConName),
    isNatal: Boolean(pt.isNatal || pt.kind === "natal"),
    isAstrological: isAstro,
  };
}

function sanitizeCompassMeasurement(raw) {
  if (!raw || typeof raw !== "object") return null;
  const mode = cleanNullableString(raw.mode);
  const isAstroMode = mode === "astrological_aspect";
  const sepDeg = toFiniteNumberOrNull(raw.sepDeg ?? raw.greatCircleDeg);
  const eclDelta = isAstroMode ? toFiniteNumberOrNull(raw.eclDelta ?? raw.eclipticDeltaDeg) : null;
  const aspectMatch = isAstroMode && raw.aspectMatch && typeof raw.aspectMatch === "object"
    ? {
        name: cleanNullableString(raw.aspectMatch.name),
        angleDeg: toFiniteNumberOrNull(raw.aspectMatch.angleDeg ?? raw.aspectMatch.angle ?? raw.aspectMatch.deg),
        orbDeg: toFiniteNumberOrNull(raw.aspectMatch.orbDeg ?? raw.aspectMatch.orb),
      }
    : null;
  const nearestAspect = isAstroMode && raw.nearestAspect && typeof raw.nearestAspect === "object"
    ? {
        name: cleanNullableString(raw.nearestAspect.name),
        angleDeg: toFiniteNumberOrNull(raw.nearestAspect.angleDeg ?? raw.nearestAspect.angle ?? raw.nearestAspect.deg),
      }
    : null;

  return {
    mode,
    domain: isAstroMode ? "astrology" : (mode ? "astronomy" : null),
    sepDeg,
    eclDelta,
    aspectMatch,
    nearestAspect,
    nearestGap: isAstroMode ? toFiniteNumberOrNull(raw.nearestGap) : null,
    readout: cleanString(raw.readout || ""),
  };
}

function sanitizeCompassState(raw, prev = null) {
  const base = prev || { active: false, anchorA: null, anchorB: null, measurement: null };
  if (!raw || typeof raw !== "object") return { ...base };
  const active = raw.active !== undefined ? Boolean(raw.active) : Boolean(base.active);
  if (!active) {
    return { active: false, anchorA: null, anchorB: null, measurement: null };
  }
  return {
    active: true,
    anchorA: raw.anchorA !== undefined ? sanitizeCompassPoint(raw.anchorA) : base.anchorA,
    anchorB: raw.anchorB !== undefined ? sanitizeCompassPoint(raw.anchorB) : base.anchorB,
    measurement: raw.measurement !== undefined ? sanitizeCompassMeasurement(raw.measurement) : base.measurement,
  };
}

function sanitizeLedaState(raw, prev = null) {
  const base = prev || { mode: null, beatId: null, caption: "", vetoVerdict: null };
  if (!raw || typeof raw !== "object") return { ...base };
  return {
    mode: raw.mode !== undefined ? cleanNullableString(raw.mode) : base.mode,
    beatId: raw.beatId !== undefined ? cleanNullableString(raw.beatId) : base.beatId,
    caption: raw.caption !== undefined ? cleanString(raw.caption) : base.caption,
    vetoVerdict: raw.vetoVerdict !== undefined ? cleanNullableString(raw.vetoVerdict) : base.vetoVerdict,
  };
}

function extractTruthMetadata(truthSnapshot) {
  if (!truthSnapshot || typeof truthSnapshot !== "object") return null;
  const nc = truthSnapshot.natalChart || {};
  const obs = truthSnapshot.observation || {};
  const timeUnknown = Boolean(truthSnapshot.timeUnknown || nc.timeUnknown || truthSnapshot.profile?.timeUnknown);
  const topTransit = Array.isArray(truthSnapshot.activeTransits) && truthSnapshot.activeTransits.length > 0
    ? truthSnapshot.activeTransits[0]
    : null;

  const pickSignSummary = (s) => {
    if (!s || typeof s !== "object") return null;
    return {
      name: cleanNullableString(s.name),
      degInSign: toFiniteNumberOrNull(s.degInSign),
      eclLonDeg: toFiniteNumberOrNull(s.eclLonDeg),
      degFormatted: cleanString(s.degFormatted || ""),
    };
  };

  return {
    schemaVersion: cleanNullableString(truthSnapshot.schemaVersion),
    engineVersion: cleanNullableString(truthSnapshot.engineVersion),
    timeUnknown,
    hemisphere: cleanNullableString(obs.hemisphere),
    jdUtc: toFiniteNumberOrNull(obs.jdUtc),
    lstDeg: toFiniteNumberOrNull(obs.lstDeg),
    latDeg: toFiniteNumberOrNull(obs.latDeg),
    lonDeg: toFiniteNumberOrNull(obs.lonDeg),
    sunSign: pickSignSummary(nc.sunSign),
    moonSign: pickSignSummary(nc.moonSign),
    risingSign: timeUnknown ? null : pickSignSummary(nc.risingSign),
    mcSign: timeUnknown ? null : pickSignSummary(nc.mcSign),
    dominantElement: cleanNullableString(truthSnapshot.elementProfile?.dominantElement),
    activeTransitCount: Array.isArray(truthSnapshot.activeTransits) ? truthSnapshot.activeTransits.length : 0,
    topTransit: topTransit
      ? {
          transitBody: cleanNullableString(topTransit.liveBody ?? topTransit.transitBody ?? topTransit.transitBodyName),
          natalBody: cleanNullableString(topTransit.natalBody ?? topTransit.natalBodyName),
          aspectName: cleanNullableString(topTransit.aspectName),
          orbDeg: toFiniteNumberOrNull(topTransit.orbDeg),
        }
      : null,
  };
}

function deepCloneJsonSafe(val) {
  if (val === null || val === undefined) return val === undefined ? null : val;
  if (typeof val === "boolean" || typeof val === "string") return val;
  if (typeof val === "number") return Number.isFinite(val) ? (Object.is(val, -0) ? 0 : val) : null;
  if (Array.isArray(val)) return val.map((item) => deepCloneJsonSafe(item));
  if (typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val)) {
      const v = val[k];
      if (typeof v === "function" || typeof v === "symbol" || v === undefined) continue;
      out[k] = deepCloneJsonSafe(v);
    }
    return out;
  }
  return null;
}

function isTimeUnknownState(state) {
  return Boolean(
    state.activeProfile?.timeUnknown === true ||
    state.truthSnapshot?.timeUnknown === true ||
    state.truthSnapshot?.natalChart?.timeUnknown === true
  );
}

function formatCompassSummaryReadout(cs) {
  if (!cs || !cs.active) return "";
  const m = cs.measurement;
  if (m) {
    if (m.readout) return m.readout;
    if (m.mode === "astrological_aspect") {
      const deltaStr = m.eclDelta !== null ? `${m.eclDelta.toFixed(1)}\u00b0` : "";
      if (m.aspectMatch?.name) {
        const orbStr = m.aspectMatch.orbDeg !== null ? ` (${m.aspectMatch.orbDeg.toFixed(1)}\u00b0 orb)` : "";
        return `${m.aspectMatch.name}${orbStr}${deltaStr ? ` \u00b7 \u0394\u03bb ${deltaStr}` : ""}`.trim();
      }
      return deltaStr ? `Ecliptic \u0394\u03bb ${deltaStr}` : "Astrological Measure";
    }
    // Law 3: Astronomy modes report Fixed Sky Arc ONLY, never aspect names
    if (m.sepDeg !== null) {
      return `${m.sepDeg.toFixed(1)}\u00b0 Fixed Sky Arc`;
    }
  }
  if (cs.anchorA && cs.anchorB) {
    return `${cs.anchorA.label} \u2194 ${cs.anchorB.label}`;
  }
  if (cs.anchorA) {
    return `Anchor A: ${cs.anchorA.label}`;
  }
  return "Compass Active";
}

function resolveCompassDomain(cs) {
  if (!cs || !cs.active) return null;
  if (cs.measurement?.mode) {
    return cs.measurement.mode === "astrological_aspect" ? "astrology" : "astronomy";
  }
  if (cs.anchorA && cs.anchorB) {
    return cs.anchorA.isAstrological && cs.anchorB.isAstrological ? "astrology" : "astronomy";
  }
  if (cs.anchorA) {
    return cs.anchorA.isAstrological ? "astrology" : "astronomy";
  }
  return null;
}

function deriveSurfaceSnapshots(state, overrides = {}, prevSyncedRevisions = null) {
  const revFor = (name) => (
    prevSyncedRevisions && Object.prototype.hasOwnProperty.call(prevSyncedRevisions, name)
      ? prevSyncedRevisions[name]
      : (state.surfaces?.[name]?.syncedRevision ?? 0)
  );
  const timeUnknown = isTimeUnknownState(state);
  const tgt = state.selectedTarget;
  const asp = state.activeAspect;
  const cs = state.compassState;
  const leda = state.ledaState;
  const wedges = state.activeWedges;

  // 1. Side Reading Panel / Inspector
  const birthStamp = formatCleanBirthStamp(state.activeProfile);
  let targetKey = null;
  let headline = "";
  if (tgt) {
    targetKey = `${tgt.kind || "target"}:${tgt.id || tgt.name || tgt.entityIndex || ""}`;
    if (tgt.isAstrological && tgt.signName) {
      const degPart = tgt.degInSign !== null ? `${Math.floor(tgt.degInSign)}\u00b0 ` : "";
      headline = `${tgt.name} \u00b7 ${degPart}${tgt.signName}`.trim();
    } else {
      headline = tgt.name || (tgt.iauCode ? `Constellation ${tgt.iauCode}` : "");
    }
  } else if (asp) {
    targetKey = `aspect:${asp.transitBody || ""}:${asp.natalBody || ""}:${asp.aspectName || ""}`;
    headline = asp.summary || `${asp.transitBody || ""} ${asp.aspectName || ""} ${asp.natalBody || ""}`.trim();
  } else if (state.truthSnapshot?.natalChart?.sunSign?.name) {
    const sun = state.truthSnapshot.natalChart.sunSign;
    const degPart = toFiniteNumberOrNull(sun.degInSign);
    const prefix = state.activeProfile?.firstName ? `${state.activeProfile.firstName} \u00b7 ` : "";
    headline = `${prefix}Sun ${degPart !== null ? `${Math.floor(degPart)}\u00b0 ` : ""}${sun.name}`.trim();
  }

  // 2. Outer Instrument Border / Margin / Collar
  const rawCollarOverride = overrides.outerCollar || {};
  const collarActiveSign = rawCollarOverride.activeSign !== undefined
    ? cleanNullableString(rawCollarOverride.activeSign)
    : (tgt
        ? (tgt.isAstrological && tgt.signName ? tgt.signName : null)
        : (wedges[0]?.signName || state.truthSnapshot?.natalChart?.sunSign?.name || null));
  const collarActiveBody = rawCollarOverride.activeBody !== undefined
    ? cleanNullableString(rawCollarOverride.activeBody)
    : (tgt?.name || asp?.transitBody || null);
  const rawHouse = rawCollarOverride.activeHouse !== undefined
    ? toFiniteNumberOrNull(rawCollarOverride.activeHouse)
    : (tgt?.isAstrological ? toFiniteNumberOrNull(tgt.houseNum) : null);
  // Strict Noon-Chart Honesty: timeUnknown === true => activeHouse MUST ALWAYS be null
  const collarActiveHouse = timeUnknown ? null : rawHouse;

  // 3. Map Legend & Keys
  const activeLayer = state.activeMode === "birth"
    ? "birth"
    : (state.activeMode === "local" ? "both" : state.activeMode);
  const activeEntityKey = tgt
    ? (tgt.id || tgt.name || (tgt.entityIndex !== null ? String(tgt.entityIndex) : null))
    : null;
  const highlightedBody = (tgt && (tgt.kind === "planet" || tgt.kind === "natal"))
    ? (tgt.name || null)
    : (asp?.transitBody || null);

  // 4. Projected On-Map Focus Pin & Active 30° Tropical Wedges
  // Only astrological planet/natal targets project a degree focus pin; constellations/cleared selections
  // clear the pin cleanly so stale planet text can never persist across target switches.
  const wedgeSigns = wedges.map((w) => w.signName).filter(Boolean);
  const isPinTarget = Boolean(tgt && (tgt.kind === "planet" || tgt.kind === "natal"));
  const pinLabel = isPinTarget
    ? (tgt.isAstrological && tgt.signName
        ? `${tgt.name} \u00b7 ${tgt.degInSign !== null ? `${Math.floor(tgt.degInSign)}\u00b0 ` : ""}${tgt.signName}`
        : tgt.name)
    : "";
  const pinVisible = Boolean(isPinTarget && pinLabel);

  // 5. Brass Compass Readout (Law 3 strict domain separation)
  const compassDomain = resolveCompassDomain(cs);
  const compassReadout = formatCompassSummaryReadout(cs);

  // 6. Daily Leda Reading Script / Active Beat
  const dailyLedaBeatId = state.activeBeatId ?? leda?.beatId ?? null;

  return {
    sidePanel: {
      syncedRevision: revFor("sidePanel"),
      headline: overrides.sidePanel?.headline !== undefined ? cleanString(overrides.sidePanel.headline) : headline,
      birthStamp: overrides.sidePanel?.birthStamp !== undefined ? cleanString(overrides.sidePanel.birthStamp) : birthStamp,
      targetKey: overrides.sidePanel?.targetKey !== undefined ? cleanNullableString(overrides.sidePanel.targetKey) : targetKey,
      timeUnknown,
    },
    outerCollar: {
      syncedRevision: revFor("outerCollar"),
      mode: rawCollarOverride.mode !== undefined ? cleanNullableString(rawCollarOverride.mode) : state.activeMode,
      activeSign: collarActiveSign,
      activeBody: collarActiveBody,
      activeHouse: collarActiveHouse,
    },
    mapLegend: {
      syncedRevision: revFor("mapLegend"),
      activeLayer: overrides.mapLegend?.activeLayer !== undefined ? cleanString(overrides.mapLegend.activeLayer) : activeLayer,
      activeEntityKey: overrides.mapLegend?.activeEntityKey !== undefined ? cleanNullableString(overrides.mapLegend.activeEntityKey) : activeEntityKey,
      highlightedBody: overrides.mapLegend?.highlightedBody !== undefined ? cleanNullableString(overrides.mapLegend.highlightedBody) : highlightedBody,
    },
    focusPin: {
      syncedRevision: revFor("focusPin"),
      visible: overrides.focusPin?.visible !== undefined ? Boolean(overrides.focusPin.visible) : pinVisible,
      label: overrides.focusPin?.label !== undefined ? cleanString(overrides.focusPin.label) : pinLabel,
      wedgeCount: wedges.length,
      wedgeSigns,
    },
    brassCompass: {
      syncedRevision: revFor("brassCompass"),
      active: Boolean(cs?.active),
      domain: compassDomain,
      readout: compassReadout,
    },
    dailyLeda: {
      syncedRevision: revFor("dailyLeda"),
      beatId: dailyLedaBeatId,
      caption: cleanString(leda?.caption || ""),
      personaId: state.activePersonaId || "custom",
    },
  };
}

/**
 * Create a reactive single-source-of-truth Heavens State Bus.
 * Works identically in Node tests and Browser runtime with zero external dependencies.
 */
function sanitizeChronometer(raw, prev = null) {
  const base = prev && typeof prev === "object" ? prev : {
    syncedRevision: 0,
    mode: "live",
    isoUtc: null,
    jdUtc: null,
    lstDeg: null,
    lstMode: "real_time",
    dateIso: "",
    dateSpoken: "",
    dateLabel: "",
    timeLabel: "",
    tzLabel: "",
    exactStamp: "",
    isLiveWallClock: false,
    locationLabel: "",
    kicker: "LIVE SKY",
    subLabel: "",
    precessionYear: null,
    progressFrac: 0,
  };
  if (!raw || typeof raw !== "object") return { ...base };
  const progress = toFiniteNumberOrNull(raw.progressFrac);
  const precYr = toFiniteNumberOrNull(raw.precessionYear);
  return {
    syncedRevision: toFiniteNumberOrNull(raw.syncedRevision) ?? base.syncedRevision,
    mode: cleanString(raw.mode ?? base.mode) || "live",
    isoUtc: raw.isoUtc !== undefined ? sanitizeObservationDate(raw.isoUtc) : base.isoUtc,
    jdUtc: raw.jdUtc !== undefined ? toFiniteNumberOrNull(raw.jdUtc) : base.jdUtc,
    lstDeg: raw.lstDeg !== undefined ? toFiniteNumberOrNull(raw.lstDeg) : base.lstDeg,
    lstMode: cleanString(raw.lstMode ?? base.lstMode) || "real_time",
    dateIso: raw.dateIso !== undefined ? cleanString(raw.dateIso) : base.dateIso,
    dateSpoken: raw.dateSpoken !== undefined ? cleanString(raw.dateSpoken) : base.dateSpoken,
    dateLabel: raw.dateLabel !== undefined ? cleanString(raw.dateLabel) : base.dateLabel,
    timeLabel: raw.timeLabel !== undefined ? cleanString(raw.timeLabel) : base.timeLabel,
    tzLabel: raw.tzLabel !== undefined ? cleanString(raw.tzLabel) : base.tzLabel,
    exactStamp: raw.exactStamp !== undefined ? cleanString(raw.exactStamp) : base.exactStamp,
    isLiveWallClock: raw.isLiveWallClock !== undefined ? Boolean(raw.isLiveWallClock) : base.isLiveWallClock,
    locationLabel: raw.locationLabel !== undefined ? cleanString(raw.locationLabel) : base.locationLabel,
    kicker: raw.kicker !== undefined ? cleanString(raw.kicker) : base.kicker,
    subLabel: raw.subLabel !== undefined ? cleanString(raw.subLabel) : base.subLabel,
    precessionYear: raw.precessionYear !== undefined ? precYr : base.precessionYear,
    progressFrac: progress !== null ? Math.max(0, Math.min(1, progress)) : base.progressFrac,
  };
}

function sanitizeViewTransform(raw, prev = null) {
  const base = prev && typeof prev === "object" ? prev : {
    syncedRevision: 0,
    zoom: 1.0,
    apertureZoom: 1.0,
    panX: 0,
    panY: 0,
    bearingDeg: 0,
    isDirty: false,
  };
  if (!raw || typeof raw !== "object") return { ...base };
  const zoom = Math.max(0.5, toFiniteNumberOrNull(raw.zoom) ?? base.zoom);
  const apertureZoom = Math.max(1.0, toFiniteNumberOrNull(raw.apertureZoom) ?? base.apertureZoom);
  const panX = toFiniteNumberOrNull(raw.panX) ?? base.panX;
  const panY = toFiniteNumberOrNull(raw.panY) ?? base.panY;
  const bearingDeg = toFiniteNumberOrNull(raw.bearingDeg) ?? base.bearingDeg;
  const normBearing = Math.abs((((bearingDeg % 360) + 540) % 360) - 180);
  const isDirty = Boolean(
    Math.abs(zoom - 1.0) > 0.01 ||
    Math.abs(apertureZoom - 1.0) > 0.01 ||
    Math.hypot(panX, panY) > 2.0 ||
    normBearing > 0.5
  );
  return {
    syncedRevision: toFiniteNumberOrNull(raw.syncedRevision) ?? base.syncedRevision,
    zoom: Number(zoom.toFixed(4)),
    apertureZoom: Number(apertureZoom.toFixed(4)),
    panX: Number(panX.toFixed(3)),
    panY: Number(panY.toFixed(3)),
    bearingDeg: Number(bearingDeg.toFixed(2)),
    isDirty,
  };
}

function sanitizeVeil(raw, fallback = "figures") {
  const s = cleanString(raw || "").toLowerCase();
  if (s === "all" || s === "figures") return "figures";
  if (VALID_VEILS.has(s)) return s;
  return VALID_VEILS.has(fallback) ? fallback : "figures";
}

function sanitizeLayers(raw, prev = null) {
  const base = prev && typeof prev === "object"
    ? prev
    : {
        showGoldMarkers: true,
        showCyanMarkers: true,
        showAspectBeams: false,
        showMyAspectsOnSky: true,
      };
  if (!raw || typeof raw !== "object") return { ...base };
  return {
    showGoldMarkers: raw.showGoldMarkers !== undefined ? Boolean(raw.showGoldMarkers) : base.showGoldMarkers,
    showCyanMarkers: raw.showCyanMarkers !== undefined ? Boolean(raw.showCyanMarkers) : base.showCyanMarkers,
    showAspectBeams: raw.showAspectBeams !== undefined ? Boolean(raw.showAspectBeams) : base.showAspectBeams,
    showMyAspectsOnSky: raw.showMyAspectsOnSky !== undefined ? Boolean(raw.showMyAspectsOnSky) : base.showMyAspectsOnSky,
  };
}

function sanitizeNatalWheelState(raw, prev = null) {
  const base = prev && typeof prev === "object"
    ? prev
    : {
        visible: false,
        overlayMode: false,
        ringMode: "biwheel",
        aspectFilter: "major",
        aspectCount: 0,
      };
  if (!raw || typeof raw !== "object") return { ...base };
  const rawRing = cleanString(raw.ringMode ?? base.ringMode ?? "biwheel").toLowerCase();
  const ringMode = rawRing === "natal" || rawRing === "live" || rawRing === "biwheel" ? rawRing : "biwheel";
  const rawFilter = cleanString(raw.aspectFilter ?? base.aspectFilter ?? "major").toLowerCase();
  const aspectFilter = ["major", "all", "flow", "tension", "off"].includes(rawFilter) ? rawFilter : "major";
  const cnt = toFiniteNumberOrNull(raw.aspectCount);
  return {
    visible: raw.visible !== undefined ? Boolean(raw.visible) : Boolean(base.visible),
    overlayMode: raw.overlayMode !== undefined ? Boolean(raw.overlayMode) : Boolean(base.overlayMode),
    ringMode,
    aspectFilter,
    aspectCount: cnt !== null ? Math.max(0, Math.round(cnt)) : Math.max(0, Math.round(base.aspectCount || 0)),
  };
}

function sanitizeObserver(raw, prev = null) {
  if (!raw || typeof raw !== "object") {
    return prev && typeof prev === "object" ? { ...prev } : null;
  }
  const base = prev && typeof prev === "object" ? prev : {};
  return {
    label: raw.label !== undefined ? cleanString(raw.label) : cleanString(base.label || raw.locationName || ""),
    locationName: raw.locationName !== undefined ? cleanString(raw.locationName) : cleanString(base.locationName || raw.label || ""),
    titleLocation: raw.titleLocation !== undefined ? cleanString(raw.titleLocation) : cleanString(base.titleLocation || ""),
    latDeg: raw.latDeg !== undefined ? toFiniteNumberOrNull(raw.latDeg) : toFiniteNumberOrNull(base.latDeg),
    lonDeg: raw.lonDeg !== undefined ? toFiniteNumberOrNull(raw.lonDeg) : toFiniteNumberOrNull(base.lonDeg),
    tzOffsetStr: raw.tzOffsetStr !== undefined ? cleanString(raw.tzOffsetStr) : cleanString(base.tzOffsetStr || ""),
    tzLabel: raw.tzLabel !== undefined ? cleanString(raw.tzLabel) : cleanString(base.tzLabel || ""),
    ianaTz: raw.ianaTz !== undefined ? cleanNullableString(raw.ianaTz) : cleanNullableString(base.ianaTz),
  };
}

function sanitizeActiveDemo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = cleanNullableString(raw.kind);
  if (!kind) return null;
  return {
    kind,
    stepIdx: toFiniteNumberOrNull(raw.stepIdx) ?? 0,
    tourPlaying: Boolean(raw.tourPlaying),
    label: cleanString(raw.meta?.label || raw.label || ""),
  };
}

function sanitizeAtlasStack(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const n = toFiniteNumberOrNull(item);
    if (n !== null && Number.isInteger(n) && !out.includes(n)) {
      out.push(n);
    }
  }
  return out;
}

function formatIsoDateShortLabel(dateIso) {
  const s = cleanString(dateIso || "");
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "";
  const y = toFiniteNumberOrNull(m[1]);
  const mo = toFiniteNumberOrNull(m[2]);
  const d = toFiniteNumberOrNull(m[3]);
  if (y === null || mo === null || d === null || mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  return `${MONTHS_SHORT[mo - 1]} ${d}, ${y}`;
}

function syncChronometerFromSkyAndMode(state, explicitChronometer = null) {
  const isBirthMode = state.activeMode === "birth";
  const kicker = isBirthMode ? "BIRTH SKY" : "LIVE SKY";
  const mode = isBirthMode ? "birth" : "live";
  const prev = state.chronometer || sanitizeChronometer(null);
  let patch;

  if (isBirthMode) {
    const prof = state.activeProfile || null;
    const chartTs = state.natalChart?.timeState || state.truthSnapshot?.natalChart?.timeState || null;
    const skyTs = state.skyState?.timeState || null;
    const timeUnknown = Boolean(prof?.timeUnknown || state.natalChart?.timeUnknown || state.truthSnapshot?.timeUnknown);
    const rawDateStr = cleanString(prof?.dateStr || "");
    const tzOffsetStr = cleanString(prof?.tzOffsetStr || chartTs?.tzOffsetStr || "+00:00") || "+00:00";
    const tzOffsetMin = parseTzOffsetMin(tzOffsetStr);
    const tzLabel = cleanString(
      prof?.tzLabel || (tzOffsetStr === "+00:00" || tzOffsetStr === "-00:00" ? "UTC" : tzOffsetStr)
    );
    const lonDeg = toFiniteNumberOrNull(prof?.lonDeg)
      ?? toFiniteNumberOrNull(state.observer?.lonDeg)
      ?? 0;
    const rawTimeStr = timeUnknown ? "12:00:00" : (cleanString(prof?.timeStr || "") || "12:00:00");
    let jdUtc = toFiniteNumberOrNull(chartTs?.jdUtc);
    if (jdUtc === null && /^\d{4}-\d{1,2}-\d{1,2}$/.test(rawDateStr)) {
      const normTime = rawTimeStr.split(":").length === 2 ? `${rawTimeStr}:00` : rawTimeStr;
      jdUtc = toFiniteNumberOrNull(dateToJdUtc(rawDateStr, normTime, tzOffsetStr));
    }
    if (jdUtc === null) {
      jdUtc = toFiniteNumberOrNull(skyTs?.jdUtc);
    }
    const isoUtc = sanitizeObservationDate(chartTs?.datetimeUtc)
      || (jdUtc !== null ? jdUtcToIsoTimestamp(jdUtc) : null)
      || state.observationDate;
    const lstDeg = toFiniteNumberOrNull(chartTs?.lstDeg)
      ?? (jdUtc !== null ? ((((jdToGmstDeg(jdUtc) + lonDeg) % 360) + 360) % 360) : null);
    const localParts = jdUtc !== null ? jdUtcToLocalParts(jdUtc, tzOffsetMin) : null;
    const dateIso = rawDateStr || localParts?.dateStr || (isoUtc ? isoUtc.slice(0, 10) : "");
    const dateLabel = formatIsoDateShortLabel(dateIso) || localParts?.displayDate || "";
    const timeLabel = timeUnknown
      ? "Noon Chart"
      : (cleanString(prof?.timeStr || "") ? cleanString(prof.timeStr).slice(0, 5) : (localParts?.displayHm || ""));
    const timeAndTz = timeUnknown ? "Noon Chart" : [timeLabel, tzLabel].filter(Boolean).join(" ");
    const exactStamp = [dateLabel, timeAndTz].filter(Boolean).join(" \u00b7 ");
    const locationLabel = cleanString(
      prof?.label || prof?.locationName || state.observer?.label || state.observer?.locationName || ""
    );

    patch = {
      mode,
      kicker,
      isoUtc,
      jdUtc,
      lstDeg,
      dateIso,
      dateLabel,
      timeLabel,
      tzLabel,
      exactStamp,
      locationLabel,
    };
  } else {
    const sky = state.skyState || null;
    const skyTs = sky?.timeState || null;
    const obs = state.observer || null;
    const truthObs = state.truthSnapshot?.observation || null;
    const lonDeg = toFiniteNumberOrNull(obs?.lonDeg)
      ?? toFiniteNumberOrNull(sky?.lonDeg)
      ?? toFiniteNumberOrNull(truthObs?.lonDeg)
      ?? 0;
    const isoUtc = sanitizeObservationDate(
      state.observationDate ?? skyTs?.datetimeUtc ?? truthObs?.isoUtc ?? prev.isoUtc
    );
    let jdUtc = toFiniteNumberOrNull(skyTs?.jdUtc) ?? toFiniteNumberOrNull(truthObs?.jdUtc);
    if (jdUtc === null && isoUtc) {
      const parsedMs = Date.parse(isoUtc);
      if (Number.isFinite(parsedMs)) {
        jdUtc = parsedMs / 86400000.0 + 2440587.5;
      }
    }
    const lstDeg = toFiniteNumberOrNull(skyTs?.lstDeg)
      ?? toFiniteNumberOrNull(truthObs?.lstDeg)
      ?? (jdUtc !== null ? ((((jdToGmstDeg(jdUtc) + lonDeg) % 360) + 360) % 360) : null);
    const tzOffsetMin = toFiniteNumberOrNull(skyTs?.tzOffsetMin)
      ?? (obs?.tzOffsetStr ? parseTzOffsetMin(obs.tzOffsetStr) : null)
      ?? (sky?.tzOffsetStr ? parseTzOffsetMin(sky.tzOffsetStr) : null)
      ?? 0;
    const tzLabel = cleanString(
      sky?.tzLabel || skyTs?.tzLabel || obs?.tzLabel || (tzOffsetMin === 0 ? "UTC" : "")
    );
    const localParts = jdUtc !== null ? jdUtcToLocalParts(jdUtc, tzOffsetMin) : null;
    const dateIso = cleanString(sky?.dateStr || localParts?.dateStr || (isoUtc ? isoUtc.slice(0, 10) : ""));
    const dateLabel = formatIsoDateShortLabel(dateIso) || localParts?.displayDate || "";
    const timeLabel = cleanString(
      localParts?.display12h || (sky?.timeStr ? String(sky.timeStr).slice(0, 5) : "")
    );
    const exactStamp = [dateLabel, [timeLabel, tzLabel].filter(Boolean).join(" ")].filter(Boolean).join(" \u00b7 ");
    const locationLabel = cleanString(obs?.label || obs?.locationName || sky?.locationName || "");

    patch = {
      mode,
      kicker,
      isoUtc,
      jdUtc,
      lstDeg,
      dateIso,
      dateLabel,
      timeLabel,
      tzLabel,
      exactStamp,
      locationLabel,
    };
  }

  const merged = explicitChronometer && typeof explicitChronometer === "object"
    ? { ...patch, ...explicitChronometer }
    : patch;
  state.chronometer = sanitizeChronometer(merged, prev);
  return state.chronometer;
}

export function createHeavensStateBus(initialState = {}) {
  const init = initialState && typeof initialState === "object" ? initialState : {};

  const initObsDate = sanitizeObservationDate(init.observationDate ?? init.skyState?.timeState?.datetimeUtc ?? init.chronometer?.isoUtc);
  const initObserver = sanitizeObserver(init.observer);
  const initActiveMode = VALID_MODES.has(init.activeMode) ? init.activeMode : "local";
  const initSkyState = init.skyState && typeof init.skyState === "object" ? init.skyState : null;

  const state = {
    revision: toFiniteNumberOrNull(init.revision) ?? 0,
    activeProfile: sanitizeProfile(init.activeProfile),
    activePersonaId: cleanString(init.activePersonaId || init.activeProfile?.id || "rowan") || "rowan",
    observationDate: initObsDate,
    truthSnapshot: init.truthSnapshot && typeof init.truthSnapshot === "object" ? init.truthSnapshot : null,
    truthSnapshotStale: false,
    skyState: initSkyState,
    natalChart: init.natalChart && typeof init.natalChart === "object" ? init.natalChart : null,
    theme: cleanString(init.theme || "ASA_SMITH_1850") || "ASA_SMITH_1850",
    veil: sanitizeVeil(init.veil, "figures"),
    layers: sanitizeLayers(init.layers),
    observer: initObserver,
    activeDemo: sanitizeActiveDemo(init.activeDemo),
    atlasStack: sanitizeAtlasStack(init.atlasStack),
    selectedTarget: sanitizeSelectedTarget(init.selectedTarget),
    activeAspect: sanitizeActiveAspect(init.activeAspect),
    activeMode: initActiveMode,
    activeView: VALID_VIEWS.has(init.activeView) ? init.activeView : "tarot",
    activeBeatId: cleanNullableString(init.activeBeatId),
    activeWedges: sanitizeWedges(init.activeWedges),
    compassState: sanitizeCompassState(init.compassState),
    ledaState: sanitizeLedaState(init.ledaState),
    chronometer: sanitizeChronometer(init.chronometer),
    viewTransform: sanitizeViewTransform(init.viewTransform),
    natalWheel: sanitizeNatalWheelState(init.natalWheel),
    surfaces: {
      sidePanel: { syncedRevision: 0, headline: "", birthStamp: "", targetKey: null, timeUnknown: false },
      outerCollar: { syncedRevision: 0, mode: null, activeSign: null, activeBody: null, activeHouse: null },
      mapLegend: { syncedRevision: 0, activeLayer: "both", activeEntityKey: null, highlightedBody: null },
      focusPin: { syncedRevision: 0, visible: false, label: "", wedgeCount: 0, wedgeSigns: [] },
      brassCompass: { syncedRevision: 0, active: false, domain: null, readout: "" },
      dailyLeda: { syncedRevision: 0, beatId: null, caption: "", personaId: null },
    },
  };

  syncChronometerFromSkyAndMode(state, init.chronometer && typeof init.chronometer === "object" ? init.chronometer : null);
  state.surfaces = deriveSurfaceSnapshots(state);

  const globalListeners = new Set();
  const chronometerListeners = new Set();
  const viewTransformListeners = new Set();
  const surfaceListeners = Object.create(null);
  const surfaceManualAckRevision = Object.create(null);
  for (const name of SURFACE_NAMES) {
    surfaceListeners[name] = new Set();
    surfaceManualAckRevision[name] = null;
  }

  function recomputeSelectedTargetHouse() {
    const tgt = state.selectedTarget;
    if (!tgt) return;
    if (isTimeUnknownState(state) || !tgt.isAstrological) {
      tgt.houseNum = null;
      return;
    }
    const rising = state.truthSnapshot?.natalChart?.risingSign || null;
    if (!rising) {
      if (state.truthSnapshot) {
        tgt.houseNum = null;
      }
      return;
    }
    const risingIdx = Number.isInteger(rising.index)
      ? rising.index
      : resolveZodiacSignIndex(rising.name, rising.eclLonDeg);
    const targetSignIdx = resolveZodiacSignIndex(tgt.signName, tgt.eclLonDeg);
    if (risingIdx !== null && targetSignIdx !== null) {
      tgt.houseNum = ((targetSignIdx - risingIdx + 12) % 12) + 1;
    } else {
      tgt.houseNum = null;
    }
  }

  function isChartAngleTarget(tgt) {
    if (!tgt || typeof tgt !== "object") return false;
    const raw = `${tgt.id || ""} ${tgt.name || ""}`.toLowerCase();
    return /\b(asc|ascendant|rising|dsc|descendant|mc|midheaven|medium\s+coeli|ic|imum\s+coeli)\b/.test(raw);
  }

  function lookupNatalLonForProfileChange(bodyName) {
    const canon = normalizeCanonicalBodyName(bodyName);
    if (!canon) return null;
    const snapNatal = state.truthSnapshot?.natalByName?.[canon] || null;
    if (snapNatal) {
      const lon = toFiniteNumberOrNull(snapNatal.tropical?.eclLonDeg ?? snapNatal.eclLonDeg);
      if (lon !== null) return lon;
    }
    const nc = state.natalChart || state.truthSnapshot?.natalChart || null;
    if (!nc) return null;
    if (canon === "Ascendant") return toFiniteNumberOrNull(nc.risingSign?.eclLonDeg);
    if (canon === "Descendant") return toFiniteNumberOrNull(nc.descendantSign?.eclLonDeg);
    if (canon === "Midheaven") return toFiniteNumberOrNull(nc.mcSign?.eclLonDeg);
    if (canon === "IC") return toFiniteNumberOrNull(nc.icSign?.eclLonDeg);
    if (canon === "North Node") return toFiniteNumberOrNull(nc.northNodeSign?.eclLonDeg);
    if (canon === "South Node") return toFiniteNumberOrNull(nc.southNodeSign?.eclLonDeg);
    const pl = Array.isArray(nc.placements)
      ? nc.placements.find((p) => normalizeCanonicalBodyName(p?.name) === canon)
      : null;
    return toFiniteNumberOrNull(pl?.eclLonDeg);
  }

  function clearStaleNatalStateOnProfileChange({ preserveCompass = false } = {}) {
    const tgt = state.selectedTarget;
    const timeUnknown = isTimeUnknownState(state);
    const isBirthMode = state.activeMode === "birth";
    const shouldDropTarget = Boolean(
      tgt && (
        tgt.kind === "natal" ||
        (isBirthMode && tgt.kind === "planet") ||
        (timeUnknown && isChartAngleTarget(tgt))
      )
    );
    if (shouldDropTarget) {
      state.selectedTarget = null;
      if (state.surfaces?.outerCollar) {
        state.surfaces.outerCollar.activeBody = null;
      }
      if (state.surfaces?.focusPin) {
        state.surfaces.focusPin = {
          syncedRevision: state.surfaces.focusPin.syncedRevision ?? 0,
          visible: false,
          label: "",
          wedgeCount: 0,
          wedgeSigns: [],
        };
      }
    } else if (state.surfaces?.outerCollar?.activeBody) {
      const rawBody = String(state.surfaces.outerCollar.activeBody).toLowerCase();
      if (
        rawBody.includes("natal") ||
        isBirthMode ||
        (timeUnknown && /\b(asc|ascendant|rising|dsc|descendant|mc|midheaven|medium\s+coeli|ic|imum\s+coeli)\b/.test(rawBody))
      ) {
        state.surfaces.outerCollar.activeBody = null;
      }
    }
    if (preserveCompass !== true && state.compassState?.active) {
      const cs = state.compassState;
      const isNatalPt = (pt) => Boolean(pt && (pt.isNatal || pt.kind === "natal"));
      const hasNatalA = isNatalPt(cs.anchorA);
      const hasNatalB = isNatalPt(cs.anchorB);
      if (hasNatalA || hasNatalB) {
        // Attempt atomic re-anchor onto the new profile's chart when available (zero 1-revision flicker!).
        // On Noon Charts, chart angles (ASC/DSC/MC/IC) have no valid longitude and must clear honestly.
        const reanchorPt = (pt) => {
          if (!isNatalPt(pt)) return pt;
          if (timeUnknown && isChartAngleTarget(pt)) return null;
          const nextLon = lookupNatalLonForProfileChange(pt.bodyName || pt.label);
          if (nextLon === null) return null;
          return { ...pt, eclLonDeg: nextLon };
        };
        const nextA = hasNatalA ? reanchorPt(cs.anchorA) : cs.anchorA;
        const nextB = hasNatalB ? reanchorPt(cs.anchorB) : cs.anchorB;
        const brokenA = hasNatalA && !nextA;
        const brokenB = hasNatalB && !nextB;
        if (brokenA || brokenB) {
          state.compassState = sanitizeCompassState({ active: false });
        } else {
          state.compassState = sanitizeCompassState({
            active: true,
            anchorA: nextA,
            anchorB: nextB,
            measurement: null,
          });
        }
      }
    }
  }

  function enforceNoonChartHonesty() {
    if (isTimeUnknownState(state)) {
      if (state.selectedTarget) {
        if (isChartAngleTarget(state.selectedTarget)) {
          state.selectedTarget = null;
          if (state.surfaces?.outerCollar) {
            state.surfaces.outerCollar.activeBody = null;
          }
          if (state.surfaces?.focusPin) {
            state.surfaces.focusPin = {
              syncedRevision: state.revision,
              visible: false,
              label: "",
              wedgeCount: 0,
              wedgeSigns: [],
            };
          }
        } else {
          state.selectedTarget.houseNum = null;
        }
      }
      state.surfaces.outerCollar.activeHouse = null;
      state.surfaces.sidePanel.timeUnknown = true;
    }
  }

  function getState() {
    return state;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("stateBus.subscribe(listener) requires a function");
    }
    globalListeners.add(listener);
    return () => {
      globalListeners.delete(listener);
    };
  }

  function subscribeChronometer(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("stateBus.subscribeChronometer(listener) requires a function");
    }
    chronometerListeners.add(listener);
    return () => {
      chronometerListeners.delete(listener);
    };
  }

  function subscribeViewTransform(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("stateBus.subscribeViewTransform(listener) requires a function");
    }
    viewTransformListeners.add(listener);
    return () => {
      viewTransformListeners.delete(listener);
    };
  }

  function subscribeSurface(surfaceName, listener) {
    if (!Object.prototype.hasOwnProperty.call(surfaceListeners, surfaceName)) {
      throw new RangeError(`Unknown Heavens state surface "${surfaceName}". Expected one of: ${SURFACE_NAMES.join(", ")}`);
    }
    if (typeof listener !== "function") {
      throw new TypeError(`stateBus.subscribeSurface("${surfaceName}", listener) requires a function`);
    }
    surfaceListeners[surfaceName].add(listener);
    return () => {
      surfaceListeners[surfaceName].delete(listener);
    };
  }

  function markSurfaceSynced(surfaceName, summary = {}) {
    if (!Object.prototype.hasOwnProperty.call(state.surfaces, surfaceName)) {
      throw new RangeError(`Unknown Heavens state surface "${surfaceName}"`);
    }
    const cur = state.surfaces[surfaceName];
    const patch = summary && typeof summary === "object" ? summary : {};
    const timeUnknown = isTimeUnknownState(state);

    if (surfaceName === "sidePanel") {
      state.surfaces.sidePanel = {
        syncedRevision: state.revision,
        headline: patch.headline !== undefined ? cleanString(patch.headline) : cur.headline,
        birthStamp: patch.birthStamp !== undefined ? cleanString(patch.birthStamp) : cur.birthStamp,
        targetKey: patch.targetKey !== undefined ? cleanNullableString(patch.targetKey) : cur.targetKey,
        timeUnknown: timeUnknown || Boolean(patch.timeUnknown),
      };
    } else if (surfaceName === "outerCollar") {
      const nextHouse = patch.activeHouse !== undefined
        ? toFiniteNumberOrNull(patch.activeHouse)
        : cur.activeHouse;
      state.surfaces.outerCollar = {
        syncedRevision: state.revision,
        mode: patch.mode !== undefined ? cleanNullableString(patch.mode) : cur.mode,
        activeSign: patch.activeSign !== undefined ? cleanNullableString(patch.activeSign) : cur.activeSign,
        activeBody: patch.activeBody !== undefined ? cleanNullableString(patch.activeBody) : cur.activeBody,
        activeHouse: timeUnknown ? null : nextHouse,
      };
    } else if (surfaceName === "mapLegend") {
      state.surfaces.mapLegend = {
        syncedRevision: state.revision,
        activeLayer: patch.activeLayer !== undefined ? cleanString(patch.activeLayer) : cur.activeLayer,
        activeEntityKey: patch.activeEntityKey !== undefined ? cleanNullableString(patch.activeEntityKey) : cur.activeEntityKey,
        highlightedBody: patch.highlightedBody !== undefined ? cleanNullableString(patch.highlightedBody) : cur.highlightedBody,
      };
    } else if (surfaceName === "focusPin") {
      const wc = patch.wedgeCount !== undefined ? (toFiniteNumberOrNull(patch.wedgeCount) ?? cur.wedgeCount) : cur.wedgeCount;
      state.surfaces.focusPin = {
        syncedRevision: state.revision,
        visible: patch.visible !== undefined ? Boolean(patch.visible) : cur.visible,
        label: patch.label !== undefined ? cleanString(patch.label) : cur.label,
        wedgeCount: Math.max(0, Math.round(wc)),
        wedgeSigns: Array.isArray(patch.wedgeSigns) ? patch.wedgeSigns.map((s) => cleanString(s)).filter(Boolean) : cur.wedgeSigns,
      };
    } else if (surfaceName === "brassCompass") {
      const nextActive = patch.active !== undefined ? Boolean(patch.active) : cur.active;
      state.surfaces.brassCompass = nextActive
        ? {
            syncedRevision: state.revision,
            active: true,
            domain: patch.domain !== undefined ? cleanNullableString(patch.domain) : cur.domain,
            readout: patch.readout !== undefined ? cleanString(patch.readout) : cur.readout,
          }
        : {
            syncedRevision: state.revision,
            active: false,
            domain: null,
            readout: "",
          };
    } else if (surfaceName === "dailyLeda") {
      state.surfaces.dailyLeda = {
        syncedRevision: state.revision,
        beatId: patch.beatId !== undefined ? cleanNullableString(patch.beatId) : cur.beatId,
        caption: patch.caption !== undefined ? cleanString(patch.caption) : cur.caption,
        personaId: patch.personaId !== undefined ? cleanNullableString(patch.personaId) : cur.personaId,
      };
    }

    surfaceManualAckRevision[surfaceName] = state.revision;
    enforceNoonChartHonesty();
    return deepCloneJsonSafe(state.surfaces[surfaceName]);
  }

  function dispatch(actionType, payload = {}) {
    const p = payload && typeof payload === "object" ? payload : {};
    const surfaceOverrides = {};

    switch (actionType) {
      case ACTION_TYPES.SET_PROFILE: {
        state.activeProfile = sanitizeProfile(p.activeProfile ?? p.profile ?? p);
        if (p.activePersonaId !== undefined) {
          state.activePersonaId = cleanString(p.activePersonaId || "custom") || "custom";
        } else if (state.activeProfile?.id) {
          state.activePersonaId = state.activeProfile.id;
        } else {
          state.activePersonaId = "custom";
        }
        // Clear stale cross-persona aspect, wedges & Leda caption so profiles never bleed into each other
        state.activeAspect = p.activeAspect !== undefined ? sanitizeActiveAspect(p.activeAspect) : null;
        state.activeWedges = p.activeWedges !== undefined ? sanitizeWedges(p.activeWedges) : [];
        state.ledaState = sanitizeLedaState(
          { ...state.ledaState, caption: p.caption !== undefined ? p.caption : "" },
          state.ledaState
        );
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : null;
          state.truthSnapshotStale = false;
        } else {
          state.truthSnapshotStale = Boolean(state.truthSnapshot);
        }
        if (p.natalChart !== undefined) {
          state.natalChart = p.natalChart && typeof p.natalChart === "object" ? p.natalChart : null;
        }
        if (p.skyState !== undefined) {
          state.skyState = p.skyState && typeof p.skyState === "object" ? p.skyState : null;
        }
        if (p.atlasStack !== undefined) {
          state.atlasStack = sanitizeAtlasStack(p.atlasStack);
        }
        if (p.observationDate !== undefined) {
          state.observationDate = sanitizeObservationDate(p.observationDate);
        }
        const explicitCompassProvided = Boolean(p.compassState && typeof p.compassState === "object");
        if (explicitCompassProvided) {
          state.compassState = sanitizeCompassState(p.compassState);
        }
        clearStaleNatalStateOnProfileChange({ preserveCompass: p.preserveCompass === true || explicitCompassProvided });
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SELECT_PERSONA: {
        const personaProfile = p.profile ?? p.activeProfile ?? null;
        state.activeProfile = sanitizeProfile(personaProfile);
        state.activePersonaId = cleanString(p.personaId ?? p.activePersonaId ?? state.activeProfile?.id ?? "rowan") || "rowan";
        // Clear stale cross-persona aspect, wedges & Leda caption so Rowan's narration never bleeds into Kenji!
        state.activeAspect = p.activeAspect !== undefined ? sanitizeActiveAspect(p.activeAspect) : null;
        state.activeWedges = p.activeWedges !== undefined ? sanitizeWedges(p.activeWedges) : [];
        state.ledaState = sanitizeLedaState(
          { ...state.ledaState, caption: p.caption !== undefined ? p.caption : "" },
          state.ledaState
        );
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : null;
          state.truthSnapshotStale = false;
        } else {
          state.truthSnapshotStale = Boolean(state.truthSnapshot);
        }
        if (p.natalChart !== undefined) {
          state.natalChart = p.natalChart && typeof p.natalChart === "object" ? p.natalChart : null;
        }
        if (p.skyState !== undefined) {
          state.skyState = p.skyState && typeof p.skyState === "object" ? p.skyState : null;
        }
        if (p.atlasStack !== undefined) {
          state.atlasStack = sanitizeAtlasStack(p.atlasStack);
        }
        if (p.observationDate !== undefined) {
          state.observationDate = sanitizeObservationDate(p.observationDate);
        }
        const explicitPersonaCompassProvided = Boolean(p.compassState && typeof p.compassState === "object");
        if (explicitPersonaCompassProvided) {
          state.compassState = sanitizeCompassState(p.compassState);
        }
        clearStaleNatalStateOnProfileChange({ preserveCompass: p.preserveCompass === true || explicitPersonaCompassProvided });
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SET_OBSERVATION: {
        const prevObs = state.observationDate;
        state.observationDate = sanitizeObservationDate(p.observationDate ?? p.iso ?? p.timestamp);
        if (p.skyState !== undefined) {
          state.skyState = p.skyState && typeof p.skyState === "object" ? p.skyState : null;
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : null;
          state.truthSnapshotStale = false;
        } else if (state.observationDate !== prevObs) {
          state.truthSnapshotStale = true;
        }
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SET_TRUTH_SNAPSHOT: {
        state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : (p.schemaVersion ? p : null);
        state.truthSnapshotStale = false;
        if (p.observationDate !== undefined) {
          state.observationDate = sanitizeObservationDate(p.observationDate);
        }
        if (p.activeProfile !== undefined) {
          state.activeProfile = sanitizeProfile(p.activeProfile);
        }
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SELECT_TARGET: {
        state.selectedTarget = sanitizeSelectedTarget(p.selectedTarget ?? p.target ?? p);
        if (p.atlasStack !== undefined) {
          state.atlasStack = sanitizeAtlasStack(p.atlasStack);
        }
        if (p.activeWedges !== undefined) {
          state.activeWedges = sanitizeWedges(p.activeWedges);
        }
        if (p.activeAspect !== undefined) {
          state.activeAspect = sanitizeActiveAspect(p.activeAspect);
        } else {
          state.activeAspect = null;
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : state.truthSnapshot;
        }
        break;
      }

      case ACTION_TYPES.CLEAR_SELECTION: {
        state.selectedTarget = null;
        state.activeAspect = null;
        state.atlasStack = [];
        if (p.clearWedges !== false) {
          state.activeWedges = [];
        }
        break;
      }

      case ACTION_TYPES.SET_ACTIVE_ASPECT: {
        state.activeAspect = sanitizeActiveAspect(p.activeAspect ?? p.aspect ?? p);
        if (p.activeWedges !== undefined) {
          state.activeWedges = sanitizeWedges(p.activeWedges);
        }
        if (p.selectedTarget !== undefined) {
          state.selectedTarget = sanitizeSelectedTarget(p.selectedTarget);
        }
        break;
      }

      case ACTION_TYPES.SET_MODE: {
        const nextMode = cleanString(p.activeMode ?? p.mode ?? "");
        if (VALID_MODES.has(nextMode)) {
          state.activeMode = nextMode;
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : state.truthSnapshot;
          state.truthSnapshotStale = false;
        }
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SET_VIEW: {
        const nextView = cleanString(p.activeView ?? p.view ?? "");
        if (VALID_VIEWS.has(nextView)) {
          state.activeView = nextView;
        }
        break;
      }

      case ACTION_TYPES.SET_NATAL_WHEEL: {
        state.natalWheel = sanitizeNatalWheelState(p, state.natalWheel);
        break;
      }

      case ACTION_TYPES.SET_THEME: {
        const nextTheme = cleanString(p.theme ?? p.presetId ?? p.activePresetId ?? "");
        if (nextTheme) {
          state.theme = nextTheme;
        }
        break;
      }

      case ACTION_TYPES.SET_VEIL: {
        const rawVeil = p.veil ?? p.skyVeilMode ?? p.skyVeil;
        if (rawVeil !== undefined) {
          state.veil = sanitizeVeil(rawVeil, state.veil);
        }
        break;
      }

      case ACTION_TYPES.SET_LAYERS: {
        state.layers = sanitizeLayers(p.layers ?? p, state.layers);
        break;
      }

      case ACTION_TYPES.SET_OBSERVER: {
        state.observer = sanitizeObserver(p.observer ?? p.localProfile ?? p, state.observer);
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SET_SKY_STATE: {
        const nextSky = p.skyState !== undefined ? p.skyState : (p.timeState ? p : null);
        state.skyState = nextSky && typeof nextSky === "object" ? nextSky : null;
        if (p.observationDate !== undefined) {
          state.observationDate = sanitizeObservationDate(p.observationDate);
        } else if (state.skyState?.timeState?.datetimeUtc) {
          state.observationDate = sanitizeObservationDate(state.skyState.timeState.datetimeUtc);
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : null;
          state.truthSnapshotStale = false;
        }
        if (p.natalChart !== undefined) {
          state.natalChart = p.natalChart && typeof p.natalChart === "object" ? p.natalChart : null;
        }
        syncChronometerFromSkyAndMode(state);
        break;
      }

      case ACTION_TYPES.SET_ACTIVE_DEMO: {
        state.activeDemo = sanitizeActiveDemo(p.activeDemo !== undefined ? p.activeDemo : p);
        if (p.activeWedges !== undefined) {
          state.activeWedges = sanitizeWedges(p.activeWedges);
        }
        break;
      }

      case ACTION_TYPES.SET_ATLAS_STACK: {
        state.atlasStack = sanitizeAtlasStack(p.atlasStack ?? p.stack ?? []);
        if (p.selectedTarget !== undefined) {
          state.selectedTarget = sanitizeSelectedTarget(p.selectedTarget);
        }
        break;
      }

      case ACTION_TYPES.SET_ACTIVE_WEDGES: {
        state.activeWedges = sanitizeWedges(p.activeWedges ?? p.wedges ?? p);
        break;
      }

      case ACTION_TYPES.UPDATE_COMPASS: {
        state.compassState = sanitizeCompassState(p.compassState ?? p, state.compassState);
        if (p.activeMode !== undefined && VALID_MODES.has(p.activeMode)) {
          state.activeMode = p.activeMode;
        }
        break;
      }

      case ACTION_TYPES.SET_GUIDED_BEAT: {
        state.activeBeatId = cleanNullableString(p.activeBeatId ?? p.beatId);
        if (p.activeMode !== undefined && VALID_MODES.has(p.activeMode)) {
          state.activeMode = p.activeMode;
        }
        if (p.activeWedges !== undefined) {
          state.activeWedges = sanitizeWedges(p.activeWedges);
        }
        if (p.selectedTarget !== undefined) {
          state.selectedTarget = sanitizeSelectedTarget(p.selectedTarget);
        }
        if (p.activeAspect !== undefined) {
          state.activeAspect = sanitizeActiveAspect(p.activeAspect);
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : state.truthSnapshot;
        }
        state.ledaState = sanitizeLedaState(
          {
            mode: p.ledaMode !== undefined ? p.ledaMode : state.ledaState.mode,
            beatId: state.activeBeatId,
            caption: p.caption !== undefined ? p.caption : state.ledaState.caption,
            vetoVerdict: p.vetoVerdict !== undefined ? p.vetoVerdict : state.ledaState.vetoVerdict,
          },
          state.ledaState
        );
        if (p.collar && typeof p.collar === "object") {
          surfaceOverrides.outerCollar = p.collar;
        }
        break;
      }

      case ACTION_TYPES.SET_LEDA_STATE: {
        state.ledaState = sanitizeLedaState(p.ledaState ?? p, state.ledaState);
        if (state.ledaState.beatId !== null) {
          state.activeBeatId = state.ledaState.beatId;
        }
        if (p.activePersonaId !== undefined) {
          state.activePersonaId = cleanString(p.activePersonaId || state.activePersonaId) || state.activePersonaId;
        }
        if (p.activeMode !== undefined && VALID_MODES.has(p.activeMode)) {
          state.activeMode = p.activeMode;
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : state.truthSnapshot;
        }
        break;
      }

      case ACTION_TYPES.SET_CHRONOMETER: {
        const prevIso = state.observationDate;
        state.chronometer = sanitizeChronometer(p.chronometer ?? p, state.chronometer);
        if (state.chronometer.isoUtc) {
          state.observationDate = state.chronometer.isoUtc;
        }
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : state.truthSnapshot;
          state.truthSnapshotStale = false;
        } else if (state.observationDate && state.observationDate !== prevIso) {
          state.truthSnapshotStale = true;
        }
        break;
      }

      case ACTION_TYPES.SET_VIEW_TRANSFORM: {
        state.viewTransform = sanitizeViewTransform(p.viewTransform ?? p, state.viewTransform);
        break;
      }

      case ACTION_TYPES.RESET_VIEW: {
        state.viewTransform = sanitizeViewTransform({
          zoom: 1.0,
          apertureZoom: 1.0,
          panX: 0,
          panY: 0,
          bearingDeg: 0,
        });
        break;
      }

      case ACTION_TYPES.SYNC_ALL: {
        const prevObs = state.observationDate;
        if (p.activeProfile !== undefined) state.activeProfile = sanitizeProfile(p.activeProfile);
        if (p.activePersonaId !== undefined) state.activePersonaId = cleanString(p.activePersonaId || "custom") || "custom";
        if (p.observationDate !== undefined) state.observationDate = sanitizeObservationDate(p.observationDate);
        if (p.truthSnapshot !== undefined) {
          state.truthSnapshot = p.truthSnapshot && typeof p.truthSnapshot === "object" ? p.truthSnapshot : null;
          state.truthSnapshotStale = false;
        }
        if (p.selectedTarget !== undefined) state.selectedTarget = sanitizeSelectedTarget(p.selectedTarget);
        if (p.activeAspect !== undefined) state.activeAspect = sanitizeActiveAspect(p.activeAspect);
        if (p.activeMode !== undefined && VALID_MODES.has(p.activeMode)) state.activeMode = p.activeMode;
        if (p.activeView !== undefined && VALID_VIEWS.has(p.activeView)) state.activeView = p.activeView;
        if (p.theme !== undefined || p.presetId !== undefined) {
          const nextTheme = cleanString(p.theme ?? p.presetId ?? "");
          if (nextTheme) state.theme = nextTheme;
        }
        if (p.veil !== undefined || p.skyVeilMode !== undefined) {
          state.veil = sanitizeVeil(p.veil ?? p.skyVeilMode, state.veil);
        }
        if (p.layers !== undefined) state.layers = sanitizeLayers(p.layers, state.layers);
        if (p.observer !== undefined) state.observer = sanitizeObserver(p.observer, state.observer);
        if (p.skyState !== undefined) state.skyState = p.skyState && typeof p.skyState === "object" ? p.skyState : null;
        if (p.natalChart !== undefined) state.natalChart = p.natalChart && typeof p.natalChart === "object" ? p.natalChart : null;
        if (p.natalWheel !== undefined) state.natalWheel = sanitizeNatalWheelState(p.natalWheel, state.natalWheel);
        if (p.activeDemo !== undefined) state.activeDemo = sanitizeActiveDemo(p.activeDemo);
        if (p.atlasStack !== undefined) state.atlasStack = sanitizeAtlasStack(p.atlasStack);
        if (p.activeBeatId !== undefined) state.activeBeatId = cleanNullableString(p.activeBeatId);
        if (p.activeWedges !== undefined) state.activeWedges = sanitizeWedges(p.activeWedges);
        if (p.compassState !== undefined) state.compassState = sanitizeCompassState(p.compassState, state.compassState);
        if (p.ledaState !== undefined) state.ledaState = sanitizeLedaState(p.ledaState, state.ledaState);
        if (p.chronometer?.isoUtc !== undefined && p.observationDate === undefined) {
          state.observationDate = sanitizeObservationDate(p.chronometer.isoUtc);
        }
        syncChronometerFromSkyAndMode(state, p.chronometer && typeof p.chronometer === "object" ? p.chronometer : null);
        if (p.truthSnapshot === undefined && state.observationDate !== prevObs) {
          state.truthSnapshotStale = true;
        }
        if (p.viewTransform !== undefined) state.viewTransform = sanitizeViewTransform(p.viewTransform, state.viewTransform);
        if (p.collar && typeof p.collar === "object") surfaceOverrides.outerCollar = p.collar;
        break;
      }

      default:
        throw new Error(`Unknown HeavensStateBus actionType: "${String(actionType)}"`);
    }

    state.revision += 1;
    state.chronometer.syncedRevision = state.revision;
    state.viewTransform.syncedRevision = state.revision;
    recomputeSelectedTargetHouse();
    const prevSyncedRevisions = Object.create(null);
    for (const surfaceName of SURFACE_NAMES) {
      prevSyncedRevisions[surfaceName] = state.surfaces?.[surfaceName]?.syncedRevision ?? 0;
    }
    state.surfaces = deriveSurfaceSnapshots(state, surfaceOverrides, prevSyncedRevisions);
    enforceNoonChartHonesty();

    const actionMeta = Object.freeze({ type: actionType, revision: state.revision });

    // Fan out synchronously to all 6 surface subscribers in deterministic order.
    // Honest subscriber tracking: a surface ONLY advances `syncedRevision` to `state.revision`
    // when at least one real subscriber exists and every subscriber executes without throwing!
    // Surfaces with 0 registered listeners remain at their previous revision (zero passive theater).
    for (const surfaceName of SURFACE_NAMES) {
      const listeners = surfaceListeners[surfaceName];
      if (!listeners || listeners.size === 0) continue;
      state.surfaces[surfaceName].syncedRevision = state.revision;
      let anyFailed = false;
      for (const fn of listeners) {
        try {
          fn(state.surfaces[surfaceName], state, actionMeta);
        } catch {
          anyFailed = true;
        }
      }
      if (anyFailed) {
        state.surfaces[surfaceName].syncedRevision = prevSyncedRevisions[surfaceName];
      }
    }

    if (
      actionType === ACTION_TYPES.SET_CHRONOMETER ||
      actionType === ACTION_TYPES.SET_OBSERVATION ||
      actionType === ACTION_TYPES.SET_MODE ||
      actionType === ACTION_TYPES.SET_GUIDED_BEAT ||
      actionType === ACTION_TYPES.SYNC_ALL
    ) {
      for (const fn of chronometerListeners) {
        try {
          fn(state.chronometer, state, actionMeta);
        } catch {
          state.chronometer.syncedRevision = Math.max(0, state.revision - 1);
        }
      }
    }

    if (
      actionType === ACTION_TYPES.SET_VIEW_TRANSFORM ||
      actionType === ACTION_TYPES.RESET_VIEW ||
      actionType === ACTION_TYPES.SYNC_ALL
    ) {
      for (const fn of viewTransformListeners) {
        try {
          fn(state.viewTransform, state, actionMeta);
        } catch {
          state.viewTransform.syncedRevision = Math.max(0, state.revision - 1);
        }
      }
    }

    // Re-enforce Noon-Chart Honesty after surface subscribers run
    enforceNoonChartHonesty();

    // Notify global listeners synchronously
    for (const fn of globalListeners) {
      try {
        fn(state, actionMeta);
      } catch {
        // Isolate subscriber errors so remaining listeners still receive updates
      }
    }

    return state;
  }

  function getSyncedStateSnapshot() {
    enforceNoonChartHonesty();
    const registeredSurfaces = SURFACE_NAMES.filter(
      (name) => surfaceListeners[name].size > 0 || surfaceManualAckRevision[name] === state.revision
    );
    const syncedSurfaces = registeredSurfaces.filter(
      (name) => state.surfaces[name].syncedRevision === state.revision
    );
    // Truthful sync status: never claims `true` when zero real subscribers exist or any surface is unsubscribed/failed
    const allSurfacesSynced =
      registeredSurfaces.length === SURFACE_NAMES.length &&
      syncedSurfaces.length === SURFACE_NAMES.length;

    return deepCloneJsonSafe({
      busVersion: STATE_BUS_VERSION,
      revision: state.revision,
      allSurfacesSynced,
      registeredSurfaces,
      syncedSurfaces,
      truthSnapshotStale: Boolean(state.truthSnapshotStale),
      activePersonaId: state.activePersonaId,
      activeProfile: state.activeProfile,
      observationDate: state.observationDate,
      truthMeta: extractTruthMetadata(state.truthSnapshot),
      selectedTarget: state.selectedTarget,
      activeAspect: state.activeAspect,
      activeMode: state.activeMode,
      activeView: state.activeView,
      theme: state.theme,
      veil: state.veil,
      layers: state.layers,
      observer: state.observer,
      hasSkyState: Boolean(state.skyState),
      hasNatalChart: Boolean(state.natalChart),
      natalWheel: state.natalWheel,
      activeDemo: state.activeDemo,
      atlasStack: state.atlasStack,
      activeBeatId: state.activeBeatId,
      activeWedges: state.activeWedges,
      compassState: state.compassState,
      ledaState: state.ledaState,
      chronometer: state.chronometer,
      viewTransform: state.viewTransform,
      surfaces: state.surfaces,
    });
  }

  return Object.freeze({
    version: STATE_BUS_VERSION,
    getState,
    dispatch,
    subscribe,
    subscribeSurface,
    subscribeChronometer,
    subscribeViewTransform,
    markSurfaceSynced,
    getSyncedStateSnapshot,
  });
}
