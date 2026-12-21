import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SHOWCASE_PERSONAS,
  buildRetrogradeJ2000Loop,
  computeBirthChart,
  computeDailyNatalBrief,
} from "../src/ephemeris/astrology.js";
import { computeSkyState } from "../src/ephemeris/ephemeris.js";
import {
  auditTruthClaims,
  computeVerifiedTruthSnapshot,
  enforceTruthVeto,
  reconcileTropicalAndIau,
} from "../src/ephemeris/truth-engine.js";
import {
  LEDA_SESSION_MODES,
  buildDailyLedaLesson,
  createPersonalizedLedaAdapter,
  validateGuidedLesson,
} from "../src/ui/leda-personalization.js";
import { buildPersonalizedChartAndAppTour } from "../src/ui/personal-guide-compiler.js";
import {
  SCENE_DIRECTIVE_SCHEMA_VERSION,
  buildSceneDirectiveBeat,
  compileVerifiedBeatScript,
  resolveInFrameObservationTimestamp,
  selectBelowHorizonPlanet,
  verifyLessonDirectives,
} from "../src/ui/scene-directive.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");
const meta = JSON.parse(fs.readFileSync(path.join(dataDir, "sky_meta.json"), "utf8"));
const catalogs = {
  meta,
  constellationByEntity: new Map(meta.constellations.map((c) => [c.entityIndex, c])),
  constellationByCode: new Map(meta.constellations.map((c) => [c.iauCode.toLowerCase(), c])),
  namedStarByIndex: new Map(meta.namedStars.map((ns) => [ns.starIndex, ns])),
};

const SHOWCASE_KEYS = ["rowan", "elena", "soren", "maren", "kenji"];
const NOW_DATE_STR = "2026-12-18";

const LEGACY_KYLE_PATTERNS = [
  /\bKyle\b/i,
  /1991-06-20/i,
  /June\s+20(?:th)?,?\s*1991/i,
  /Jun\s+20,?\s*1991/i,
  /\bWinchester\b/i,
];

function assertZeroKylePii(obj, label) {
  const s = JSON.stringify(obj);
  for (const rx of LEGACY_KYLE_PATTERNS) {
    assert.equal(rx.test(s), false, `${label} leaked legacy PII matching ${rx}`);
  }
}

// ---------------------------------------------------------------------------
// 1. All 5 Showcase Personas through Personalized Tour & Daily Leda
// ---------------------------------------------------------------------------

