/**
 * Map of the Heavens — End-to-End Story Invariant Verifier (NASA-Grade QA Gate)
 * =============================================================================
 * Pure ES module (zero DOM dependencies — runs identically in Browser & Node).
 *
 * Evaluates EVERY SINGLE BEAT of EVERY SINGLE CHAPTER (at t = 0.15, 0.50, 0.85)
 * through `evaluateEngineFrame` and enforces all 12 mechanical engine laws so NO
 * chapter, beat, animation, rim beacon, Magic Square cell, or Tarot diagram can
 * ever silently rot or be skipped by QA.
 */

import { computeBirthChart } from "../ephemeris/astrology.js";
import {
  buildSkyMatrix,
  computeBodyJ2000UnitVec,
  computeDeltaTSec,
  computePluto,
  computeSolarSystem,
  computeTimeState,
  dateToJdUtc,
  eclipticLonLatToJ2000Vec,
} from "../ephemeris/ephemeris.js";
import { projectJ2000ToLiveAltAz, toFiniteNumberOrNull } from "../ephemeris/compass-engine.js";
import { compileEpisode } from "./story-engine.js";
import { evaluateEngineFrame } from "./frame-evaluator.js";
import { renderEsotericTarotPlateHtml } from "./esoteric-tarot-diagrams.js";
import {
  ELEMENT_SIGNS,
  FULL_DISC_LOCKED_MODES,
  MAX_GUIDED_APERTURE_ZOOM,
  PLANET_NAMES,
  collectElementPlacements,
} from "./celestial-rules.js";

/**
 * Extract visually rendered entities STRICTLY from visual beat/frame structures
 * (NEVER from text-scraped narration/chalk) so Laws 11 & 12 catch frozen screens!
 */
export function extractBeatVisualBacking(beat = {}, frame = {}) {
  const dir = beat?.sceneDirective || {};
  const st = beat?.stage || {};
  const col = beat?.collar || {};
  const diag = frame?.esotericDiagram?.data || beat?.esotericDiagram?.data || {};

  const planets = new Set();
  const elements = new Set();
  const houses = new Set();
  const dates = new Set();

  const addPlanet = (p) => {
    if (typeof p === "string" && p.trim()) planets.add(p.trim());
  };
  if (dir.spotlight?.focusedTransitName) addPlanet(dir.spotlight.focusedTransitName);
  for (const t of dir.spotlight?.focusedTransitNames || []) addPlanet(t);
  for (const nb of dir.spotlight?.focusedNatalBodies || []) addPlanet(nb);
  for (const hb of dir.spotlight?.houseHighlightBodies || []) addPlanet(hb);
  if (dir.aspectBeam?.fromBody) addPlanet(dir.aspectBeam.fromBody);
  if (dir.aspectBeam?.toNatalBody) addPlanet(dir.aspectBeam.toNatalBody);
  if (dir.demoRimBeacon?.bodyName) addPlanet(dir.demoRimBeacon.bodyName);
  if (st.focusPlanet) addPlanet(st.focusPlanet);
  if (st.planetName) addPlanet(st.planetName);
  if (st.retrogradePlanet) addPlanet(st.retrogradePlanet);
  for (const nb of st.natalBodies || []) addPlanet(nb);
  for (const ep of st.elementPlacements || []) if (ep?.name) addPlanet(ep.name);
  if (beat.realDate?.liveBody) addPlanet(beat.realDate.liveBody);
  for (const rb of frame?.rimBeacons || []) if (rb?.bodyName) addPlanet(rb.bodyName);
  for (const mb of frame?.magicSquare?.activeBodies || []) addPlanet(mb);
  if (diag.fromBody) addPlanet(diag.fromBody);
  if (diag.toNatalBody) addPlanet(diag.toNatalBody);
  if (diag.planet) addPlanet(diag.planet);
  for (const db of diag.bodies || []) addPlanet(db);
  const paceFocus = String(col.activeFocus || beat?.portal?.focus || col.activeBody || "").toLowerCase();
  if (col.mode === "pace_compare" || beat?.portal?.kind === "planetary_pace") {
    if (paceFocus === "outer" || paceFocus === "both") {
      addPlanet("Jupiter");
      addPlanet("Saturn");
    }
    if (paceFocus === "moon" || paceFocus === "both") addPlanet("Moon");
  }
  if (col.activeBody && PLANET_NAMES.includes(col.activeBody)) addPlanet(col.activeBody);

  const el = st.element || col.element || frame?.elements?.element || null;
  if (el) elements.add(String(el));
  if (st.allElements) {
    for (const e of Object.keys(ELEMENT_SIGNS)) elements.add(e);
  }

  const h = toFiniteNumberOrNull(dir.spotlight?.activeHouse ?? st.activeHouse ?? col.activeHouse);
  if (h !== null) houses.add(Math.round(h));
  if (col.mode === "houses_dial" && !col.rotating && !col.timeUnknown) {
    for (let i = 1; i <= 12; i++) houses.add(i);
  }

  if (beat.realDate?.dateLabel) dates.add(String(beat.realDate.dateLabel).toUpperCase());
  if (frame?.clock?.dateLabel) dates.add(String(frame.clock.dateLabel).toUpperCase());
  if (dir.observationIso) dates.add(String(dir.observationIso).slice(0, 10));

  return { planets, elements, houses, dates };
}

