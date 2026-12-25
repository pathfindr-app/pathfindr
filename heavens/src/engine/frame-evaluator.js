/**
 * Map of the Heavens — Canonical Deterministic Frame-State Evaluator
 * ==================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * ONE single mechanical runtime that evaluates `(beat, prevBeat, localFrac, skyState, natalChart)`
 * into an immutable `EngineFrame` consumed simultaneously by:
 *   - 3D WebGL Star Map & `sky-demo-layer.js`
 *   - Exterior Dynamic Instrument Collar (`guided-instrument-collar.js`)
 *   - Right-Wing Natal Magic Square (`magic-square.js`)
 *   - Right-Wing Pathfindr Chronometer / Epoch Clock (`magic-square.js`)
 *   - Right-Wing Dynamic Esoteric Tarot Plate (`esoteric-tarot-diagrams.js`)
 *   - Headless End-to-End Story Invariant Verifier (`story-verifier.js`)
 *
 * Mechanical Laws Enforced Automatically on EVERY Frame:
 *   Law A — Locked Unclipped Instrument (`camera.zoom === 1.0`, `pan === 0`)
 *   Law B — Automatic Below-Horizon Planet-Colored Emissive Rim Beacons (`enuZ <= 0.02`)
 *           with angular collision de-confliction (>= 22° spacing around the rim)
 *   Law C — Monotonic Aspect Progression (NEVER snaps back to 0°; Compass ALWAYS visible)
 *   Law D — Continuous Real Physics for Retrograde (Loop vs Station Direct), Precession
 *           (`150 BCE -> 2026 CE` Epoch Clock & rim drift), and Four Elements (all placements)
 *   Law E — Strict Live vs Natal Mention Separation (zero false Magic Square lighting)
 */

import {
  mod360,
  projectJ2000ToLiveAltAz,
  toFiniteNumberOrNull,
} from "../ephemeris/compass-engine.js";
import {
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  eclipticLonLatToJ2000Vec,
} from "../ephemeris/ephemeris.js";
import {
  FULL_DISC_LOCKED_MODES,
  MAX_GUIDED_APERTURE_ZOOM,
  buildBeatMentionLedger,
  collectElementPlacements,
  getPlanetColor,
  getPlanetGlyph,
} from "./celestial-rules.js";

const DECONFLICT_MIN_SEP_DEG = 24.0;

function clamp01(v) {
  const n = toFiniteNumberOrNull(v);
  if (n === null) return 0;
  return Math.max(0, Math.min(1, n));
}

const EPHEMERIS_3D_BODIES = new Set([
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
]);

function isValidJ2000Vec(v) {
  return Boolean(
    v &&
    v.length >= 3 &&
    toFiniteNumberOrNull(v[0]) !== null &&
    toFiniteNumberOrNull(v[1]) !== null &&
    toFiniteNumberOrNull(v[2]) !== null
  );
}

/**
 * Project a celestial body onto the observer's live horizon using its true 3D
 * `j2000Vec` (preserving ecliptic latitude β — e.g. Pluto's 17.1° and Moon's
 * 5.1° inclination) before falling back to `eclipticLonLatToJ2000Vec(..., 0)`
 * only for ecliptic chart angles (Ascendant/MC) where β === 0° by definition.
 */