test("All 5 Showcase Personas compile verified SceneDirectives across Personalized Tour & Daily Leda with zero Kyle PII", () => {
  for (const key of SHOWCASE_KEYS) {
    const profile = SHOWCASE_PERSONAS[key];
    const birthYear = profile.dateStr.slice(0, 4);

    // A. Full 7-Chapter / 19-Step Personalized Tour
    const tour = buildPersonalizedChartAndAppTour({
      displayName: profile.firstName,
      birthProfile: profile,
      nowDateStr: NOW_DATE_STR,
      catalogs,
    });

    assert.equal(tour.lessonCount, 7, `${key}: expected 7 lessons`);
    assert.equal(tour.stepCount, 19, `${key}: expected 19 steps`);
    assertZeroKylePii(tour.lessons, `PersonalizedTour:${key}`);
    assert.equal(
      JSON.stringify(tour.lessons).includes(birthYear),
      false,
      `${key}: raw birth year ${birthYear} leaked into personalized tour lessons`
    );

    // Every beat carries valid sceneDirective with vetoReceipt.verdict === "PASS"
    for (let lIdx = 0; lIdx < tour.lessons.length; lIdx++) {
      const lesson = tour.lessons[lIdx];
      assert.equal(validateGuidedLesson(lesson).valid, true, `${key} L${lIdx + 1} schema invalid`);
      for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
        const step = lesson.steps[sIdx];
        for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
          const sd = step.beats[bIdx].sceneDirective;
          assert.ok(sd, `${key} ${step.clipId} b${bIdx} missing sceneDirective`);
          assert.equal(sd.schemaVersion, SCENE_DIRECTIVE_SCHEMA_VERSION);
          assert.equal(sd.vetoReceipt?.verdict, "PASS");
          if (bIdx === 0) {
            assert.equal(
              sd.checkpoint,
              sIdx === 0 ? "chapter" : "step",
              `${key} ${step.clipId} b0 checkpoint mismatch`
            );
          }
          // Zero null tropical wedges
          assert.ok(Array.isArray(sd.tropicalWedges));
          for (const w of sd.tropicalWedges) {
            assert.ok(w && w.spanDeg === 30 && Number.isFinite(w.startDeg));
          }
        }
      }
    }

    // Ch I Step 1 (Two Layers): Gold Birth Spots + Tonight's Blue Live Planets + dimmed stars + active alignment beam
    const m1s1 = tour.lessons[0].steps[0];
    assert.equal(m1s1.beats.length, 4);
    assert.equal(m1s1.beats[2].sceneDirective.clutterDim.dimBackgroundStars, true);
    assert.match(m1s1.narrationScript, /Gold Birth Spots/i);
    assert.match(m1s1.narrationScript, /blue live planets/i);
    const b3Beam = m1s1.beats[3].sceneDirective.aspectBeam;
    if (b3Beam) {
      assert.ok(m1s1.narrationScript.includes(b3Beam.fromBody), `${key} m1s1 names live transit body ${b3Beam.fromBody}`);
      assert.ok(m1s1.narrationScript.includes(b3Beam.toNatalBody), `${key} m1s1 names natal body ${b3Beam.toNatalBody}`);
    }

    // Ch I Step 2: Ecliptic track + ONE-BY-ONE planet spotlights + 12 zodiac divisions + Sign Comparison snap-back
    const m1s2 = tour.lessons[0].steps[1];
    assert.equal(m1s2.beats[0].sceneDirective.spotlight.showEclipticTrack, true);
    assert.equal(m1s2.beats[0].sceneDirective.clutterDim.dimBackgroundStars, true);

    const expectedPlanets = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter"];
    for (let i = 0; i < expectedPlanets.length; i++) {
      const pBeat = m1s2.beats[1 + i];
      assert.equal(
        pBeat.sceneDirective.spotlight.focusedTransitName,
        expectedPlanets[i],
        `${key} Ch I Step 2 beat ${1 + i} must spotlight ONLY ${expectedPlanets[i]}`
      );
      assert.deepEqual(
        pBeat.sceneDirective.spotlight.focusedTransitNames,
        [],
        `${key} Ch I Step 2 single-planet beat must not light multiple cyan rings simultaneously`
      );
    }

    // 12 zodiac divisions beat
    const zodiacDivBeat = m1s2.beats.find((b) => b.sceneDirective.spotlight.showZodiacWheelDivisions === true);
    assert.ok(zodiacDivBeat, `${key} Ch I Step 2 must illuminate 12 zodiac divisions`);

    // Sign Comparison snap-back: Sun Sign -> Contrast Sign -> BACK to Sun Sign!
    const compareBeats = m1s2.beats.filter((b) => b.sceneDirective.layerMode === "sign_compare");
    assert.equal(compareBeats.length, 3, `${key} Ch I Step 2 must have 3 sign_compare beats (Sun -> Contrast -> Snap-Back)`);
    assert.equal(compareBeats[0].camera.focus, `sign_slice:${tour.chartFacts.sunSign}`);
    assert.notEqual(compareBeats[1].camera.focus, `sign_slice:${tour.chartFacts.sunSign}`);
    assert.equal(compareBeats[2].camera.focus, `sign_slice:${tour.chartFacts.sunSign}`);
    assert.equal(compareBeats[2].sceneDirective.checkpoint, "midpoint");
    assert.equal(compareBeats[2].sceneDirective.tropicalWedges[0]?.signName, tour.chartFacts.sunSign);

    // Ch I Step 3: 12 Houses (separate Sun & Moon beats) vs Kenji Noon-Chart honesty
    const m1s3 = tour.lessons[0].steps[2];
    if (profile.timeUnknown) {
      const tallySum = Object.values(tour.chartFacts.elementTally).reduce((a, b) => a + b, 0);
      assert.equal(tallySum, 10, `${key} Noon chart elementTally must sum to 10`);
      assert.equal(tour.chartFacts.risingSign, null);
      assert.equal(tour.chartFacts.sunHouse, null);
      assert.equal(tour.chartFacts.moonHouse, null);
      for (const l of tour.lessons) {
        for (const st of l.steps) {
          for (const b of st.beats) {
            assert.equal(b.sceneDirective.spotlight.activeHouse, null, `${key} Noon chart must never set activeHouse`);
            assert.notEqual(b.collar.mode, "houses_dial", `${key} Noon chart must never emit houses_dial`);
          }
        }
      }
    } else {
      assert.equal(m1s3.beats.length, 3, `${key} Ch I Step 3 must have Rising + Sun House + Moon House beats`);
      const sunHouseBeat = m1s3.beats[1];
      const moonHouseBeat = m1s3.beats[2];
      assert.equal(sunHouseBeat.camera.focus, "center");
      assert.equal(sunHouseBeat.camera.zoom, 1.0);
      assert.equal(sunHouseBeat.sceneDirective.spotlight.activeHouse, tour.chartFacts.sunHouse);
      assert.deepEqual(sunHouseBeat.sceneDirective.spotlight.houseHighlightBodies, ["Sun"]);
      assert.equal(sunHouseBeat.sceneDirective.checkpoint, "midpoint");

      assert.equal(moonHouseBeat.camera.focus, "center");
      assert.equal(moonHouseBeat.camera.zoom, 1.0);
      assert.equal(moonHouseBeat.sceneDirective.spotlight.activeHouse, tour.chartFacts.moonHouse);
      assert.deepEqual(moonHouseBeat.sceneDirective.spotlight.houseHighlightBodies, ["Moon"]);
    }

    // Below-Horizon Rim Beacon Beat (Ch VII Step 2)
    const rimBeats = tour.lessons
      .flatMap((l) => l.steps)
      .flatMap((s) => s.beats)
      .filter((b) => b.sceneDirective.demoRimBeacon && b.sceneDirective.demoRimBeacon.active === true);
    assert.equal(rimBeats.length, 1, `${key} tour must contain exact below-horizon rim beacon teaching beat`);
    const rb = rimBeats[0].sceneDirective.demoRimBeacon;
    assert.ok(rb.altDeg < 0, `${key} rim beacon planet ${rb.bodyName} must be below horizon (got alt=${rb.altDeg})`);
    assert.ok(Number.isFinite(rb.azimuthDeg) && rb.azimuthDeg >= 0 && rb.azimuthDeg < 360);
    assert.equal(rb.j2000Vec.length, 3);
    assert.ok(rb.j2000Vec.every((n) => Number.isFinite(n)));
    assert.deepEqual(rimBeats[0].sceneDirective.rotateToLons, []);
    assert.match(
      tour.lessons[6].steps[1].narrationScript,
      /below the horizon, this glowing light on the outer rim shows its exact direction beneath you/i
    );
    assert.equal(
      tour.lessons[6].steps[1].diagramKind,
      "natal_card",
      `${key} personal_m7_2 must use natal_card mini-diagram (not aspect_protractor) for Rim Beacon beat`
    );

    // B. Daily Leda Reading
    const daily = buildDailyLedaLesson({
      birthProfile: profile,
      nowDateStr: NOW_DATE_STR,
      displayName: profile.firstName,
      catalogs,
    });
    assert.equal(validateGuidedLesson(daily).valid, true, `${key} Daily Leda schema invalid`);
    assertZeroKylePii(daily, `DailyLeda:${key}`);
    for (let sIdx = 0; sIdx < daily.steps.length; sIdx++) {
      const step = daily.steps[sIdx];
      assert.equal(step.narrationScript, step.caption, `${key} Daily step ${sIdx} narrationScript !== caption`);
      for (let bIdx = 0; bIdx < step.beats.length; bIdx++) {
        const sd = step.beats[bIdx].sceneDirective;
        assert.ok(sd, `${key} Daily ${step.clipId} b${bIdx} missing sceneDirective`);
        assert.equal(sd.schemaVersion, SCENE_DIRECTIVE_SCHEMA_VERSION);
        assert.equal(sd.vetoReceipt?.verdict, "PASS");
        if (profile.timeUnknown) {
          assert.equal(sd.spotlight.activeHouse, null);
        }
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 2. COURSE_V1 Adapter Track Preserves id === "basics" with Zero Kyle PII
// ---------------------------------------------------------------------------

test("createPersonalizedLedaAdapter COURSE_V1 returns id === 'basics' with verified SceneDirectives and ZERO Kyle PII", () => {
  const adapter = createPersonalizedLedaAdapter({
    getBirthProfile: () => SHOWCASE_PERSONAS.rowan,
    getDisplayName: () => "Rowan",
    previewUnlocked: true,
  });
  const tracks = adapter.getAvailableTracks({ nowDateStr: NOW_DATE_STR });
  assert.equal(tracks.length, 4);
  assertZeroKylePii(tracks, "AdapterTracks");

  const course = adapter.compileTrack(LEDA_SESSION_MODES.COURSE_V1, { lessonIdx: 0, nowDateStr: NOW_DATE_STR });
  assert.equal(course.id, "basics");
  assert.equal(course.mode, LEDA_SESSION_MODES.COURSE_V1);
  assertZeroKylePii(course, "AdapterCourseV1");
  assert.ok(course.steps[0].beats[0].sceneDirective?.vetoReceipt?.verdict === "PASS");
});

// ---------------------------------------------------------------------------
// 3. Precession Honesty: Scorpio Moon (214°) Tropical Wedge vs True IAU Host
// ---------------------------------------------------------------------------

test("Scorpio Moon (214°) emits exact Tropical Wedge [210°, 240°] while keeping IAU constellation truthful to reconcileTropicalAndIau", () => {
  const rec = reconcileTropicalAndIau({
    eclLonDeg: 214.0,
    jdUtc: 2461392.5,
    catalogs,
  });
  assert.equal(rec.tropical.signName, "Scorpio");
  assert.equal(rec.tropical.startDeg, 210);
  assert.equal(rec.tropical.endDeg, 240);
  // Real sky_meta.json IAU boundary at 214° (4° Tropical Scorpio) sits in IAU Virgo (Vir), NOT Scorpius!
  assert.equal(rec.astronomical.iauName, "Virgo");
  assert.equal(rec.astronomical.iauCode, "Vir");
  assert.notEqual(rec.astronomical.iauName, "Scorpius");
  assert.equal(rec.precessionReconciliation.isOffset, true);

  const snapshot = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: NOW_DATE_STR,
    catalogs,
  });

  const directive = buildSceneDirectiveBeat(
    {
      beatId: "test_scorpio_moon_214",
      layerMode: "precession",
      camera: { zoom: 1.4, focus: "sign_slice:Scorpio", easeSec: 1.2 },
      tropicalWedges: [
        { eclLonDeg: 214.0, signName: "Scorpio", tone: "gold", alpha: 0.5 },
        // Law 2: nullish wedge entries MUST be skipped cleanly without coercing to 0° Aries!
        { eclLonDeg: null, tone: "gold" },
        { eclLonDeg: "", tone: "cyan" },
      ],
      iauConstellations: [rec.astronomical.iauName],
      chalk: `Tropical Scorpio seasonal wedge (210°–240°) over true background ${rec.astronomical.iauName} stars`,
      formula: `TROPICAL SCORPIO [210°–240°] · IAU HOST ${rec.astronomical.iauName.toUpperCase()}`,
      truthClaims: [
        {
          kind: "constellation",
          eclLonDeg: 214.0,
          claimedIauName: rec.astronomical.iauName,
          claimedIauCode: rec.astronomical.iauCode,
        },
      ],
    },
    snapshot,
    { catalogs }
  );

  assert.equal(directive.vetoReceipt.verdict, "PASS");
  assert.equal(directive.tropicalWedges.length, 1, "Nullish wedges must be skipped");
  assert.equal(directive.tropicalWedges[0].signName, "Scorpio");
  assert.equal(directive.tropicalWedges[0].startDeg, 210);
  assert.equal(directive.tropicalWedges[0].endDeg, 240);
  assert.deepEqual(directive.iauConstellations, [rec.astronomical.iauName]);

  // Falsely asserting Scorpius as the IAU host of 214° MUST trigger PRECESSION_CONFLATION VETO!
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "bad_scorpio_precession_conflation",
          layerMode: "precession",
          truthClaims: [{ kind: "constellation", eclLonDeg: 214.0, claimedIauName: "Scorpius", claimedIauCode: "Sco" }],
        },
        snapshot,
        { catalogs }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "PRECESSION_CONFLATION")
  );
});