function buildHeadlessSkyState({ isoDateStr, latDeg, lonDeg, tzOffsetStr = "+00:00" }) {
  const safeIso = typeof isoDateStr === "string" && isoDateStr.includes("T")
    ? isoDateStr
    : `${isoDateStr || "2026-12-18"}T20:00:00Z`;
  const ms = Date.parse(safeIso);
  const jdUtc = Number.isFinite(ms) ? (ms / 86400000.0 + 2440587.5) : dateToJdUtc("2026-12-18", "20:00:00", "+00:00");
  const ts = computeTimeState({ jdUtc, lonDeg: toFiniteNumberOrNull(lonDeg) ?? 0, tzOffsetStr });
  const safeLat = toFiniteNumberOrNull(latDeg) ?? 0;
  const skyMatrix = buildSkyMatrix(ts.lstDeg, safeLat, jdUtc);
  const planets = computeSolarSystem(ts, safeLat);
  const pluto = computePluto(ts, safeLat);
  if (pluto && !planets.some((p) => p.name === "Pluto")) planets.push(pluto);
  return {
    jdUtc,
    dateStr: safeIso.slice(0, 10),
    timeStr: safeIso.slice(11, 16),
    tzLabel: "UTC",
    obliquityDeg: ts.obliquityDeg || 23.43929111,
    skyMatrix,
    planets,
  };
}

/**
 * Audit an entire compiled episode/course end-to-end across EVERY chapter, step,
 * and beat at 3 playback timestamps (t = 0.15, 0.50, 0.85).
 */