function projectBodyToHorizon({
  bodyName = null,
  lonDeg = null,
  j2000Vec = null,
  jdUtcOverride = null,
  skyState = null,
} = {}) {
  if (!skyState?.skyMatrix) return null;
  let vec = isValidJ2000Vec(j2000Vec) ? j2000Vec : null;
  const jdRef = toFiniteNumberOrNull(jdUtcOverride) ?? toFiniteNumberOrNull(skyState.jdUtc) ?? 2461392.5;
  if (!vec && bodyName && EPHEMERIS_3D_BODIES.has(bodyName)) {
    const dtSec = toFiniteNumberOrNull(computeDeltaTSec(jdRef)) ?? 69.2;
    const computed = computeBodyJ2000UnitVec(bodyName, jdRef + dtSec / 86400.0);
    if (isValidJ2000Vec(computed)) vec = computed;
  }
  if (!vec) {
    const safeLon = mod360(lonDeg);
    if (safeLon === null) return null;
    const obl = toFiniteNumberOrNull(skyState.obliquityDeg) ?? 23.43929111;
    vec = eclipticLonLatToJ2000Vec(safeLon, 0.0, jdRef, obl);
  }
  const hz = projectJ2000ToLiveAltAz(vec, skyState.skyMatrix);
  if (!hz) return null;
  const altDeg = toFiniteNumberOrNull(hz.altDeg);
  const azDeg = toFiniteNumberOrNull(hz.azDeg);
  if (altDeg === null || azDeg === null) return null;
  const enuZ = Math.sin((altDeg * Math.PI) / 180);
  // Mirror standard planisphere sky disc azimuth -> SVG clockDeg (North=0°, East=270°/left on sky chart)
  const clockDeg = mod360(360 - azDeg) ?? 0;
  return {
    vec,
    altDeg: Number(altDeg.toFixed(2)),
    azDeg: Number(azDeg.toFixed(2)),
    enuZ: Number(enuZ.toFixed(4)),
    visible: enuZ > 0.02,
    clockDeg: Number(clockDeg.toFixed(2)),
  };
}

/**
 * Angularly separate rim beacon labels by at least `DECONFLICT_MIN_SEP_DEG` so two
 * planet labels on the outer rim never stack on top of one another.
 */
function deconflictRimBeacons(beacons) {
  if (beacons.length <= 1) return beacons;
  const sorted = [...beacons].sort((a, b) => a.clockDeg - b.clockDeg);
  const placed = [];
  for (const b of sorted) {
    let labelClockDeg = b.clockDeg;
    for (let pass = 0; pass < 6; pass++) {
      let nudged = false;
      for (const prev of placed) {
        let diff = labelClockDeg - prev.labelClockDeg;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        if (Math.abs(diff) < DECONFLICT_MIN_SEP_DEG) {
          const dir = diff >= 0 ? 1 : -1;
          labelClockDeg = mod360(prev.labelClockDeg + dir * DECONFLICT_MIN_SEP_DEG) ?? labelClockDeg;
          nudged = true;
        }
      }
      if (!nudged) break;
    }
    placed.push({ ...b, labelClockDeg: Number(labelClockDeg.toFixed(2)) });
  }
  return placed;
}

/**
 * Resolve the Esoteric Tarot-Style Diagram spec for the active beat.
 */
function buildEsotericDiagramSpec({ beat, step, mentions, visualMode, compass, retrograde, precession, elements, rimBeacons }) {
  if (beat?.esotericDiagram?.kind) {
    return beat.esotericDiagram;
  }
  if (visualMode === "cusp_gate" && mentions.cusp) {
    return {
      kind: "cusp_arcana",
      data: { cusp: mentions.cusp },
    };
  }
  if (visualMode === "retrograde" || beat?.portal?.kind === "retrograde") {
    return {
      kind: "retrograde_arcana",
      data: {
        planet: retrograde.planet,
        sign: retrograde.sign,
        isStationDirect: retrograde.isStationDirect,
        dateLabel: retrograde.displayDateLabel,
      },
    };
  }
  if (visualMode === "precession") {
    return {
      kind: "precession_arcana",
      data: {
        currentYear: precession.currentYear,
        driftDeg: precession.driftDeg,
      },
    };
  }
  if (visualMode === "elements") {
    return {
      kind: "elements_arcana",
      data: {
        element: elements.element,
        placements: elements.placements,
      },
    };
  }
  if (beat?.collar?.mode === "pace_compare" || beat?.portal?.kind === "planetary_pace") {
    return {
      kind: "pace_arcana",
      data: {
        focus: beat?.collar?.activeFocus || beat?.portal?.focus || beat?.collar?.activeBody || "both",
        bodies: mentions.allBodies,
      },
    };
  }
  if (visualMode === "houses" && mentions.activeHouse !== null) {
    return {
      kind: "houses_arcana",
      data: {
        activeHouse: mentions.activeHouse,
        title: `House ${mentions.activeHouse}`,
        subtitle: beat?.formula || "Anchored to Your Eastern Horizon",
      },
    };
  }
  if (compass.visible) {
    const safeAngleDeg = toFiniteNumberOrNull(compass.angleDeg);
    return {
      kind: "aspect_arcana",
      data: {
        angleDeg: safeAngleDeg,
        fromAngleDeg: toFiniteNumberOrNull(compass.fromAngleDeg),
        aspectName: compass.aspectName,
        orbDeg: toFiniteNumberOrNull(compass.orbDeg),
        fromBody: compass.liveBody,
        toNatalBody: compass.natalBody,
        title: safeAngleDeg !== null
          ? `${Math.round(safeAngleDeg)}° ${compass.aspectName || "Aspect"}`
          : (compass.aspectName || "Aspect"),
      },
    };
  }
  if (visualMode === "rim_beacon") {
    return {
      kind: "rim_beacon_arcana",
      data: { beacon: rimBeacons[0] || null },
    };
  }
  return {
    kind: "dual_sky_arcana",
    data: {
      title: step?.title || "Twin Celestial Spheres",
      subtitle: beat?.formula || "Gold Birth Sky Meets Moving Transits",
      bodies: mentions.allBodies,
    },
  };
}