// ---------------------------------------------------------------------------
// 4. M1-T5 Single Orb Contract (4.6°–7.5° band) & M1-T1 Null Guard
// ---------------------------------------------------------------------------

test("M1-T5 single orb contract: transit in 4.6°–7.5° band passes computeDailyNatalBrief, buildDailyLedaLesson & enforceTruthVeto with zero contradiction", () => {
  // Scan showcase personas across dates to locate a REAL ephemeris live-to-natal transit strictly in [4.6°, 7.5°]
  let foundCase = null;
  for (const key of ["rowan", "elena", "soren", "maren"]) {
    const profile = SHOWCASE_PERSONAS[key];
    for (const dateStr of ["2026-12-18", "2026-12-20", "2026-12-22", "2026-12-25"]) {
      const snap = computeVerifiedTruthSnapshot({
        birthProfile: profile,
        observationDate: dateStr,
        catalogs,
        majorOnly: true,
      });
      const bandHit = snap.activeTransits.find(
        (t) => t.major && t.orbDeg >= 4.6 && t.orbDeg <= 7.5
      );
      if (bandHit) {
        foundCase = { key, profile, dateStr, snap, bandHit };
        break;
      }
    }
    if (foundCase) break;
  }

  assert.ok(foundCase, "Must locate a real ephemeris major transit strictly inside the 4.6°–7.5° orb band");
  const { profile, dateStr, snap, bandHit } = foundCase;

  // 1. computeDailyNatalBrief (astrology.js) MUST recognize the same 4.6°–7.5° band aspect!
  const natalChart = computeBirthChart(profile, catalogs);
  const skyState = computeSkyState(
    {
      latDeg: profile.latDeg,
      lonDeg: profile.lonDeg,
      jdUtc: snap.observation.jdUtc,
      tzOffsetStr: profile.tzOffsetStr,
      skipStarCounts: true,
    },
    catalogs
  );
  const brief = computeDailyNatalBrief(skyState, natalChart, catalogs);
  assert.ok(Array.isArray(brief.highlights) && brief.highlights.length > 0);

  // 2. Feed this exact 4.6°–7.5° band transit as top highlight into buildDailyLedaLesson!
  const liveRec = snap.liveByName[bandHit.liveBody];
  const natalRec = snap.natalByName[bandHit.natalBody];
  const bandDaily = buildDailyLedaLesson({
    birthProfile: profile,
    natalChart,
    dailyBrief: {
      highlights: [
        {
          kind: "aspect",
          transitPlanet: bandHit.liveBody,
          transitBodyName: bandHit.liveBody,
          transitLonDeg: liveRec.tropical.eclLonDeg,
          transitSign: bandHit.liveSign,
          natalBodyName: bandHit.natalBody,
          natalLonDeg: natalRec.tropical.eclLonDeg,
          natalSign: bandHit.natalSign,
          natalHouse: bandHit.natalHouse,
          aspectName: bandHit.aspectName,
          angleDeg: bandHit.angleDeg,
          orbDeg: bandHit.orbDeg,
        },
      ],
    },
    nowDateStr: dateStr,
    displayName: profile.firstName,
    catalogs,
  });

  // 3. Both buildDailyLedaLesson AND enforceTruthVeto MUST PASS with zero orb contradiction!
  const s2Beam = bandDaily.steps[1].beats[1].sceneDirective.aspectBeam;
  assert.ok(s2Beam, "Daily Leda step 2 must attach verified aspectBeam for 4.6°–7.5° band transit");
  assert.equal(s2Beam.aspectName, bandHit.aspectName);
  assert.ok(s2Beam.orbDeg >= 4.6 && s2Beam.orbDeg <= 7.5);

  const audit = auditTruthClaims(
    [
      {
        kind: "aspect",
        body: bandHit.liveBody,
        isNatal: false,
        bodyB: bandHit.natalBody,
        isNatalB: true,
        claimedAspect: bandHit.aspectName,
      },
    ],
    snap
  );
  assert.equal(enforceTruthVeto(audit).verdict, "PASS");

  // M1-T1 null guard on buildRetrogradeJ2000Loop
  const loop = buildRetrogradeJ2000Loop("Mars", null, 32);
  assert.equal(loop.planetName, "Mars");
  assert.equal(loop.pathJ2000.length, 32);
  assert.ok(Number.isFinite(loop.stationRxJdUtc) && Number.isFinite(loop.stationDirJdUtc));
});