export function verifyCompiledStoryEndToEnd({
  templateId = "intro_astrology_course",
  displayName = "Elena",
  readingFor = "other",
  birthProfile,
  natalChart: providedChart = null,
  observerLocation = null,
  nowDateStr = "2026-12-18",
  isLightPaper = false,
} = {}) {
  const natalChart = providedChart || computeBirthChart(birthProfile);
  const isNoon = Boolean(birthProfile?.timeUnknown || natalChart?.timeUnknown || !natalChart?.risingSign);
  const course = compileEpisode(templateId, {
    displayName,
    readingFor,
    birthProfile,
    natalChart,
    observerLocation,
    nowDateStr,
  });

  const violations = [];
  const beatReports = [];
  let prevBeat = null;
  let prevAspectAngle = null;

  const pushViolation = (code, beatId, message) => {
    violations.push({ code, beatId, message });
  };

  for (let lIdx = 0; lIdx < course.lessons.length; lIdx++) {
    const lesson = course.lessons[lIdx];
    for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
      const step = lesson.steps[sIdx];
      // Check pronoun discipline on step narration across BOTH "self" and "other" modes
      if (readingFor === "self" && displayName) {
        const possRe = new RegExp(`\\b${displayName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[’']s\\b`, "i");
        if (possRe.test(step.narrationScript || "")) {
          pushViolation("PRONOUN_LEAK", step.clipId, `Self mode leaked third-person possessive "${displayName}'s" in narration.`);
        }
      } else if (readingFor === "other" && displayName) {
        const leakedSelfChartRe = /\byour\s+(?:natal|birth(?:\s+(?:sky|chart|horizon|time|moment))?|Sun\s+sign|Moon\s+sign|Rising\s+sign|Ascendant|Midheaven)\b/i;
        const mLeak = (step.narrationScript || "").match(leakedSelfChartRe);
        if (mLeak) {
          pushViolation("PRONOUN_LEAK", step.clipId, `Other mode ("${displayName}") leaked second-person chart possessive "${mLeak[0]}" in narration.`);
        }
      }

      const stepBeatVisuals = [];
      for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
        const beat = step.beats[bIdx];
        const beatId = beat.sceneDirective?.beatId || beat.beatId || `${step.clipId}_b${bIdx}`;
        const obsIso = beat.realDate?.iso || beat.sceneDirective?.observationIso || `${nowDateStr}T20:00:00Z`;
        const skyState = buildHeadlessSkyState({
          isoDateStr: obsIso,
          latDeg: toFiniteNumberOrNull(observerLocation?.latDeg) ?? toFiniteNumberOrNull(birthProfile?.latDeg) ?? 40.6782,
          lonDeg: toFiniteNumberOrNull(observerLocation?.lonDeg) ?? toFiniteNumberOrNull(birthProfile?.lonDeg) ?? -73.9442,
          tzOffsetStr: observerLocation?.tzOffsetStr || birthProfile?.tzOffsetStr || "+00:00",
        });

        const fStart = evaluateEngineFrame({ beat, prevBeat, step, lesson, localFrac: 0.15, skyState, natalChart, birthProfile, readingFor, isLightPaper });
        const fMid = evaluateEngineFrame({ beat, prevBeat, step, lesson, localFrac: 0.50, skyState, natalChart, birthProfile, readingFor, isLightPaper });
        const fEnd = evaluateEngineFrame({ beat, prevBeat, step, lesson, localFrac: 0.85, skyState, natalChart, birthProfile, readingFor, isLightPaper });

        // Law 1: Locked Outer Brass Rim + Smooth Internal Aperture Lens Zoom (1.0x -> 2.1x)
        const vMode = fMid.visualMode;
        const isFullDisc = FULL_DISC_LOCKED_MODES.has(vMode)
          || (vMode === "houses" && (beat.collar?.rotating || beat.stage?.earthSpinTimelapse24h));
        const z = toFiniteNumberOrNull(fMid.camera?.zoom);
        const cs = toFiniteNumberOrNull(fMid.camera?.collarScale);
        if (
          !fMid.camera?.rimLocked ||
          z === null ||
          cs === null ||
          z < 1.0 ||
          z > MAX_GUIDED_APERTURE_ZOOM + 1e-6 ||
          Math.abs(z * cs - 1.0) > 1e-4 ||
          (isFullDisc && Math.abs(z - 1.0) > 1e-6)
        ) {
          pushViolation(
            "INSTRUMENT_CLIPPED",
            beatId,
            `Locked-rim aperture invariant violated (mode=${vMode}, zoom=${z}, collarScale=${cs}, rimLocked=${fMid.camera?.rimLocked}).`
          );
        }

        // Law 2: Truth VETO pass receipt
        if (beat.sceneDirective?.vetoReceipt?.verdict !== "PASS") {
          pushViolation("MISSING_VETO_PASS", beatId, `Beat lacks verified PASS vetoReceipt.`);
        }

        // Law 3: Noon-chart honesty (zero activeHouse when timeUnknown)
        if (isNoon && (fMid.mentions.activeHouse !== null || beat.sceneDirective?.spotlight?.activeHouse != null)) {
          pushViolation("NOON_FAKE_HOUSE", beatId, `Noon chart emitted activeHouse=${fMid.mentions.activeHouse}.`);
        }

        // Law 4: Aspect Beats (both explanation & live sky jumps) MUST show live compass & never snap back!
        if (beat.portal?.kind === "aspect_hinge" || beat.sceneDirective?.aspectBeam) {
          if (!fMid.compass.visible) {
            pushViolation("MISSING_COMPASS", beatId, `Aspect beat failed to activate Brass Compass.`);
          }
          if (beat.portal?.kind === "aspect_hinge" && fMid.compass.angleDeg !== null) {
            // Smooth continuity law: if prevBeat was also an aspect_hinge portal, fromAngleDeg must
            // continue smoothly from prevAspectAngle (zero snap-back to 0° or discontinuous jump!)
            if (prevBeat?.portal?.kind === "aspect_hinge" && prevAspectAngle !== null && fMid.compass.fromAngleDeg !== prevAspectAngle) {
              pushViolation("COMPASS_SNAPBACK", beatId, `Aspect portal jumped discontinuously from ${prevAspectAngle}° to ${fMid.compass.fromAngleDeg}°.`);
            }
            if (fMid.compass.angleDeg !== fMid.compass.fromAngleDeg && fEnd.compass.interpolatedAngleDeg === fStart.compass.interpolatedAngleDeg) {
              pushViolation("COMPASS_STATIC", beatId, `Aspect hinge failed to animate between t=0.15 and t=0.85.`);
            }
            prevAspectAngle = fMid.compass.angleDeg;
          }
        }
        // Reset monotonic tracker between chapters so Ch III starts cleanly from 0°
        if (sIdx === lesson.steps.length - 1 && bIdx === step.beats.length - 1) {
          prevAspectAngle = null;
        }

        // Law 5: Retrograde beats MUST animate continuously and distinguish Step 1 (Loop) vs Step 2 (Station Direct)
        if (fMid.visualMode === "retrograde") {
          if (!(fEnd.retrograde.progress > fStart.retrograde.progress + 0.05)) {
            pushViolation("RETROGRADE_STATIC", beatId, `Retrograde beat had zero motion delta (${fStart.retrograde.progress} -> ${fEnd.retrograde.progress}).`);
          }
          if (fMid.veilMode !== "zodiac_belt" || !fMid.dimBackground) {
            pushViolation("RETROGRADE_CLUTTER", beatId, `Retrograde beat failed zodiac_belt / dimBackground discipline.`);
          }
        }

        // Law 6: Precession beats MUST animate epoch clock & drift on timeTravel beats and stay instrument-locked
        if (fMid.visualMode === "precession") {
          if (fMid.precession.showPoleCaliper !== false) {
            pushViolation("PRECESSION_POLE_CALIPER", beatId, `Precession enabled stray off-rim pole caliper.`);
          }
          if (fMid.precession.timeTravel) {
            if (!(fEnd.precession.currentYear > fStart.precession.currentYear + 500)) {
              pushViolation("PRECESSION_CLOCK_STATIC", beatId, `Precession Epoch Clock did not advance (${fStart.precession.currentYear} -> ${fEnd.precession.currentYear}).`);
            }
            if (!(fEnd.precession.driftDeg > fStart.precession.driftDeg + 5)) {
              pushViolation("PRECESSION_DRIFT_STATIC", beatId, `Precession rim drift did not advance (${fStart.precession.driftDeg} -> ${fEnd.precession.driftDeg}).`);
            }
          }
        }

        // Law 7: Elements beats MUST attach ALL real natal placements for that element & sync Magic Square
        if (fMid.visualMode === "elements" && fMid.elements.element) {
          const expected = collectElementPlacements(natalChart, fMid.elements.element, { timeUnknown: isNoon });
          if (fMid.elements.placements.length !== expected.length) {
            pushViolation("ELEMENTS_INCOMPLETE", beatId, `Elements beat attached ${fMid.elements.placements.length} placements but chart has ${expected.length} for ${fMid.elements.element}.`);
          }
          for (const ep of expected) {
            if (!fMid.magicSquare.activeBodies.includes(ep.name)) {
              pushViolation("ELEMENTS_MSQ_DESYNC", beatId, `Elements beat missed natal ${ep.name} in Magic Square sync.`);
            }
          }
        }

        // Law 8: Strict Live vs Natal separation on Aspect Sky Jumps (zero false Magic Square lighting!)
        if (beat.sceneDirective?.aspectBeam) {
          const liveB = beat.sceneDirective.aspectBeam.fromBody;
          const natalB = beat.sceneDirective.aspectBeam.toNatalBody;
          if (liveB && natalB && liveB !== natalB && fMid.magicSquare.activeBodies.includes(liveB)) {
            pushViolation("MSQ_FALSE_LIVE_LIGHT", beatId, `Live transit ${liveB} falsely lit up Natal ${liveB} in Magic Square (actual natal target: ${natalB}).`);
          }
          if (fMid.magicSquare.activeSigns.length > 0) {
            pushViolation("MSQ_FALSE_SIGN_SPREAD", beatId, `Aspect beat set activeSigns=[${fMid.magicSquare.activeSigns}] on Magic Square, falsely lighting unrelated natal planets in that sign.`);
          }
        }

        // Law 9: Non-Vacuous Automatic Below-Horizon Rim Beacon Proof!
        // Independently project EVERY active live AND natal body (aspectBeam, elements, cusp, AND mentions)
        // through skyMatrix: if enuZ <= 0.02, a planet-colored rim beacon MUST exist with valid colorHex & glyph!
        const EPHEMERIS_3D_BODIES = new Set([
          "Sun", "Moon", "Mercury", "Venus", "Mars",
          "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
        ]);
        const isValidVec3 = (v) => Boolean(
          v && v.length >= 3 &&
          toFiniteNumberOrNull(v[0]) !== null &&
          toFiniteNumberOrNull(v[1]) !== null &&
          toFiniteNumberOrNull(v[2]) !== null
        );
        const birthEpochJdUtc = toFiniteNumberOrNull(natalChart?.timeState?.jdUtc);
        const resolveNatalInfo = (nb) => {
          if (!nb) return { lon: null, vec: null };
          const key = String(nb).trim().toLowerCase();
          const p = (natalChart?.placements || []).find((x) => String(x?.name || "").trim().toLowerCase() === key);
          if (key === "sun") return { lon: toFiniteNumberOrNull(natalChart?.sunSign?.eclLonDeg), vec: p?.j2000Vec || natalChart?.sunSign?.j2000Vec || null };
          if (key === "moon") return { lon: toFiniteNumberOrNull(natalChart?.moonSign?.eclLonDeg), vec: p?.j2000Vec || natalChart?.moonSign?.j2000Vec || null };
          if ((key === "rising" || key === "ascendant" || key === "asc") && !isNoon) {
            return { lon: toFiniteNumberOrNull(natalChart?.risingSign?.eclLonDeg), vec: natalChart?.risingSign?.j2000Vec || null };
          }
          if ((key === "mc" || key === "midheaven") && !isNoon) {
            return { lon: toFiniteNumberOrNull(natalChart?.mcSign?.eclLonDeg), vec: natalChart?.mcSign?.j2000Vec || null };
          }
          if ((key === "descendant" || key === "dsc") && !isNoon) {
            return { lon: toFiniteNumberOrNull(natalChart?.descendantSign?.eclLonDeg), vec: natalChart?.descendantSign?.j2000Vec || null };
          }
          if ((key === "ic" || key === "imum coeli" || key === "imumcoeli") && !isNoon) {
            return { lon: toFiniteNumberOrNull(natalChart?.icSign?.eclLonDeg), vec: natalChart?.icSign?.j2000Vec || null };
          }
          if (key === "north node" || key === "northnode" || key === "true node") {
            return { lon: toFiniteNumberOrNull(natalChart?.northNodeSign?.eclLonDeg), vec: natalChart?.northNodeSign?.j2000Vec || null };
          }
          if (key === "south node" || key === "southnode") {
            return { lon: toFiniteNumberOrNull(natalChart?.southNodeSign?.eclLonDeg), vec: natalChart?.southNodeSign?.j2000Vec || null };
          }
          return { lon: toFiniteNumberOrNull(p?.eclLonDeg), vec: p?.j2000Vec || null };
        };
        const activeBodiesToCheck = [
          ...(beat.sceneDirective?.aspectBeam ? [
            { name: beat.sceneDirective.aspectBeam.fromBody, role: "live", lonDeg: beat.sceneDirective.aspectBeam.fromLonDeg },
            { name: beat.sceneDirective.aspectBeam.toNatalBody, role: "natal", lonDeg: beat.sceneDirective.aspectBeam.toLonDeg },
          ] : []),
          ...(fMid.visualMode === "elements" ? fMid.elements.placements.map((ep) => ({ name: ep.name, role: "natal", lonDeg: ep.lonDeg })) : []),
          ...(fMid.visualMode === "cusp_gate" && fMid.mentions.cusp ? [{ name: fMid.mentions.cusp.body, role: "natal", lonDeg: fMid.mentions.cusp.eclLonDeg }] : []),
          ...fMid.mentions.liveBodies.map((lb) => ({ name: lb, role: "live", lonDeg: null })),
          ...fMid.mentions.natalBodies.map((nb) => ({ name: nb, role: "natal", lonDeg: resolveNatalInfo(nb).lon })),
        ];
        for (const item of activeBodiesToCheck) {
          if (!item.name) continue;
          const pObj = item.role === "live" ? skyState.planets.find((p) => p.name === item.name) : null;
          const natalInfo = item.role === "natal" ? resolveNatalInfo(item.name) : null;
          const lon = toFiniteNumberOrNull(item.lonDeg ?? pObj?.eclLonDeg ?? natalInfo?.lon);
          const jdRef = item.role === "natal" && birthEpochJdUtc !== null ? birthEpochJdUtc : skyState.jdUtc;
          let vec = item.role === "live"
            ? (isValidVec3(pObj?.j2000Vec) ? pObj.j2000Vec : null)
            : (isValidVec3(natalInfo?.vec) ? natalInfo.vec : null);
          if (!vec && EPHEMERIS_3D_BODIES.has(item.name)) {
            const dtSec = toFiniteNumberOrNull(computeDeltaTSec(jdRef)) ?? 69.2;
            const computed = computeBodyJ2000UnitVec(item.name, jdRef + dtSec / 86400.0);
            if (isValidVec3(computed)) vec = computed;
          }
          if (!vec) {
            if (lon === null) continue;
            vec = eclipticLonLatToJ2000Vec(lon, 0.0, jdRef, skyState.obliquityDeg);
          }
          const hz = projectJ2000ToLiveAltAz(vec, skyState.skyMatrix);
          const enuZ = hz && toFiniteNumberOrNull(hz.altDeg) !== null ? Math.sin((hz.altDeg * Math.PI) / 180) : 1.0;
          if (enuZ <= 0.02) {
            const rb = fMid.rimBeacons.find((x) => x.bodyName === item.name && x.role === item.role);
            if (!rb) {
              pushViolation("MISSING_RIM_BEACON", beatId, `Active ${item.role} ${item.name} is below horizon (enuZ=${enuZ.toFixed(3)}) with ZERO rim beacon!`);
            } else if (!rb.colorHex || !rb.glyph) {
              pushViolation("RIM_BEACON_MALFORMED", beatId, `Rim beacon for ${item.name} missing canonical colorHex or glyph.`);
            }
          }
        }

        // Law 10: Esoteric Tarot Plate renders non-static SVG across t=0.15..0.85 & valid clock readout
        const tarotEarly = renderEsotericTarotPlateHtml(fStart.esotericDiagram, { progressFrac: 0.15, isLightPaper });
        const tarotLate = renderEsotericTarotPlateHtml(fEnd.esotericDiagram, { progressFrac: 0.85, isLightPaper });
        if (!tarotEarly.includes("<svg") || !tarotEarly.includes("esoteric-tarot-plate")) {
          pushViolation("TAROT_PLATE_EMPTY", beatId, `Esoteric Tarot Plate failed to render SVG.`);
        }
        if (tarotEarly === tarotLate) {
          pushViolation("TAROT_PLATE_STATIC", beatId, `Esoteric Tarot Plate (${fMid.esotericDiagram.kind}) produced byte-identical static SVG at t=0.15 and t=0.85.`);
        }
        if (!fMid.clock?.dateLabel || !fMid.clock?.kicker) {
          pushViolation("CLOCK_EMPTY", beatId, `Chronometer Clock missing dateLabel or kicker.`);
        }

        // Law 11: Collect visual backing for Clause-to-Beat Coverage verification
        const backing = extractBeatVisualBacking(beat, fMid);
        stepBeatVisuals.push({
          beatId,
          anchorPhrase: String(beat.anchorPhrase || "").trim(),
          visualMode: fMid.visualMode,
          collarMode: beat?.collar?.mode || "",
          backing,
        });

        beatReports.push({
          chapter: lIdx + 1,
          step: sIdx + 1,
          beat: bIdx + 1,
          beatId,
          visualMode: fMid.visualMode,
          zoom: fMid.camera.zoom,
          rimLocked: Boolean(fMid.camera.rimLocked),
          compassVisible: fMid.compass.visible,
          rimBeaconCount: fMid.rimBeacons.length,
          magicSquareBodies: fMid.magicSquare.activeBodies,
          tarotKind: fMid.esotericDiagram.kind,
          clockLabel: fMid.clock.dateLabel,
        });

        prevBeat = beat;
      }

      // Law 12: Step Narration Clause-to-Beat Coverage (prevents frozen screens like m2s2 "slow outer planets"!)
      const fullNarration = String(step.narrationScript || "");
      if (fullNarration && stepBeatVisuals.length > 0) {
        const lowerNarr = fullNarration.toLowerCase();
        const anchors = stepBeatVisuals.map((sb, idx) => {
          if (idx === 0) return 0;
          const needle = sb.anchorPhrase.toLowerCase();
          const pos = needle ? lowerNarr.indexOf(needle) : -1;
          return pos >= 0 ? pos : -1;
        });
        for (let i = 0; i < stepBeatVisuals.length; i++) {
          const startPos = anchors[i] >= 0 ? anchors[i] : 0;
          let endPos = fullNarration.length;
          for (let j = i + 1; j < stepBeatVisuals.length; j++) {
            if (anchors[j] > startPos) {
              endPos = anchors[j];
              break;
            }
          }
          const span = fullNarration.slice(startPos, endPos);
          const { beatId, visualMode: sbVisualMode, collarMode: sbCollarMode, backing } = stepBeatVisuals[i];
          if (/\b(?:slow\s+)?outer\s+planets?\b/i.test(span)) {
            const hasOuter = ["Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"].some((p) => backing.planets.has(p));
            if (!hasOuter) {
              pushViolation(
                "CLAUSE_UNCOVERED_VISUAL",
                beatId,
                `Narration clause mentions "outer planets" while beat "${beatId}" shows zero outer planets (${[...backing.planets].join(", ") || "none"}).`
              );
            }
          }
          const hMatch = span.match(/\bHouse\s+(1[0-2]|[1-9])\b/i);
          if (hMatch) {
            const hNum = parseInt(hMatch[1], 10);
            if (isNoon) {
              pushViolation(
                "NOON_CHART_HOUSE_CLAIM",
                beatId,
                `Time-unknown (Noon) chart narration claims "House ${hNum}" on beat "${beatId}".`
              );
            } else if (step.clipId !== "personal_m7_1" && step.clipId !== "personal_m7_2") {
              const isHousesVisualBeat = sbVisualMode === "houses" || sbCollarMode === "houses_dial";
              if ((backing.houses.size > 0 || isHousesVisualBeat) && !backing.houses.has(hNum)) {
                pushViolation(
                  "CLAUSE_UNCOVERED_VISUAL",
                  beatId,
                  `Narration clause names House ${hNum} while beat "${beatId}" highlights houses [${[...backing.houses].join(", ") || "none"}].`
                );
              }
            }
          }
        }
      }
    }
  }

  return {
    passed: violations.length === 0,
    templateId,
    displayName,
    readingFor,
    totalChapters: course.lessons.length,
    totalSteps: course.stepCount,
    totalBeats: beatReports.length,
    violationCount: violations.length,
    violations,
    cuspsDetected: course.cusps || [],
    beatReports,
  };
}