/**
 * Evaluate ONE canonical `EngineFrame` for any beat at normalized progress `localFrac` (0..1).
 */
export function evaluateEngineFrame({
  beat = null,
  prevBeat = null,
  step = null,
  lesson = null,
  localFrac = 0.5,
  skyState = null,
  natalChart = null,
  birthProfile = null,
  readingFor = "other",
  isLightPaper = false,
  precessionYearOverride = null,
} = {}) {
  const frac = clamp01(localFrac);
  const dir = beat?.sceneDirective || {};
  const st = beat?.stage || {};
  const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);

  // 1. Reconciled Mention Ledger (strict live vs natal separation)
  const mentions = beat?.mentions && beat.mentions.magicSquareBodies
    ? beat.mentions
    : buildBeatMentionLedger(beat, step, natalChart, { timeUnknown: isNoon });

  // 2. Canonical visualMode (zero reliance on `lesson.kind`!)
  let visualMode = dir.layerMode || st.mode || "intro";
  if (st.mode === "cusp_gate" || dir.layerMode === "cusp_gate") visualMode = "cusp_gate";
  else if (st.mode === "retrograde" || dir.layerMode === "retrograde") visualMode = "retrograde";
  else if (st.mode === "precession" || dir.layerMode === "precession") visualMode = "precession";
  else if (st.mode === "elements" || dir.layerMode === "elements") visualMode = "elements";
  else if (st.mode === "houses" || dir.layerMode === "houses") visualMode = "houses";
  else if (beat?.portal?.kind === "aspect_hinge" || dir.aspectBeam || st.drawLiveCompass) visualMode = "aspect_compass";

  // 3. Law A — Locked Outer Brass Rim + Smooth Internal Aperture Lens Zoom (1.0x -> 2.1x)
  // Full-wheel modes lock at 1.0x; spotlight beats zoom smoothly INSIDE the clipped circular aperture
  // while `collarScale = 1 / zoom` guarantees 0px outer rim or horizon clipping!
  const camSrc = beat?.sceneDirective?.camera || beat?.camera || {};
  const isFullDiscMode = FULL_DISC_LOCKED_MODES.has(visualMode)
    || (visualMode === "houses" && (beat?.collar?.rotating || beat?.stage?.earthSpinTimelapse24h));
  const rawZoom = toFiniteNumberOrNull(camSrc.zoom);
  const clampedZoom = isFullDiscMode || rawZoom === null
    ? 1.0
    : Math.max(1.0, Math.min(MAX_GUIDED_APERTURE_ZOOM, Number(rawZoom.toFixed(3))));
  const collarScale = Number((1.0 / clampedZoom).toFixed(6));
  const easeSec = Math.max(0.85, Math.min(1.6, toFiniteNumberOrNull(camSrc.easeSec) ?? 1.2));
  const camera = {
    zoom: clampedZoom,
    targetZoom: clampedZoom,
    panX: 0,
    panY: 0,
    focus: clampedZoom > 1.01 ? (camSrc.focus || "center") : "center",
    easeSec,
    easeCurve: "quint",
    rimLocked: true,
    collarScale,
    unclipped: true,
  };

  // 4. Law C — Monotonic Aspect Compass State (ONLY on genuine aspect beats — NEVER on Retrograde!)
  const isRetroBeat = visualMode === "retrograde" || beat?.portal?.kind === "retrograde";
  const isAspectPortal = beat?.portal?.kind === "aspect_hinge";
  const hasAspectBeam = Boolean(dir.aspectBeam && toFiniteNumberOrNull(dir.aspectBeam.angleDeg) !== null);
  const rdAspName = String(beat?.realDate?.aspectName || "").toLowerCase();
  const hasRealAspect = Boolean(
    !isRetroBeat &&
    beat?.realDate &&
    toFiniteNumberOrNull(beat.realDate.aspectAngle) !== null &&
    rdAspName !== "retrograde" &&
    rdAspName !== "direct"
  );
  const isAppTourCompassDemo = Boolean(beat?.collar?.mode === "aspect_vernier" && !isRetroBeat && st.mode === "aspect" && (mentions.liveBodies.length > 0 || mentions.natalBodies.length > 0));
  const compassVisible = Boolean(!isRetroBeat && (isAspectPortal || hasAspectBeam || hasRealAspect || st.drawLiveCompass || isAppTourCompassDemo));
  const targetAngleDeg = compassVisible
    ? toFiniteNumberOrNull(
        beat?.portal?.angleDeg ?? dir.aspectBeam?.angleDeg ?? beat?.realDate?.aspectAngle ?? beat?.aspectAngle ?? beat?.collar?.angleDeg
      )
    : null;
  const prevTargetAngle = prevBeat && prevBeat !== beat
    ? toFiniteNumberOrNull(prevBeat?.portal?.angleDeg ?? prevBeat?.sceneDirective?.aspectBeam?.angleDeg ?? prevBeat?.realDate?.aspectAngle)
    : null;
  const fromAngleDeg = compassVisible
    ? (toFiniteNumberOrNull(beat?.portal?.fromAngleDeg) ?? (isAspectPortal ? (prevTargetAngle ?? 0) : targetAngleDeg))
    : null;
  const interpolatedAngleDeg = targetAngleDeg !== null
    ? Number(((fromAngleDeg ?? targetAngleDeg) + (targetAngleDeg - (fromAngleDeg ?? targetAngleDeg)) * (isAspectPortal ? frac : 1.0)).toFixed(2))
    : null;

  const compass = {
    visible: compassVisible,
    mode: isAspectPortal ? "portal_hinge" : (compassVisible ? "live_sky_compass" : "off"),
    angleDeg: targetAngleDeg,
    fromAngleDeg: fromAngleDeg ?? targetAngleDeg,
    interpolatedAngleDeg,
    aspectName: compassVisible ? (beat?.aspectName || dir.aspectBeam?.aspectName || beat?.realDate?.aspectName || beat?.collar?.aspectName || null) : null,
    liveBody: compassVisible ? (dir.aspectBeam?.fromBody || beat?.realDate?.liveBody || null) : null,
    natalBody: compassVisible ? (dir.aspectBeam?.toNatalBody || null) : null,
    lonA: compassVisible ? mod360(dir.aspectBeam?.fromLonDeg ?? null) : null,
    lonB: compassVisible ? mod360(dir.aspectBeam?.toLonDeg ?? beat?.realDate?.natalLon ?? null) : null,
    orbDeg: compassVisible ? toFiniteNumberOrNull(dir.aspectBeam?.orbDeg ?? beat?.realDate?.orbDeg) : null,
  };

  // 5. Law D1 — Continuous Retrograde Physics (reads st.planetName/signName OR st.retrogradePlanet/Sign — ZERO hardcoded "Leo"!)
  const isStationDirect = Boolean(st.clampPhase === "station_dir" || beat?.portal?.stepMode === "station_dir");
  const rxPlanet = st.planetName || st.retrogradePlanet || beat?.portal?.planetName || dir.spotlight?.focusedTransitName || beat?.realDate?.liveBody || "Jupiter";
  const rxSign = st.signName || st.retrogradeSign || beat?.portal?.signName || "";
  const rxProgress = isStationDirect
    ? Number((0.66 + frac * 0.32).toFixed(4))
    : Number((0.30 + frac * 0.36).toFixed(4));
  const rxDateLabel = beat?.clockSpec?.dateLabel
    || (isStationDirect ? (st.stationDirectDateLabel || "STATION DIRECT") : (beat?.realDate?.dateLabel || "RETROGRADE"));
  const retrograde = {
    active: isRetroBeat,
    planet: rxPlanet,
    sign: rxSign,
    isStationDirect,
    phase: isStationDirect ? (frac < 0.2 ? "station_dir" : "forward_out") : "retrograde",
    progress: rxProgress,
    displayDateLabel: rxDateLabel,
    displaySubLabel: isStationDirect
      ? `${rxPlanet} pauses & glides forward`
      : `${rxPlanet} ℞ backward loop${rxSign ? ` in ${rxSign}` : ""}`,
  };

  // 6. Law D2 — Instrument-Locked Precession Physics (ONE unified year & drift across Clock, Collar, and Tarot Plate!)
  const isPrecBeat = visualMode === "precession";
  const isTimeTravel = Boolean(st.timeTravel);
  const startYear = toFiniteNumberOrNull(beat?.clockSpec?.startYear) ?? -150;
  const endYear = toFiniteNumberOrNull(beat?.clockSpec?.endYear) ?? (Number(String(skyState?.dateStr || "").slice(0, 4)) || new Date().getUTCFullYear());
  const overrideYr = toFiniteNumberOrNull(precessionYearOverride);
  const currentYear = overrideYr !== null
    ? Math.round(overrideYr)
    : (isTimeTravel ? Math.round(startYear + frac * (endYear - startYear)) : endYear);
  const effSweepT = endYear !== startYear
    ? Math.max(0, Math.min(1, (currentYear - startYear) / (endYear - startYear)))
    : (isTimeTravel ? frac : 1.0);
  const yearLabel = currentYear === 0
    ? "1 BCE"
    : currentYear < 0
      ? `${Math.abs(currentYear)} BCE`
      : `${currentYear} CE`;
  const driftDeg = Number(((isTimeTravel || overrideYr !== null) ? effSweepT * 30.4 : 30.4).toFixed(1));
  const precession = {
    active: isPrecBeat,
    timeTravel: isTimeTravel,
    currentYear,
    yearLabel,
    driftDeg,
    driftFrac: Number(effSweepT.toFixed(4)),
    showEquinoxAnchor: true,
    showRimHighlight: true,
    showPoleCaliper: false,
  };

  // 7. Law D3 — Complete Four Elements Placements (All real natal placements including MC/Rising!)
  const isElemBeat = visualMode === "elements";
  const elName = mentions.activeElement || st.element || beat?.collar?.element || null;
  const elPlacements = isElemBeat && elName
    ? (Array.isArray(st.elementPlacements) && st.elementPlacements.length
        ? st.elementPlacements
        : collectElementPlacements(natalChart, elName, { timeUnknown: isNoon }))
    : [];
  const elements = {
    active: isElemBeat,
    element: elName,
    placements: elPlacements,
    litConstellations: mentions.zodiacConstellations,
  };

  // 8. Law B — Automatic Below-Horizon Planet-Colored Emissive Rim Beacons
  const rawBeacons = [];
  const seenBeaconBody = new Set();
  const birthEpochJdUtc = toFiniteNumberOrNull(natalChart?.timeState?.jdUtc);
  const maybeAddRimBeacon = (bodyName, lonDeg, signName, role = "live", j2000Vec = null, jdUtcOverride = null) => {
    if (!bodyName || seenBeaconBody.has(`${role}:${bodyName}`)) return;
    const proj = projectBodyToHorizon({
      bodyName,
      lonDeg,
      j2000Vec,
      jdUtcOverride: jdUtcOverride ?? (role === "natal" ? birthEpochJdUtc : null),
      skyState,
    });
    if (!proj || proj.visible) return;
    seenBeaconBody.add(`${role}:${bodyName}`);
    rawBeacons.push({
      bodyName,
      role,
      sign: signName || "",
      glyph: getPlanetGlyph(bodyName),
      colorHex: getPlanetColor(bodyName, isLightPaper),
      altDeg: proj.altDeg,
      azDeg: proj.azDeg,
      clockDeg: proj.clockDeg,
      enuZ: proj.enuZ,
      vec: proj.vec,
    });
  };

  // Check explicit demoRimBeacon first
  if (dir.demoRimBeacon && dir.demoRimBeacon.active && dir.demoRimBeacon.bodyName) {
    const b = dir.demoRimBeacon;
    const bAlt = toFiniteNumberOrNull(b.altDeg) ?? -12;
    const bAz = toFiniteNumberOrNull(b.azimuthDeg) ?? 180;
    const clockDeg = mod360(360 - bAz) ?? 0;
    seenBeaconBody.add(`live:${b.bodyName}`);
    rawBeacons.push({
      bodyName: b.bodyName,
      role: "live",
      sign: "",
      glyph: getPlanetGlyph(b.bodyName),
      colorHex: getPlanetColor(b.bodyName, isLightPaper),
      altDeg: bAlt,
      azDeg: bAz,
      clockDeg,
      enuZ: Math.sin((bAlt * Math.PI) / 180),
      vec: b.j2000Vec || null,
    });
  }

  // Automatically check ALL active live bodies against skyState using true 3D j2000Vec
  if (skyState?.skyMatrix) {
    const livePlanets = Array.isArray(skyState.planets) ? skyState.planets : [];
    for (const lb of mentions.liveBodies) {
      const pObj = livePlanets.find((p) => p?.name === lb);
      const lon = mod360(pObj?.eclLonDeg ?? (dir.aspectBeam?.fromBody === lb ? dir.aspectBeam.fromLonDeg : null));
      if (lon !== null || isValidJ2000Vec(pObj?.j2000Vec)) {
        maybeAddRimBeacon(lb, lon, pObj?.sign || dir.aspectBeam?.fromSign || "", "live", pObj?.j2000Vec || null, skyState.jdUtc);
      }
    }
    // Check ALL mentioned natal bodies (Sun, Moon, Rising/Ascendant, MC/Midheaven, Descendant, IC, Lunar Nodes, placements) using true birth-epoch 3D j2000Vec!
    const resolveNatalLonAndSign = (nb) => {
      if (!natalChart || !nb) return null;
      const key = String(nb).trim().toLowerCase();
      const p = (natalChart.placements || []).find((x) => String(x?.name || "").trim().toLowerCase() === key);
      if (key === "sun" && natalChart.sunSign) {
        return { lon: natalChart.sunSign.eclLonDeg, sign: natalChart.sunSign.name, j2000Vec: p?.j2000Vec || natalChart.sunSign.j2000Vec || null };
      }
      if (key === "moon" && natalChart.moonSign) {
        return { lon: natalChart.moonSign.eclLonDeg, sign: natalChart.moonSign.name, j2000Vec: p?.j2000Vec || natalChart.moonSign.j2000Vec || null };
      }
      if ((key === "rising" || key === "ascendant" || key === "asc") && !isNoon && natalChart.risingSign) {
        return { lon: natalChart.risingSign.eclLonDeg, sign: natalChart.risingSign.name, j2000Vec: natalChart.risingSign.j2000Vec || null };
      }
      if ((key === "mc" || key === "midheaven") && !isNoon && natalChart.mcSign) {
        return { lon: natalChart.mcSign.eclLonDeg, sign: natalChart.mcSign.name, j2000Vec: natalChart.mcSign.j2000Vec || null };
      }
      if ((key === "descendant" || key === "dsc") && !isNoon && natalChart.descendantSign) {
        return { lon: natalChart.descendantSign.eclLonDeg, sign: natalChart.descendantSign.name, j2000Vec: natalChart.descendantSign.j2000Vec || null };
      }
      if ((key === "ic" || key === "imum coeli" || key === "imumcoeli") && !isNoon && natalChart.icSign) {
        return { lon: natalChart.icSign.eclLonDeg, sign: natalChart.icSign.name, j2000Vec: natalChart.icSign.j2000Vec || null };
      }
      if ((key === "north node" || key === "northnode" || key === "true node") && natalChart.northNodeSign) {
        return { lon: natalChart.northNodeSign.eclLonDeg, sign: natalChart.northNodeSign.name, j2000Vec: natalChart.northNodeSign.j2000Vec || null };
      }
      if ((key === "south node" || key === "southnode") && natalChart.southNodeSign) {
        return { lon: natalChart.southNodeSign.eclLonDeg, sign: natalChart.southNodeSign.name, j2000Vec: natalChart.southNodeSign.j2000Vec || null };
      }
      return p ? { lon: p.eclLonDeg, sign: p.sign, j2000Vec: p.j2000Vec || null } : null;
    };
    if (dir.aspectBeam?.toNatalBody && dir.aspectBeam?.toLonDeg != null) {
      const beamNatal = resolveNatalLonAndSign(dir.aspectBeam.toNatalBody);
      maybeAddRimBeacon(
        dir.aspectBeam.toNatalBody,
        dir.aspectBeam.toLonDeg,
        dir.aspectBeam.toSign || beamNatal?.sign || "",
        "natal",
        beamNatal?.j2000Vec || null,
        birthEpochJdUtc
      );
    }
    for (const nb of mentions.natalBodies) {
      const info = resolveNatalLonAndSign(nb);
      if (info && (info.lon != null || isValidJ2000Vec(info.j2000Vec))) {
        maybeAddRimBeacon(nb, info.lon, info.sign || "", "natal", info.j2000Vec || null, birthEpochJdUtc);
      }
    }
    // Check all element natal placements in Elements mode
    if (isElemBeat) {
      for (const ep of elPlacements) {
        const info = resolveNatalLonAndSign(ep.name);
        maybeAddRimBeacon(ep.name, ep.lonDeg, ep.sign, "natal", info?.j2000Vec || null, birthEpochJdUtc);
      }
    }
    // Check cusp placement in Cusp Gate mode
    if (visualMode === "cusp_gate" && mentions.cusp?.eclLonDeg != null) {
      const info = resolveNatalLonAndSign(mentions.cusp.body);
      maybeAddRimBeacon(mentions.cusp.body, mentions.cusp.eclLonDeg, mentions.cusp.sign, "natal", info?.j2000Vec || null, birthEpochJdUtc);
    }
  }
  const rimBeacons = deconflictRimBeacons(rawBeacons);

  // 9. Pathfindr Chronometer Clock State & Canonical `GuideSnapshotEpoch` (Single Source of Truth!)
  const formatIsoToUpper = (isoStr) => {
    const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(isoStr || "").toUpperCase();
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    return `${months[Math.max(0, Math.min(11, mo - 1))]} ${d}, ${m[1]}`;
  };
  const snapDateIso = String(skyState?.dateStr || lesson?.dateStr || "2026-12-18").slice(0, 10);
  const snapDateUpper = formatIsoToUpper(snapDateIso);

  let clock;
  let epochKind = "snapshot_live";
  if (isPrecBeat) {
    epochKind = "precession_era";
    clock = {
      mode: "precession",
      kicker: isTimeTravel ? "EPOCH DRIFT CLOCK" : "VERNAL EQUINOX",
      dateLabel: isTimeTravel ? yearLabel : `${endYear} CE · 0° ♈`,
      subLabel: isTimeTravel ? `Drift ${driftDeg.toFixed(1)}° · 150 BCE → ${endYear} CE` : "Seasonal 0° Aries Anchor",
      progressFrac: isTimeTravel ? precession.driftFrac : Number((0.12 + frac * 0.76).toFixed(3)),
    };
  } else if (isRetroBeat) {
    epochKind = "retrograde_loop";
    clock = {
      mode: "retrograde",
      kicker: isStationDirect ? "STATION DIRECT" : "RETROGRADE S-LOOP",
      dateLabel: retrograde.displayDateLabel,
      subLabel: retrograde.displaySubLabel,
      progressFrac: rxProgress,
    };
  } else if (beat?.clockSpec?.mode === "earth_spin_24h") {
    epochKind = "timelapse_24h";
    const hr = Math.floor(frac * 24) % 24;
    const min = Math.floor((frac * 24 * 60) % 60);
    clock = {
      mode: "earth_spin_24h",
      kicker: beat.clockSpec.kicker || "24H EARTH SPIN",
      dateLabel: `${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")} LST`,
      subLabel: beat.clockSpec.subLabel || "12 Signs Pass Every House Daily",
      progressFrac: frac,
    };
  } else if (beat?.realDate?.dateLabel || beat?.clockSpec?.mode === "real_date") {
    epochKind = "real_date_jump";
    clock = {
      mode: "real_date",
      kicker: beat?.clockSpec?.kicker || "LIVE TRANSIT DATE",
      dateLabel: beat?.clockSpec?.dateLabel || beat?.realDate?.dateLabel || snapDateUpper,
      subLabel: beat?.clockSpec?.subLabel || beat?.realDate?.subline || "",
      progressFrac: frac,
    };
  } else if (visualMode === "birth" || visualMode === "cusp_gate" || visualMode === "houses" || visualMode === "elements") {
    epochKind = "birth_natal";
    clock = {
      mode: "birth",
      kicker: visualMode === "cusp_gate"
        ? "BIRTH CUSP GATE"
        : (visualMode === "houses" ? "BIRTH HORIZON" : (visualMode === "elements" ? "NATAL ELEMENTS" : "BIRTH SKY EPOCH")),
      dateLabel: birthProfile?.dateStr ? formatIsoToUpper(birthProfile.dateStr) : "BIRTH SKY",
      subLabel: isNoon ? "Noon Chart (time unknown)" : ([birthProfile?.timeStr?.slice(0, 5), birthProfile?.label].filter(Boolean).join(" · ") || "Natal Snapshot"),
      progressFrac: Number((0.15 + frac * 0.7).toFixed(3)),
    };
  } else {
    epochKind = "snapshot_live";
    clock = {
      mode: "live",
      kicker: "SKY SNAPSHOT",
      dateLabel: snapDateUpper,
      subLabel: [skyState?.timeStr, skyState?.tzLabel].filter(Boolean).join(" ") || "Verified Ephemeris",
      progressFrac: frac,
    };
  }

  const birthIsoFromJd = birthEpochJdUtc !== null
    ? new Date(Math.round((birthEpochJdUtc - 2440587.5) * 86400000.0)).toISOString().replace(/\.\d{3}Z$/, "Z")
    : null;
  const birthIsoUtc =
    natalChart?.timeState?.datetimeUtc ||
    natalChart?.timeState?.isoUtc ||
    birthIsoFromJd ||
    null;
  const liveIsoUtc = beat?.realDate?.iso
    || dir.observationIso
    || (skyState?.dateStr ? `${skyState.dateStr}T${skyState.timeStr || "20:00"}:00Z` : null);
  const isBirthEpoch = epochKind === "birth_natal";
  const epoch = {
    kind: epochKind,
    isoUtc: isBirthEpoch ? (birthIsoUtc || liveIsoUtc) : liveIsoUtc,
    birthIsoUtc,
    jdUtc: isBirthEpoch ? (birthEpochJdUtc ?? toFiniteNumberOrNull(skyState?.jdUtc)) : toFiniteNumberOrNull(skyState?.jdUtc),
    dateIso: isBirthEpoch && birthProfile?.dateStr ? String(birthProfile.dateStr).slice(0, 10) : snapDateIso,
    dateUpper: clock.dateLabel,
    kicker: clock.kicker,
    subLabel: clock.subLabel,
    lstMode: Array.isArray(dir.rotateToLons) && dir.rotateToLons.length > 0 ? "culmination_framed" : "real_time",
  };

  // 10. Law E — Exact Synchronized Natal Magic Square Packet (Zero False Lighting!)
  const magicSquare = {
    activeBodies: mentions.magicSquareBodies,
    activeSigns: mentions.magicSquareSigns,
    activeElement: isElemBeat ? elName : null,
    readingFor,
    isLightPaper,
  };

  // 11. Esoteric Tarot-Style Dynamic Right-Wing Plate Spec
  const esotericDiagram = buildEsotericDiagramSpec({
    beat,
    step,
    mentions,
    visualMode,
    compass,
    retrograde,
    precession,
    elements,
    rimBeacons,
  });

  // 12. Zodiac-Only Veil Discipline in Astrology Beats (zero random non-zodiac clutter!)
  const veilMode = dir.clutterDim?.veilMode || st.veilMode || (
    visualMode === "intro" || visualMode === "rim_beacon" ? "spotlight" : "zodiac_belt"
  );

  return {
    beatId: dir.beatId || beat?.beatId || `${step?.clipId || "step"}_b0`,
    visualMode,
    localFrac: frac,
    camera,
    epoch,
    mentions,
    compass,
    retrograde,
    precession,
    elements,
    rimBeacons,
    clock,
    magicSquare,
    esotericDiagram,
    veilMode,
    dimBackground: dir.clutterDim?.dimBackgroundStars !== false,
  };
}
