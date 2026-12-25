/**
 * Map of the Heavens — Module 5A Automated 5-Chart End-to-End Proof Matrix
 * ========================================================================
 * Deterministic end-to-end verification of ALL 5 Showcase Personas
 * (`rowan`, `elena`, `soren`, `maren`, `kenji`) through the unified engine stack:
 *   1. Ephemeris + 5-Tier Truth Engine (`astrology.js`, `ephemeris.js`, `truth-engine.js`)
 *      with real `heavens/data/sky_meta.json` (incl. Maren Southern-Hemisphere inversion
 *      & Kenji Noon-Chart honesty).
 *   2. Full 7-Chapter / 19-Step Guided Tour (`personal-guide-compiler.js`) +
 *      4-Level Server QA Gate (`heavens/server/guide-qa-gate.cjs` via `createRequire`).
 *   3. Daily Leda Reading Engine (`leda-personalization.js`).
 *   4. 6-Surface Reactive `HeavensStateBus` (`state-bus.js`) house recomputation
 *      (`10 -> 11 -> 1 -> 3 -> null`) & Law 3 Orion constellation separation.
 *   5. Brass Compass (`compass-engine.js`), Tropical Wedges (`sky-demo-layer.js`),
 *      Exterior Collar (`guided-instrument-collar.js`), & Shared Tarot Parity (`tarot-card-view.js`).
 *   6. Static runtime PII scan across `heavens/src/` and `heavens/index.html`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_BIRTH_PROFILE,
  SHOWCASE_PERSONAS,
  computeAscendantAndMc,
  computeBirthChart,
  computeDailyNatalBrief,
} from "../src/ephemeris/astrology.js";
import {
  evaluateCompassMeasurement,
  findIauConstellationForJ2000Vec,
  mod360,
  toFiniteNumberOrNull,
} from "../src/ephemeris/compass-engine.js";
import {
  computeSkyState,
  computeTimeState,
  raDecToAltAz,
} from "../src/ephemeris/ephemeris.js";
import {
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  enforceTruthVeto,
  reconcileTropicalAndIau,
} from "../src/ephemeris/truth-engine.js";
import { computeTropicalWedgeSpec } from "../src/render/sky-demo-layer.js";
import {
  COLLAR_BOTTOM_SAFE_ZONE_DEG,
  COLLAR_VIEWBOX_SIZE,
  avoidBottomWhisperZone,
  isAngleInBottomWhisperZone,
  renderExteriorInstrumentCollar,
} from "../src/ui/guided-instrument-collar.js";
import {
  LEDA_SESSION_MODES,
  buildDailyLedaLesson,
  isValidIsoTimestamp,
  validateGuidedLesson,
} from "../src/ui/leda-personalization.js";
import {
  PERSONAL_TOUR_MODE,
  buildPersonalizedChartAndAppTour,
} from "../src/ui/personal-guide-compiler.js";
import {
  SCENE_DIRECTIVE_SCHEMA_VERSION,
  selectBelowHorizonPlanet,
} from "../src/ui/scene-directive.js";
import {
  ACTION_TYPES,
  STATE_BUS_VERSION,
  SURFACE_NAMES,
  createHeavensStateBus,
} from "../src/ui/state-bus.js";
import {
  TAROT_CARD_THEME_PRESETS,
  TAROT_CARD_VERSION,
  renderTarotCardShellMarkup,
} from "../src/ui/tarot-card-view.js";

const require = createRequire(import.meta.url);
const { runFourLevelGuideQA } = require("../server/guide-qa-gate.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_DIR = path.resolve(__dirname, "..");

function loadCatalogsForTests() {
  const metaPath = path.join(HEAVENS_DIR, "data", "sky_meta.json");
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  const constellationByEntity = new Map();
  const constellationByCode = new Map();
  for (const c of meta.constellations || []) {
    if (c.entityIndex != null) constellationByEntity.set(c.entityIndex, c);
    if (c.iauCode) constellationByCode.set(String(c.iauCode).toLowerCase(), c);
  }
  const namedStarByIndex = new Map();
  for (const ns of meta.namedStars || []) {
    if (ns.starIndex != null) namedStarByIndex.set(ns.starIndex, ns);
  }
  return {
    meta,
    constellations: meta.constellations || [],
    boundaries: meta.boundaries || [],
    constellationByEntity,
    constellationByCode,
    namedStarByIndex,
  };
}

const CATALOGS = loadCatalogsForTests();
const PERSONA_ORDER = Object.freeze(["rowan", "elena", "soren", "maren", "kenji"]);
const FIXED_OBS_DATE = "2026-12-18";
const FIXED_OBS_ISO = "2026-12-18T21:00:00";
const FIXED_BUS_OBS_ISO = "2026-12-13T21:11:15-10:00";

const LEGACY_KYLE_PATTERNS = Object.freeze([
  /\bKyle\b/i,
  /1991-06-20/i,
  /June\s+20(?:th)?,?\s*1991/i,
  /Jun\s+20,?\s*1991/i,
  /\bWinchester\b/i,
]);

const ANGLE_NAMES = new Set(["Ascendant", "Descendant", "Midheaven", "IC"]);

function assertNoLegacyPii(obj, label) {
  const serialized = typeof obj === "string" ? obj : JSON.stringify(obj);
  for (const rx of LEGACY_KYLE_PATTERNS) {
    assert.strictEqual(
      rx.test(serialized),
      false,
      `${label} leaked legacy PII matching ${rx}`
    );
  }
}

function eclipticLonToHorizonAltAz(lamDeg, obliquityDeg, lstDeg, latDeg) {
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const lam = lamDeg * D2R;
  const eps = obliquityDeg * D2R;
  const raDeg = mod360(Math.atan2(Math.sin(lam) * Math.cos(eps), Math.cos(lam)) * R2D);
  const decDeg = Math.asin(Math.max(-1, Math.min(1, Math.sin(eps) * Math.sin(lam)))) * R2D;
  return raDecToAltAz(raDeg, decDeg, lstDeg, latDeg);
}

// =============================================================================
// 1. All 5 Personas Through Full 5-Tier Truth Engine + Ephemeris
// =============================================================================

test("Matrix 1: All 5 Showcase Personas verify through Ephemeris + 5-Tier Truth Engine (incl. Maren Southern Sky & Kenji Noon Chart)", () => {
  assert.strictEqual(DEFAULT_BIRTH_PROFILE.id, "rowan");
  assert.deepStrictEqual(Object.keys(SHOWCASE_PERSONAS), [...PERSONA_ORDER]);

  const expectedByPersona = {
    rowan: {
      sun: "Libra",
      moon: "Aquarius",
      rising: "Scorpio",
      mc: "Leo",
      houses: 12,
      elementSum: 12,
      hemisphere: "Northern",
      timeUnknown: false,
      risingIau: "Lib",
      sunIau: "Vir",
    },
    elena: {
      sun: "Aries",
      moon: "Aquarius",
      rising: "Libra",
      mc: "Cancer",
      houses: 12,
      elementSum: 12,
      hemisphere: "Northern",
      timeUnknown: false,
      tzOffsetStr: "-05:00", // 1992-03-28 America/New_York was EST (US DST began April 5, 1992)
    },
    soren: {
      sun: "Cancer",
      moon: "Taurus",
      rising: "Leo",
      mc: "Taurus",
      houses: 12,
      elementSum: 12,
      hemisphere: "Northern",
      timeUnknown: false,
    },
    maren: {
      sun: "Sagittarius",
      moon: "Virgo",
      rising: "Gemini",
      mc: "Aries",
      houses: 12,
      elementSum: 12,
      hemisphere: "Southern",
      timeUnknown: false,
    },
    kenji: {
      sun: "Aquarius",
      moon: "Taurus",
      rising: null,
      mc: null,
      houses: 0,
      elementSum: 10,
      hemisphere: "Northern",
      timeUnknown: true,
    },
  };

  for (const id of PERSONA_ORDER) {
    const profile = SHOWCASE_PERSONAS[id];
    const exp = expectedByPersona[id];

    const birthChart = computeBirthChart(profile, CATALOGS);
    const snap = computeVerifiedTruthSnapshot({
      birthProfile: profile,
      observationDate: FIXED_OBS_ISO,
      catalogs: CATALOGS,
    });

    assert.strictEqual(birthChart.timeUnknown, exp.timeUnknown, `${id}: birthChart.timeUnknown`);
    assert.strictEqual(snap.timeUnknown, exp.timeUnknown, `${id}: snap.timeUnknown`);
    assert.strictEqual(snap.observation.hemisphere, exp.hemisphere, `${id}: hemisphere`);

    assert.strictEqual(birthChart.sunSign.name, exp.sun, `${id}: Sun sign`);
    assert.strictEqual(birthChart.moonSign.name, exp.moon, `${id}: Moon sign`);
    assert.strictEqual(snap.natalByName.Sun.tropical.signName, exp.sun, `${id}: snap Sun sign`);
    assert.strictEqual(snap.natalByName.Moon.tropical.signName, exp.moon, `${id}: snap Moon sign`);

    assert.strictEqual(birthChart.houses.length, exp.houses, `${id}: house count`);
    const elemSum = Object.values(birthChart.elementTally).reduce((acc, n) => acc + n, 0);
    assert.strictEqual(elemSum, exp.elementSum, `${id}: elementTally sum`);

    // Verify all 10 live placements have finite horizontal Alt/Az, finite stereographic disc, and real IAU host via Law 3 winding
    assert.strictEqual(snap.livePlacements.length, 10, `${id}: 10 live bodies Sun..Pluto`);
    for (const lp of snap.livePlacements) {
      assert.ok(toFiniteNumberOrNull(lp.horizontal?.altDeg) !== null, `${id} live ${lp.name}: finite altDeg`);
      assert.ok(toFiniteNumberOrNull(lp.horizontal?.azDeg) !== null, `${id} live ${lp.name}: finite azDeg`);
      assert.ok(toFiniteNumberOrNull(lp.disc?.discU) !== null, `${id} live ${lp.name}: finite discU`);
      assert.ok(toFiniteNumberOrNull(lp.disc?.discV) !== null, `${id} live ${lp.name}: finite discV`);
      assert.ok(toFiniteNumberOrNull(lp.disc?.discR) !== null, `${id} live ${lp.name}: finite discR`);
      const iauDirect = findIauConstellationForJ2000Vec(lp.astronomical.j2000Vec, CATALOGS);
      assert.ok(iauDirect && iauDirect.iauCode, `${id} live ${lp.name}: real IAU boundary host`);
      assert.strictEqual(lp.astronomical.iauCode, iauDirect.iauCode, `${id} live ${lp.name}: truth-engine matches IAU boundary`);
    }

    assert.ok(snap.activeTransits.length > 0, `${id}: must compute active live-to-natal aspects`);
    for (const t of snap.activeTransits) {
      assert.strictEqual(t.measurement.mode, "astrological_aspect");
      assert.ok(toFiniteNumberOrNull(t.orbDeg) !== null);
    }

    if (id === "rowan") {
      // Rowan: Air/Water, Scorpio Rising, verified precession reconciliation where tropical != IAU host
      assert.match(profile.tagline, /Air/i);
      assert.match(profile.tagline, /Water/i);
      assert.strictEqual(snap.natalByName.Ascendant.tropical.signName, "Scorpio");
      assert.strictEqual(snap.natalByName.Ascendant.astronomical.iauCode, exp.risingIau);
      assert.strictEqual(snap.natalByName.Ascendant.precessionReconciliation.isOffset, true);
      assert.strictEqual(snap.natalByName.Sun.astronomical.iauCode, exp.sunIau);
      assert.strictEqual(snap.natalByName.Sun.precessionReconciliation.isOffset, true);
    }

    if (id === "elena") {
      // M1-T4 locked timezone offset
      assert.strictEqual(profile.tzOffsetStr, exp.tzOffsetStr);
    }

    if (id === "maren") {
      // Southern Hemisphere (Sydney, latDeg = -33.8688) sky inversion & azimuth proof
      assert.strictEqual(profile.latDeg, -33.8688);
      const ts = computeTimeState(profile.dateStr, profile.timeStr, profile.tzOffsetStr, profile.lonDeg);
      const angles = computeAscendantAndMc(ts.lstDeg, profile.latDeg, ts.obliquityDeg);

      const mcHz = eclipticLonToHorizonAltAz(angles.mcLonDeg, ts.obliquityDeg, ts.lstDeg, profile.latDeg);
      const mcAzNorm = mod360(mcHz.azDeg);
      assert.ok(
        mcAzNorm < 1.0 || mcAzNorm > 359.0,
        `Maren MC must culminate due North (az ≈ 0°/360°), got az=${mcAzNorm.toFixed(4)}°`
      );
      assert.ok(
        mcHz.altDeg > 40.0,
        `Maren MC must culminate high above northern horizon (alt > 40°), got alt=${mcHz.altDeg.toFixed(2)}°`
      );

      const ascHz = eclipticLonToHorizonAltAz(angles.ascendantLonDeg, ts.obliquityDeg, ts.lstDeg, profile.latDeg);
      const ascAzNorm = mod360(ascHz.azDeg);
      assert.ok(
        ascAzNorm > 0 && ascAzNorm < 180,
        `Maren Ascendant must rise in the East (0° < az < 180°), got az=${ascAzNorm.toFixed(4)}°`
      );
      assert.ok(
        Math.abs(ascHz.altDeg) < 0.05,
        `Maren Ascendant must sit on exact eastern horizon (|alt| < 0.05°), got alt=${ascHz.altDeg.toFixed(6)}°`
      );

      // Every natal planet yields a valid 30° tropical wedge
      for (const p of birthChart.placements) {
        const lon = toFiniteNumberOrNull(p.eclLonDeg);
        assert.ok(lon !== null, `Maren natal ${p.name} needs finite eclLonDeg`);
        const wedge = computeTropicalWedgeSpec(lon);
        assert.ok(wedge, `Maren natal ${p.name} must produce valid tropical wedge`);
        assert.strictEqual(wedge.spanDeg, 30);
        assert.strictEqual(wedge.endDeg - wedge.startDeg, 30);
        assert.strictEqual(wedge.signName, p.sign);
      }

      // Real below-horizon Rim Beacon verified for Southern Hemisphere sky
      const marenRim = selectBelowHorizonPlanet(snap);
      assert.ok(marenRim && marenRim.active === true, "Maren must have an active below-horizon Rim Beacon");
      assert.ok(marenRim.altDeg < 0, `Maren Rim Beacon altDeg must be < 0, got ${marenRim.altDeg}`);
      assert.ok(toFiniteNumberOrNull(marenRim.azimuthDeg) !== null);
      assert.strictEqual(marenRim.j2000Vec.length, 3);
      assert.ok(marenRim.j2000Vec.every((n) => toFiniteNumberOrNull(n) !== null));
    }

    if (exp.timeUnknown) {
      // Kenji Honest Noon Chart
      assert.strictEqual(birthChart.risingSign, null, "Kenji risingSign must be null");
      assert.strictEqual(birthChart.descendantSign, null, "Kenji descendantSign must be null");
      assert.strictEqual(birthChart.mcSign, null, "Kenji mcSign must be null");
      assert.strictEqual(birthChart.icSign, null, "Kenji icSign must be null");
      assert.strictEqual(birthChart.houses.length, 0, "Kenji houses must be empty");
      assert.strictEqual(snap.natalByName.Ascendant, undefined, "Kenji snap must not expose Ascendant");
      assert.strictEqual(snap.natalByName.Midheaven, undefined, "Kenji snap must not expose Midheaven");

      for (const p of birthChart.placements) {
        assert.strictEqual(p.house, null, `Kenji placement ${p.name}.house must be null`);
      }
      for (const a of birthChart.natalAspects) {
        assert.strictEqual(
          ANGLE_NAMES.has(a.bodyA) || ANGLE_NAMES.has(a.bodyB),
          false,
          `Kenji natalAspects must exclude angles (${a.bodyA} - ${a.bodyB})`
        );
      }
      for (const t of snap.activeTransits) {
        assert.strictEqual(
          ANGLE_NAMES.has(t.natalBody),
          false,
          `Kenji activeTransits must exclude angles (${t.liveBody} -> ${t.natalBody})`
        );
      }
    } else {
      assert.strictEqual(birthChart.risingSign.name, exp.rising, `${id}: Rising sign`);
      assert.strictEqual(birthChart.mcSign.name, exp.mc, `${id}: MC sign`);
      assert.strictEqual(snap.natalByName.Ascendant.tropical.signName, exp.rising, `${id}: snap Ascendant`);
      assert.strictEqual(snap.natalByName.Midheaven.tropical.signName, exp.mc, `${id}: snap Midheaven`);
      assert.strictEqual(snap.natalChart.houses.length, 12, `${id}: 12 Whole-Sign Houses`);
    }
  }
});

// =============================================================================
// 2. All 5 Personas Through Full 7-Chapter / 19-Step Guided Tour + 4-Level QA
// =============================================================================

test("Matrix 2: All 5 Showcase Personas pass 7-Chapter / 19-Step Guided Tour, SceneDirective VETO, Rim Beacon, RealDate & 4-Level Server QA Gate", () => {
  for (const id of PERSONA_ORDER) {
    const profile = SHOWCASE_PERSONAS[id];
    const birthYear = profile.dateStr.slice(0, 4);

    const tour = buildPersonalizedChartAndAppTour({
      displayName: profile.firstName,
      birthProfile: profile,
      nowDateStr: FIXED_OBS_DATE,
      catalogs: CATALOGS,
    });

    assert.strictEqual(tour.mode, PERSONAL_TOUR_MODE, `${id}: tour mode`);
    assert.strictEqual(tour.lessonCount, 7, `${id}: lessonCount === 7`);
    assert.strictEqual(tour.lessons.length, 7, `${id}: lessons.length === 7`);
    assert.strictEqual(tour.stepCount, 19, `${id}: stepCount === 19`);

    // 4-Level Server QA Gate MUST PASS
    const qa = runFourLevelGuideQA(tour);
    assert.strictEqual(
      qa.verdict,
      "PASS",
      `${id}: 4-Level QA Gate VETOED: ${JSON.stringify(qa.tiers.map((t) => ({ tier: t.tier, defects: t.defects })))}`
    );

    // Zero Kyle PII & zero raw birth year leaked anywhere in serialized tour manifest
    const serializedLessons = JSON.stringify(tour.lessons);
    assertNoLegacyPii(serializedLessons, `GuidedTour:${id}`);
    assert.strictEqual(
      serializedLessons.includes(birthYear),
      false,
      `${id}: raw birth year ${birthYear} leaked in serialized tour manifest`
    );

    let totalSteps = 0;
    let totalBeats = 0;
    const rimBeats = [];
    const realDateBeats = [];

    for (let lIdx = 0; lIdx < tour.lessons.length; lIdx++) {
      const lesson = tour.lessons[lIdx];
      const schema = validateGuidedLesson(lesson);
      assert.strictEqual(schema.valid, true, `${id} L${lIdx + 1} schema invalid: ${schema.errors.join("; ")}`);

      for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
        const step = lesson.steps[sIdx];
        totalSteps += 1;

        for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
          const beat = step.beats[bIdx];
          totalBeats += 1;

          // Every single beat carries valid SceneDirective with PASS receipt & 0 blocking defects
          const sd = beat.sceneDirective;
          assert.ok(sd, `${id} ${step.clipId} b${bIdx}: missing sceneDirective`);
          assert.strictEqual(sd.schemaVersion, SCENE_DIRECTIVE_SCHEMA_VERSION);
          assert.strictEqual(sd.vetoReceipt?.verdict, "PASS", `${id} ${step.clipId} b${bIdx}: vetoReceipt must PASS`);
          assert.strictEqual(
            sd.vetoReceipt?.blockingDefects?.length ?? -1,
            0,
            `${id} ${step.clipId} b${bIdx}: expected 0 blocking defects`
          );

          if (sd.demoRimBeacon && sd.demoRimBeacon.active === true) {
            rimBeats.push({ clipId: step.clipId, bIdx, beacon: sd.demoRimBeacon });
          }

          if (beat.realDate != null) {
            const rd = beat.realDate;
            assert.strictEqual(
              isValidIsoTimestamp(rd.iso),
              true,
              `${id} ${step.clipId} b${bIdx}: invalid realDate.iso (${rd.iso})`
            );
            assert.strictEqual(
              String(rd.natalSub || "").includes(birthYear),
              false,
              `${id} ${step.clipId} b${bIdx}: realDate.natalSub leaked birth year ${birthYear}`
            );
            assert.ok(
              toFiniteNumberOrNull(rd.aspectAngle) !== null,
              `${id} ${step.clipId} b${bIdx}: realDate.aspectAngle must be finite`
            );
            if (rd.aspectName !== "Retrograde") {
              realDateBeats.push({ clipId: step.clipId, bIdx, realDate: rd });
              assert.ok(
                toFiniteNumberOrNull(rd.orbDeg) !== null,
                `${id} ${step.clipId} b${bIdx}: aspect realDate.orbDeg must be finite`
              );
              assert.ok(
                toFiniteNumberOrNull(rd.natalLon) !== null,
                `${id} ${step.clipId} b${bIdx}: aspect realDate.natalLon must be finite`
              );
              assert.ok(
                typeof rd.natalSub === "string" && rd.natalSub.startsWith("Birth Sky"),
                `${id} ${step.clipId} b${bIdx}: aspect realDate.natalSub must start with "Birth Sky" (got "${rd.natalSub}")`
              );
            }
          }

          if (id === "kenji") {
            assert.strictEqual(sd.spotlight?.activeHouse ?? null, null, `kenji ${step.clipId} b${bIdx}: activeHouse must be null`);
            assert.notStrictEqual(beat.collar?.mode, "houses_dial", `kenji ${step.clipId} b${bIdx}: houses_dial forbidden`);
          }
        }
      }
    }

    assert.strictEqual(totalSteps, 19, `${id}: counted 19 steps`);
    assert.ok(totalBeats >= 38, `${id}: expected rich multi-beat choreography`);

    // Below-Horizon Rim Beacon beat proof
    assert.ok(rimBeats.length >= 1, `${id}: must include a verified Below-Horizon Rim Beacon beat`);
    for (const { clipId, beacon } of rimBeats) {
      assert.strictEqual(beacon.active, true);
      assert.ok(toFiniteNumberOrNull(beacon.altDeg) !== null && beacon.altDeg < 0, `${id} ${clipId}: rim beacon altDeg < 0`);
      const az = toFiniteNumberOrNull(beacon.azimuthDeg);
      assert.ok(az !== null && az >= 0 && az < 360, `${id} ${clipId}: rim beacon azimuthDeg in [0, 360)`);
      assert.ok(
        Array.isArray(beacon.j2000Vec) &&
          beacon.j2000Vec.length === 3 &&
          beacon.j2000Vec.every((n) => toFiniteNumberOrNull(n) !== null),
        `${id} ${clipId}: rim beacon j2000Vec must be 3 finite numbers`
      );
    }

    // In-frame Compass aspect realDate beats proof (Moon Return + all 5 major aspects)
    assert.ok(
      realDateBeats.length >= 6,
      `${id}: expected >= 6 verified aspect realDate beats (Moon Return + 5 major aspects), got ${realDateBeats.length}`
    );
    const aspectNamesCovered = new Set(realDateBeats.map((x) => x.realDate.aspectName));
    for (const majorAspect of ["Conjunction", "Sextile", "Square", "Trine", "Opposition"]) {
      assert.ok(
        aspectNamesCovered.has(majorAspect),
        `${id}: Guided Tour must verify realDate Compass beat for ${majorAspect}`
      );
    }

    // Kenji: zero Rising/House assertions across all 19 steps and captions via Tier 4/5 Truth Auditor
    if (id === "kenji") {
      const kenjiTruth = computeVerifiedTruthSnapshot({
        birthProfile: profile,
        observationDate: FIXED_OBS_ISO,
        catalogs: CATALOGS,
      });
      const kenjiCopyClaims = [];
      for (const lesson of tour.lessons) {
        for (const step of lesson.steps) {
          kenjiCopyClaims.push({
            kind: "copy",
            text: `${step.title} ${step.caption} ${step.narrationScript}`,
            caption: step.caption,
            narrationScript: step.narrationScript,
          });
          for (const beat of step.beats) {
            kenjiCopyClaims.push({
              kind: "copy",
              text: `${beat.chalk || ""} ${beat.formula || ""}`,
            });
          }
        }
      }
      const kenjiVeto = enforceTruthVeto(auditTruthClaims(kenjiCopyClaims, kenjiTruth));
      assert.strictEqual(
        kenjiVeto.verdict,
        "PASS",
        `Kenji Guided Tour leaked Rising/House assertion: ${JSON.stringify(kenjiVeto.blockingDefects)}`
      );
    }
  }
});

// =============================================================================
// 3. All 5 Personas Through Daily Leda Reading Engine (`leda-personalization.js`)
// =============================================================================

test("Matrix 3: All 5 Showcase Personas compile verified Daily Leda Readings with SceneDirective PASS, caption parity & Kenji Noon-Chart honesty", () => {
  for (const id of PERSONA_ORDER) {
    const profile = SHOWCASE_PERSONAS[id];
    const natalChart = computeBirthChart(profile, CATALOGS);
    const ts = computeTimeState(FIXED_OBS_DATE, "21:00:00", profile.tzOffsetStr, profile.lonDeg);
    const skyState = computeSkyState(
      {
        latDeg: profile.latDeg,
        lonDeg: profile.lonDeg,
        jdUtc: ts.jdUtc,
        tzOffsetStr: profile.tzOffsetStr,
        skipStarCounts: true,
      },
      CATALOGS
    );
    const dailyBrief = computeDailyNatalBrief(skyState, natalChart, CATALOGS);

    const daily = buildDailyLedaLesson({
      birthProfile: profile,
      natalChart,
      dailyBrief,
      nowDateStr: FIXED_OBS_DATE,
      displayName: profile.firstName,
      catalogs: CATALOGS,
    });

    assert.strictEqual(daily.mode, LEDA_SESSION_MODES.DAILY_LEDA);
    assert.strictEqual(daily.steps.length, 4, `${id}: Daily Leda must have 4 steps`);
    assert.strictEqual(daily.timeUnknown, Boolean(profile.timeUnknown));

    const validation = validateGuidedLesson(daily);
    assert.strictEqual(validation.valid, true, `${id}: Daily Leda invalid: ${validation.errors.join("; ")}`);
    assert.strictEqual(validation.errors.length, 0);

    assertNoLegacyPii(daily, `DailyLeda:${id}`);
    assert.strictEqual(
      JSON.stringify(daily).includes(profile.dateStr),
      false,
      `${id}: raw ISO birth date ${profile.dateStr} leaked in Daily Leda`
    );

    for (let sIdx = 0; sIdx < daily.steps.length; sIdx++) {
      const step = daily.steps[sIdx];
      assert.strictEqual(
        step.narrationScript,
        step.caption,
        `${id}: Daily Leda step ${sIdx} narrationScript must equal caption`
      );
      for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
        const beat = step.beats[bIdx];
        const sd = beat.sceneDirective;
        assert.ok(sd, `${id} Daily step ${sIdx} b${bIdx}: missing sceneDirective`);
        assert.strictEqual(sd.vetoReceipt?.verdict, "PASS");
        assert.strictEqual(sd.vetoReceipt?.blockingDefects?.length ?? -1, 0);

        if (id === "kenji") {
          assert.strictEqual(sd.spotlight?.activeHouse ?? null, null, `kenji Daily step ${sIdx} b${bIdx}: activeHouse must be null`);
          assert.notStrictEqual(beat.collar?.mode, "houses_dial", `kenji Daily step ${sIdx} b${bIdx}: houses_dial forbidden`);
        }
      }
    }

    if (id === "kenji") {
      assert.match(daily.steps[0].narrationScript, /Noon chart/i, "Kenji Daily Leda must declare honest Noon chart");
      const kenjiTruth = computeVerifiedTruthSnapshot({
        birthProfile: profile,
        observationDate: FIXED_OBS_ISO,
        catalogs: CATALOGS,
      });
      const claims = daily.steps.map((step) => ({
        kind: "copy",
        text: `${step.title} ${step.caption}`,
        caption: step.caption,
        narrationScript: step.narrationScript,
      }));
      const veto = enforceTruthVeto(auditTruthClaims(claims, kenjiTruth));
      assert.strictEqual(
        veto.verdict,
        "PASS",
        `Kenji Daily Leda leaked Rising/House assertion: ${JSON.stringify(veto.blockingDefects)}`
      );
    }
  }
});

// =============================================================================
// 4. 6-Surface Reactive `HeavensStateBus` — House Sequence & Law 3 Orion Check
// =============================================================================

test("Matrix 4: 6-Surface HeavensStateBus recomputes Jupiter (Leo) houses 10->11->1->3->null across all 5 personas and enforces Law 3 on Orion (entityIndex 60)", () => {
  assert.strictEqual(STATE_BUS_VERSION, "heavens.state-bus.v1");
  assert.strictEqual(SURFACE_NAMES.length, 6);

  const bus = createHeavensStateBus();

  // Honest sync contract: with zero registered surface subscribers, allSurfacesSynced MUST be false!
  assert.strictEqual(
    bus.getSyncedStateSnapshot().allSurfacesSynced,
    false,
    "stateBus must report allSurfacesSynced === false when zero surface subscribers are registered"
  );

  // Register real subscribers on all 6 canonical surfaces so sync status reflects real fan-out execution
  const surfaceDeliveries = Object.fromEntries(SURFACE_NAMES.map((name) => [name, 0]));
  const unsubSurfaces = SURFACE_NAMES.map((name) =>
    bus.subscribeSurface(name, () => {
      surfaceDeliveries[name] += 1;
    })
  );

  // Select Rowan first and target Jupiter in Leo (146.2°)
  const rowanTruth = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_BUS_OBS_ISO,
    catalogs: CATALOGS,
  });
  bus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
    personaId: "rowan",
    profile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_BUS_OBS_ISO,
    truthSnapshot: rowanTruth,
  });
  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "planet",
      id: "Jupiter",
      name: "Jupiter",
      entityIndex: 105,
      signName: "Leo",
      degInSign: 26.2,
      eclLonDeg: 146.2,
      isRetrograde: true,
      isAstrological: true,
      houseNum: 10,
    },
    activeWedges: [
      { signIndex: 4, signName: "Leo", startLonDeg: 120, endLonDeg: 150, markerLonDeg: 146.2 },
    ],
  });

  // Switch cleanly across all 5 personas -> exact Whole-Sign House sequence 10 -> 11 -> 1 -> 3 -> null
  const expectedHouseSequence = [
    ["rowan", 10],
    ["elena", 11],
    ["soren", 1],
    ["maren", 3],
    ["kenji", null],
  ];

  for (const [personaId, expectedHouse] of expectedHouseSequence) {
    const profile = SHOWCASE_PERSONAS[personaId];
    const truth = computeVerifiedTruthSnapshot({
      birthProfile: profile,
      observationDate: FIXED_BUS_OBS_ISO,
      catalogs: CATALOGS,
    });

    bus.dispatch(ACTION_TYPES.SELECT_PERSONA, {
      personaId,
      profile,
      observationDate: FIXED_BUS_OBS_ISO,
      truthSnapshot: truth,
    });

    const snap = bus.getSyncedStateSnapshot();
    assert.strictEqual(snap.allSurfacesSynced, true, `${personaId}: allSurfacesSynced must be true`);
    for (const surface of SURFACE_NAMES) {
      assert.strictEqual(
        snap.surfaces[surface].syncedRevision,
        snap.revision,
        `${personaId}: surface ${surface} syncedRevision must match bus revision`
      );
    }
    assert.strictEqual(snap.activePersonaId, personaId);
    assert.strictEqual(
      snap.selectedTarget.houseNum,
      expectedHouse,
      `${personaId}: Jupiter (Leo) selectedTarget.houseNum expected ${expectedHouse}`
    );
    assert.strictEqual(
      snap.surfaces.outerCollar.activeHouse,
      expectedHouse,
      `${personaId}: Jupiter (Leo) outerCollar.activeHouse expected ${expectedHouse}`
    );
    assert.ok(
      snap.truthMeta.topTransit && typeof snap.truthMeta.topTransit.transitBody === "string" && snap.truthMeta.topTransit.transitBody.length > 0,
      `${personaId}: truthMeta.topTransit.transitBody must be non-null`
    );
    assert.strictEqual(snap.truthMeta.topTransit.transitBody, truth.activeTransits[0].liveBody);
    assertNoLegacyPii(snap, `StateBus:${personaId}`);
  }

  // Kenji Noon-Chart guard rejects fabricated house injection
  bus.markSurfaceSynced("outerCollar", { activeHouse: 4 });
  assert.strictEqual(bus.getSyncedStateSnapshot().surfaces.outerCollar.activeHouse, null);

  // Law 3: Select Orion (verified entityIndex: 60 from sky_meta.json)
  const orionMeta = CATALOGS.constellationByCode.get("ori");
  assert.ok(orionMeta, "sky_meta.json must contain Orion (Ori)");
  assert.strictEqual(orionMeta.entityIndex, 60, "Orion entityIndex in sky_meta.json must be 60");

  bus.dispatch(ACTION_TYPES.SELECT_TARGET, {
    selectedTarget: {
      kind: "constellation",
      id: orionMeta.iauCode,
      name: orionMeta.name,
      entityIndex: orionMeta.entityIndex,
      iauCode: orionMeta.iauCode,
      // Attempt to leak astrological metadata — Law 3 MUST strip it!
      signName: "Gemini",
      eclLonDeg: 85.0,
      houseNum: 7,
    },
    activeWedges: [],
  });

  const orionSnap = bus.getSyncedStateSnapshot();
  assert.strictEqual(orionSnap.allSurfacesSynced, true);
  assert.strictEqual(orionSnap.selectedTarget.entityIndex, 60);
  assert.strictEqual(orionSnap.selectedTarget.isAstrological, false, "Law 3: Orion isAstrological must be false");
  assert.strictEqual(orionSnap.selectedTarget.eclLonDeg, null, "Law 3: Orion eclLonDeg must be null");
  assert.strictEqual(orionSnap.selectedTarget.signName, null, "Law 3: Orion signName must be null");
  assert.strictEqual(orionSnap.surfaces.outerCollar.activeSign, null, "Law 3: outerCollar.activeSign must be null");
  assert.strictEqual(orionSnap.surfaces.outerCollar.activeHouse, null, "Law 3: outerCollar.activeHouse must be null");
  assert.strictEqual(orionSnap.surfaces.focusPin.visible, false, "Law 3: focusPin.visible must be false");
  assert.strictEqual(orionSnap.surfaces.focusPin.label, "", "Law 3: focusPin.label must be empty string");
  for (const name of SURFACE_NAMES) {
    assert.ok(surfaceDeliveries[name] >= 6, `Surface subscriber ${name} must have executed across all dispatches`);
  }
  for (const unsub of unsubSurfaces) unsub();
});

// =============================================================================
// 5. Brass Compass, Tropical Wedges, Exterior Collar, & Shared Tarot Parity
// =============================================================================

test("Matrix 5: Brass Compass (Law 3), Tropical Scorpio 214° Precession Wedge, Exterior Collar Safe Zone & Shared Tarot Card Parity", () => {
  // --- A. Brass Compass: Hercules <-> Sextans (Canonical Vector A, Astronomy Domain) ---
  const herc = CATALOGS.constellationByCode.get("her");
  const sex = CATALOGS.constellationByCode.get("sex");
  assert.ok(herc && sex, "sky_meta.json must contain Hercules and Sextans");

  const skyState = computeSkyState(
    {
      latDeg: SHOWCASE_PERSONAS.rowan.latDeg,
      lonDeg: SHOWCASE_PERSONAS.rowan.lonDeg,
      dateStr: FIXED_OBS_DATE,
      timeStr: "21:00:00",
      tzOffsetStr: SHOWCASE_PERSONAS.rowan.tzOffsetStr,
      skipStarCounts: true,
    },
    CATALOGS
  );

  const ptHerc = {
    kind: "constellation",
    label: herc.name,
    entityIndex: herc.entityIndex,
    vec: herc.centroidJ2000,
    eclLonDeg: null,
    hostConIauCode: herc.iauCode,
    hostConName: herc.name,
  };
  const ptSex = {
    kind: "constellation",
    label: sex.name,
    entityIndex: sex.entityIndex,
    vec: sex.centroidJ2000,
    eclLonDeg: null,
    hostConIauCode: sex.iauCode,
    hostConName: sex.name,
  };

  const conMeas = evaluateCompassMeasurement(ptHerc, ptSex, {
    skyMatrix: skyState.skyMatrix,
    catalogs: CATALOGS,
  });
  assert.strictEqual(conMeas.mode, "constellation_pair");
  assert.ok(
    Math.abs(conMeas.sepDeg - 102.874) < 0.05,
    `Hercules <-> Sextans sepDeg must be ≈ 102.87°, got ${conMeas.sepDeg}`
  );
  assert.strictEqual(conMeas.eclDelta, null, "Law 3: constellation pair eclDelta must be null");
  assert.strictEqual(conMeas.aspectMatch, null, "Law 3: constellation pair aspectMatch must be null");
  assert.strictEqual(conMeas.nearestAspect, null);
  assert.strictEqual(conMeas.nearestGap, null);

  // --- B. Brass Compass: Real Live Planet <-> Natal Placement Aspect (Astrology Domain) ---
  const rowanTruth = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: FIXED_OBS_ISO,
    catalogs: CATALOGS,
    majorOnly: true,
  });
  const topTransit = rowanTruth.activeTransits[0];
  assert.ok(topTransit, "Rowan must have an active major transit");
  const liveRec = rowanTruth.liveByName[topTransit.liveBody];
  const natalRec = rowanTruth.natalByName[topTransit.natalBody];

  const ptLive = {
    kind: "planet",
    label: `Live ${topTransit.liveBody}`,
    bodyName: topTransit.liveBody,
    entityIndex: liveRec.entityIndex,
    vec: liveRec.astronomical.j2000Vec,
    eclLonDeg: liveRec.tropical.eclLonDeg,
  };
  const ptNatal = {
    kind: "natal",
    isNatal: true,
    label: `Natal ${topTransit.natalBody}`,
    bodyName: topTransit.natalBody,
    vec: natalRec.astronomical.j2000Vec,
    eclLonDeg: natalRec.tropical.eclLonDeg,
  };

  const planetNatalMeas = evaluateCompassMeasurement(ptLive, ptNatal, {
    skyMatrix: skyState.skyMatrix,
    catalogs: CATALOGS,
  });
  assert.strictEqual(planetNatalMeas.mode, "astrological_aspect");
  assert.ok(toFiniteNumberOrNull(planetNatalMeas.eclDelta) !== null, "Planetary aspect must compute finite eclDelta");
  assert.strictEqual(planetNatalMeas.aspectMatch?.name, topTransit.aspectName);

  // Verify bus domain routing for both astronomy & astrology compass states
  const bus = createHeavensStateBus({
    activeProfile: SHOWCASE_PERSONAS.rowan,
    activePersonaId: "rowan",
    observationDate: FIXED_OBS_ISO,
    truthSnapshot: rowanTruth,
  });
  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, { active: true, anchorA: ptHerc, anchorB: ptSex, measurement: conMeas });
  assert.strictEqual(bus.getSyncedStateSnapshot().surfaces.brassCompass.domain, "astronomy");

  bus.dispatch(ACTION_TYPES.UPDATE_COMPASS, { active: true, anchorA: ptLive, anchorB: ptNatal, measurement: planetNatalMeas });
  assert.strictEqual(bus.getSyncedStateSnapshot().surfaces.brassCompass.domain, "astrology");

  // --- C. Tropical Scorpio (214°) Exact [210°, 240°] Wedge vs True IAU Virgo (Precession Honesty) ---
  const scoWedge = computeTropicalWedgeSpec(214);
  assert.deepStrictEqual(scoWedge, {
    signIndex: 7,
    signName: "Scorpio",
    startDeg: 210,
    endDeg: 240,
    spanDeg: 30,
    degInSign: 4,
  });
  // Law 2 null guard
  assert.strictEqual(computeTropicalWedgeSpec(null), null);
  assert.strictEqual(computeTropicalWedgeSpec(""), null);
  assert.strictEqual(computeTropicalWedgeSpec(false), null);

  const scoRec = reconcileTropicalAndIau({
    eclLonDeg: 214,
    jdUtc: rowanTruth.observation.jdUtc,
    catalogs: CATALOGS,
  });
  assert.strictEqual(scoRec.tropical.signName, "Scorpio");
  assert.strictEqual(scoRec.tropical.startDeg, 210);
  assert.strictEqual(scoRec.tropical.endDeg, 240);
  assert.strictEqual(scoRec.astronomical.iauCode, "Vir");
  assert.strictEqual(scoRec.astronomical.iauName, "Virgo");
  assert.strictEqual(scoRec.precessionReconciliation.isOffset, true);

  // --- D. Exterior Instrument Collar Bottom Whisper Safe Zone & SVG Render ---
  assert.deepStrictEqual(COLLAR_BOTTOM_SAFE_ZONE_DEG, { min: 140, max: 220 });
  assert.strictEqual(COLLAR_VIEWBOX_SIZE, 600);
  for (let deg = 140; deg <= 220; deg += 5) {
    assert.strictEqual(isAngleInBottomWhisperZone(deg), true, `${deg}° must be inside bottom whisper zone`);
    const deflected = avoidBottomWhisperZone(deg);
    assert.strictEqual(
      isAngleInBottomWhisperZone(deflected),
      false,
      `avoidBottomWhisperZone(${deg}) returned ${deflected} which is still in whisper zone`
    );
  }
  const collarDarkSvg = renderExteriorInstrumentCollar({
    mode: "dual_layer",
    showZodiacWheelDivisions: true,
    presetId: "ASA_SMITH_1850",
  });
  const collarSunSvg = renderExteriorInstrumentCollar({
    mode: "houses_dial",
    activeHouse: 10,
    risingSign: "Scorpio",
    presetId: "ARCHIVAL_SUN",
  });
  for (const [label, svg] of [
    ["ASA_SMITH_1850 dual_layer", collarDarkSvg],
    ["ARCHIVAL_SUN houses_dial", collarSunSvg],
  ]) {
    assert.ok(svg.includes("<svg") && svg.includes('viewBox="0 0 600 600"'), `${label}: valid 600x600 SVG`);
    assert.strictEqual(/\bNaN\b/.test(svg), false, `${label}: SVG must contain zero NaN coordinates`);
  }

  // --- E. Shared Tarot Card Parity (`intro` <-> `in_app`, incl. `ARCHIVAL_SUN`) ---
  assert.strictEqual(TAROT_CARD_VERSION, "heavens.tarot-card.v1");
  const archivalSunPreset = TAROT_CARD_THEME_PRESETS.find((p) => p.presetId === "ARCHIVAL_SUN");
  assert.ok(archivalSunPreset, "TAROT_CARD_THEME_PRESETS must include ARCHIVAL_SUN");

  for (const presetId of ["ASA_SMITH_1850", "ARCHIVAL_SUN"]) {
    const introHtml = renderTarotCardShellMarkup({ surface: "intro", presetId, mode: "local" });
    const inAppHtml = renderTarotCardShellMarkup({ surface: "in_app", presetId, mode: "local" });
    assert.ok(introHtml.includes(">See Your Sky<"), `${presetId}: intro CTA`);
    assert.ok(inAppHtml.includes(">Return to Explorer<"), `${presetId}: in_app CTA`);

    const normalizedInApp = inAppHtml
      .replace('data-tarot-surface="in_app"', 'data-tarot-surface="intro"')
      .replace(">Return to Explorer<", ">See Your Sky<");
    assert.strictEqual(
      normalizedInApp,
      introHtml,
      `${presetId}: Front-Page intro and In-App Tarot card shells must have 100% identical structure`
    );
    assert.ok(
      introHtml.includes(`class="theme-swatch-btn is-active"`) && introHtml.includes(`data-quick-preset="${presetId}"`),
      `${presetId}: active preset button rendered`
    );
  }
});

// =============================================================================
// 6. Static Runtime Source PII Scan (`heavens/src/` & `heavens/index.html`)
// =============================================================================

function collectRuntimeFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRuntimeFiles(full, out);
    } else if (/\.(js|mjs|css)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripCommentsPreservingLines(src, isHtml = false) {
  if (isHtml) {
    return src.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));
  }
  // Remove block comments while preserving line numbers, then strip // comments outside regex/string literals safely
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  return out
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//")) return "";
      return line;
    })
    .join("\n");
}

test("Matrix 6: Zero legacy Kyle PII across all runtime files in heavens/src/ and heavens/index.html (and guided-tour-data.js stays deleted)", () => {
  // Confirm deleted legacy tour file stays absent
  assert.strictEqual(
    fs.existsSync(path.join(HEAVENS_DIR, "src", "ui", "guided-tour-data.js")),
    false,
    "Legacy heavens/src/ui/guided-tour-data.js must stay deleted"
  );

  const files = [
    ...collectRuntimeFiles(path.join(HEAVENS_DIR, "src")),
    path.join(HEAVENS_DIR, "index.html"),
  ];
  assert.ok(files.length > 10, "Expected to scan all runtime files under heavens/src/ and heavens/index.html");

  const PII_BLOCKER_FILES = new Set([
    path.join(HEAVENS_DIR, "src", "ephemeris", "truth-engine.js"),
    path.join(HEAVENS_DIR, "src", "ui", "scene-directive.js"),
  ]);
  const CITY_TABLE_FILES = new Set([
    path.join(HEAVENS_DIR, "src", "data", "world-cities.js"),
    path.join(HEAVENS_DIR, "src", "ephemeris", "astrology.js"),
    path.join(HEAVENS_DIR, "src", "app.js"),
  ]);

  const kyleRegex = /\bKyle\b|1991-06-20|June\s+20(?:th)?,?\s*1991|Jun\s+20,?\s*1991/i;
  const winchesterRegex = /\bWinchester\b/i;

  const violations = [];

  for (const filePath of files) {
    const rel = path.relative(HEAVENS_DIR, filePath).replace(/\\/g, "/");
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripCommentsPreservingLines(raw, filePath.endsWith(".html"));
    const lines = stripped.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;

      if (kyleRegex.test(line)) {
        // Only intentional PII-blocker regex/guard lines in truth-engine.js & scene-directive.js are permitted
        const isAllowedPiiGuard =
          PII_BLOCKER_FILES.has(filePath) &&
          (/\/[^/]*(kyle|1991-06-20|June|Jun)[^/]*\/i/i.test(line) || /LEGACY_PII_PATTERNS|HARD_PII_PATTERNS/.test(line));
        if (!isAllowedPiiGuard) {
          violations.push(`${rel}:${i + 1} [KYLE_PII] ${line.trim()}`);
        }
      }

      if (winchesterRegex.test(line)) {
        const isAllowedPiiGuard =
          PII_BLOCKER_FILES.has(filePath) && /\/[^/]*Winchester[^/]*\/i/i.test(line);
        const isAllowedCityEntry =
          CITY_TABLE_FILES.has(filePath) &&
          (rel === "src/data/world-cities.js" ||
            /id:\s*["']winchester-va["']/i.test(line) ||
            /PRESET_LOCATIONS|KNOWN_LOCATIONS/.test(line));
        if (!isAllowedPiiGuard && !isAllowedCityEntry) {
          violations.push(`${rel}:${i + 1} [WINCHESTER_PII] ${line.trim()}`);
        }
      }
    }
  }

  assert.deepStrictEqual(
    violations,
    [],
    `Found unexpected legacy PII in runtime source:\n${violations.join("\n")}`
  );
});