// ---------------------------------------------------------------------------
// 5. Utilities: selectBelowHorizonPlanet & resolveInFrameObservationTimestamp
// ---------------------------------------------------------------------------

test("selectBelowHorizonPlanet & resolveInFrameObservationTimestamp produce verified horizon geometry", () => {
  const snapshot = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.maren,
    observationDate: NOW_DATE_STR,
    catalogs,
  });

  const rim = selectBelowHorizonPlanet(snapshot);
  assert.ok(rim && rim.active === true);
  assert.ok(rim.altDeg < 0, `Expected altDeg < 0, got ${rim.altDeg}`);
  assert.ok(Number.isFinite(rim.azimuthDeg));
  assert.equal(rim.j2000Vec.length, 3);

  const inFrame = resolveInFrameObservationTimestamp({
    targetLons: [snapshot.natalByName.Sun.tropical.eclLonDeg],
    baseJdUtc: snapshot.observation.jdUtc,
    latDeg: snapshot.observation.latDeg,
    lonDeg: snapshot.observation.lonDeg,
    tzOffsetStr: snapshot.observation.tzOffsetStr,
  });
  assert.ok(inFrame.allAboveHorizon, `Expected target above horizon, got minAlt=${inFrame.minAltDeg}`);
  assert.ok(inFrame.minAltDeg > 0);
  assert.match(inFrame.iso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

// ---------------------------------------------------------------------------
// 6. Fail-Closed VETO Proofs on compileVerifiedBeatScript & verifyLessonDirectives
// ---------------------------------------------------------------------------

test("compileVerifiedBeatScript & buildSceneDirectiveBeat fail closed with TRUTH_VETO on sign mismatch, Kyle PII, fake Noon House, Law 3 violation, or above-horizon rim beacon", () => {
  const rowanSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.rowan,
    observationDate: NOW_DATE_STR,
    catalogs,
  });
  const kenjiSnap = computeVerifiedTruthSnapshot({
    birthProfile: SHOWCASE_PERSONAS.kenji,
    observationDate: NOW_DATE_STR,
    catalogs,
  });

  // A. Wrong sign mismatch (Rowan Sun is Libra, falsely claim Aries)
  assert.throws(
    () =>
      compileVerifiedBeatScript({
        beatId: "bad_sign",
        truthSnapshot: rowanSnap,
        directiveSpec: { layerMode: "birth" },
        truthClaims: [{ kind: "placement", body: "Sun", isNatal: true, claimedSign: "Aries" }],
        catalogs,
      }),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "SIGN_MISMATCH")
  );

  // B. Legacy Kyle PII injected into narrationBuilder output
  assert.throws(
    () =>
      compileVerifiedBeatScript({
        beatId: "bad_pii",
        truthSnapshot: rowanSnap,
        directiveSpec: { layerMode: "intro" },
        narrationBuilder: () => ({
          spokenText: "Welcome to Kyle's June 20, 1991 chart from Winchester!",
          chalk: "Kyle's chart",
          formula: "KYLE",
        }),
        displayName: "Rowan",
        catalogs,
      }),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "PII_LEAKAGE")
  );

  // C. Fake Noon-Chart House injected for Kenji (timeUnknown: true)
  assert.throws(
    () =>
      compileVerifiedBeatScript({
        beatId: "bad_noon_house",
        truthSnapshot: kenjiSnap,
        directiveSpec: {
          layerMode: "houses",
          spotlight: { activeHouse: 5, houseHighlightBodies: ["Sun"] },
        },
        spokenText: "Your Sun lands in House 5 today.",
        catalogs,
      }),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => /TIME_UNKNOWN/.test(d.code))
  );

  // D. Law 3 violation: applying planetary aspect to fixed IAU constellation Hercules
  assert.throws(
    () =>
      compileVerifiedBeatScript({
        beatId: "bad_law3",
        truthSnapshot: rowanSnap,
        directiveSpec: { layerMode: "dual_transit" },
        spokenText: "Tonight Hercules forms a fiery Trine to your Mars!",
        catalogs,
      }),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "LAW3_CONSTELLATION_OR_STAR_ASPECT")
  );

  // E. Above-horizon planet falsely passed as demoRimBeacon
  const aboveBody = rowanSnap.livePlacements.find((p) => p.horizontal && p.horizontal.altDeg > 5);
  assert.ok(aboveBody, "Expected at least one above-horizon planet for negative rim beacon test");
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "bad_rim_above",
          layerMode: "rim_beacon",
          demoRimBeacon: {
            active: true,
            bodyName: aboveBody.name,
            j2000Vec: aboveBody.astronomical.j2000Vec,
            altDeg: aboveBody.horizontal.altDeg,
            azimuthDeg: aboveBody.horizontal.azDeg,
            tone: "cyan",
          },
        },
        rowanSnap,
        { catalogs }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "INVALID_RIM_BEACON")
  );

  // F. verifyLessonDirectives vetoes a lesson with missing sceneDirective
  assert.throws(
    () =>
      verifyLessonDirectives(
        {
          id: "broken_lesson",
          steps: [{ clipId: "s1", title: "T", caption: "C", narrationScript: "N", beats: [{}] }],
        },
        rowanSnap,
        { catalogs }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "MISSING_SCENE_DIRECTIVE")
  );

  // G. Track 3: Future-date aspectBeam MUST verify toLonDeg against truthSnapshot.natalByName (blocks forged natal longitude!)
  const sunNatalLon = rowanSnap.natalByName.Sun.tropical.eclLonDeg;
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "veto_forged_future_natal_lon",
          layerMode: "dual_transit",
          observationIso: "2027-01-15T18:00:00Z",
          isFutureRealDate: true,
          aspectBeam: {
            fromBody: "Sun",
            fromLonDeg: 295.4,
            fromSign: "Capricorn",
            toNatalBody: "Sun",
            toLonDeg: (sunNatalLon + 45) % 360,
            toSign: rowanSnap.natalByName.Sun.tropical.signName,
            aspectName: "Trine",
            angleDeg: 120,
            orbDeg: 0.1,
          },
          displayName: "Rowan",
        },
        rowanSnap,
        { catalogs, displayName: "Rowan" }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "FUTURE_ASPECT_NATAL_LON_MISMATCH")
  );

  // H. QA #3 Blocker 2: Live beat aspectBeam coordinate validation (Attack 1B +100° both endpoints, Attack 1C +3.0° toLonDeg, unknown body)
  const realLiveHit = rowanSnap.activeTransits.find((t) => t.major && rowanSnap.liveByName[t.liveBody] && rowanSnap.natalByName[t.natalBody]);
  assert.ok(realLiveHit, "Rowan snapshot must have at least one real major live transit for Attack 1B/1C tests");
  const liveFromLon = rowanSnap.liveByName[realLiveHit.liveBody].tropical.eclLonDeg;
  const natalToLon = rowanSnap.natalByName[realLiveHit.natalBody].tropical.eclLonDeg;

  // Control: exact live coordinates MUST PASS
  const validLiveBeamBeat = buildSceneDirectiveBeat(
    {
      beatId: "valid_live_beam_control",
      layerMode: "dual_transit",
      aspectBeam: {
        fromBody: realLiveHit.liveBody,
        fromLonDeg: liveFromLon,
        fromSign: realLiveHit.liveSign,
        toNatalBody: realLiveHit.natalBody,
        toLonDeg: natalToLon,
        toSign: realLiveHit.natalSign,
        aspectName: realLiveHit.aspectName,
        angleDeg: realLiveHit.angleDeg,
        orbDeg: realLiveHit.orbDeg,
      },
      displayName: "Rowan",
    },
    rowanSnap,
    { catalogs, displayName: "Rowan" }
  );
  assert.equal(validLiveBeamBeat.vetoReceipt.verdict, "PASS");

  // Attack 1B: shift BOTH fromLonDeg and toLonDeg by +100° (relative Δλ unchanged!) -> BLOCKED with TRUTH_VETO!
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "attack_1b_live_both_shifted_100deg",
          layerMode: "dual_transit",
          isFutureRealDate: false,
          aspectBeam: {
            fromBody: realLiveHit.liveBody,
            fromLonDeg: (liveFromLon + 100) % 360,
            fromSign: realLiveHit.liveSign,
            toNatalBody: realLiveHit.natalBody,
            toLonDeg: (natalToLon + 100) % 360,
            toSign: realLiveHit.natalSign,
            aspectName: realLiveHit.aspectName,
            angleDeg: realLiveHit.angleDeg,
            orbDeg: realLiveHit.orbDeg,
          },
          displayName: "Rowan",
        },
        rowanSnap,
        { catalogs, displayName: "Rowan" }
      ),
    (err) =>
      err.code === "TRUTH_VETO" &&
      err.defects.some((d) => d.code === "LIVE_ASPECT_FROM_LON_MISMATCH") &&
      err.defects.some((d) => d.code === "LIVE_ASPECT_TO_LON_MISMATCH")
  );

  // Attack 1C: shift toLonDeg ALONE by +3.0° (still inside aspect maxOrb!) -> BLOCKED with TRUTH_VETO!
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "attack_1c_live_to_shifted_3deg",
          layerMode: "dual_transit",
          aspectBeam: {
            fromBody: realLiveHit.liveBody,
            fromLonDeg: liveFromLon,
            fromSign: realLiveHit.liveSign,
            toNatalBody: realLiveHit.natalBody,
            toLonDeg: (natalToLon + 3.0) % 360,
            toSign: realLiveHit.natalSign,
            aspectName: realLiveHit.aspectName,
            angleDeg: realLiveHit.angleDeg,
            orbDeg: realLiveHit.orbDeg,
          },
          displayName: "Rowan",
        },
        rowanSnap,
        { catalogs, displayName: "Rowan" }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "LIVE_ASPECT_TO_LON_MISMATCH")
  );

  // Attack 1D: unknown body on live beat -> BLOCKED with LIVE_ASPECT_UNKNOWN_BODY
  assert.throws(
    () =>
      buildSceneDirectiveBeat(
        {
          beatId: "attack_1d_live_unknown_body",
          layerMode: "dual_transit",
          aspectBeam: {
            fromBody: realLiveHit.liveBody,
            fromLonDeg: liveFromLon,
            fromSign: realLiveHit.liveSign,
            toNatalBody: "NonexistentBody",
            toLonDeg: natalToLon,
            toSign: realLiveHit.natalSign,
            aspectName: realLiveHit.aspectName,
            angleDeg: realLiveHit.angleDeg,
            orbDeg: realLiveHit.orbDeg,
          },
          displayName: "Rowan",
        },
        rowanSnap,
        { catalogs, displayName: "Rowan" }
      ),
    (err) => err.code === "TRUTH_VETO" && err.defects.some((d) => d.code === "LIVE_ASPECT_UNKNOWN_BODY")
  );
});

// ---------------------------------------------------------------------------
// 7. Static Law 2 Guardrail on Module 3A Files
// ---------------------------------------------------------------------------

test("Static Law 2 guardrail: Module 3A files contain zero bare Number(deg) || 0 or Number.isFinite(Number(...))", () => {
  const files = [
    path.resolve(__dirname, "../src/ui/scene-directive.js"),
    path.resolve(__dirname, "../src/ui/personal-guide-compiler.js"),
    path.resolve(__dirname, "../src/ui/leda-personalization.js"),
    path.resolve(__dirname, "../src/ephemeris/astrology.js"),
  ];
  for (const fp of files) {
    const src = fs.readFileSync(fp, "utf8");
    assert.equal(
      /Number\s*\(\s*deg\s*\)\s*\|\|\s*0/.test(src),
      false,
      `${path.basename(fp)} contains forbidden Number(deg) || 0 coercion`
    );
    assert.equal(
      /Number\.isFinite\s*\(\s*Number\s*\(/.test(src),
      false,
      `${path.basename(fp)} contains forbidden Number.isFinite(Number(...)) coercion`
    );
    assert.equal(
      /(?:orbDeg|angleDeg)\s*\?\?\s*0/.test(src),
      false,
      `${path.basename(fp)} contains forbidden orbDeg/angleDeg ?? 0 coercion`
    );
  }
});
